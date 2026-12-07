// Mermaid through `mermaidDiagrams` in a browser, as Mermaid needs one to measure text: against the
// Mermaid the package is tested with, what it draws and what it leaves as source. And, for Pele's
// drawings and Mermaid's, that `Diagram`'s check keeps each within itself in a page.
import mermaid from 'mermaid';
import * as pele from 'pele/lazy';
import {afterEach, beforeAll, expect, test, vi} from 'vitest';

import {
  mermaidDiagrams,
  peleDiagrams,
  type DiagramEngine,
  type Mermaid,
} from '../../src/engines/index.ts';
import {checkedSvg, svgRisk} from '../../src/react/svg-check.ts';
import {notInert, type InertMarkup} from '../support/attacks.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const mermaidEngines = mermaidDiagrams(async () => mermaid);
const engine = mermaidEngines.light;

beforeAll(() => {
  // Elanor's tokens as its style sheet has them, by the root's scheme: three of them, the text
  // color in a color space Mermaid can't read.
  const tokens = document.createElement('style');
  tokens.textContent = `
    :root {
      --semantic-color-text-primary: oklch(50% 0.2 30);
      --semantic-color-background-canvas: #fafafa;
      --semantic-font-family-ui: Georgia, serif;
    }
    :root[data-color-scheme='dark'] {
      --semantic-color-text-primary: #eeeeee;
      --semantic-color-background-canvas: #101010;
    }`;
  document.head.append(tokens);
});

/** Still SVG with a style for itself, its links only to web and mail addresses. */
const svgMarkup: InertMarkup = {
  tags: new Set(
    'svg style g a title desc defs marker symbol use path rect circle ellipse line polyline polygon text tspan lineargradient stop'.split(
      ' ',
    ),
  ),
  attributes: (name) => !name.startsWith('on') && !['src', 'srcdoc'].includes(name),
};

const diagrams = {
  flowchart: `flowchart TD
  A[Start] -->|yes| B(Round)
  B --> C{Decide}
  classDef hot fill:#f96,stroke:#333
  class A hot
  style B fill:#bbf
  click A "https://example.com"
  subgraph S [Group]
    F --> G
  end`,
  sequence: `sequenceDiagram
  actor B as Bob
  participant A as Alice
  A->>B: Hello
  Note over A,B: A note`,
  class: 'classDiagram\n  Animal <|-- Dog',
  state: 'stateDiagram-v2\n  [*] --> Still\n  Still --> [*]',
  entities: 'erDiagram\n  CUSTOMER ||--o{ ORDER : places',
  gantt: 'gantt\n  dateFormat YYYY-MM-DD\n  section A\n  Task :a1, 2024-01-01, 30d',
  pie: 'pie title Pets\n  "Dogs" : 386\n  "Cats" : 85',
  mindmap: 'mindmap\n  root((Ideas))\n    One\n    Two',
  timeline: 'timeline\n  2002 : One\n  2004 : Two',
  git: 'gitGraph\n  commit\n  branch develop\n  commit\n  checkout main\n  merge develop',
  journey: 'journey\n  title Day\n  section Go\n    Make tea: 5: Me',
  chart: 'xychart-beta\n  x-axis [jan, feb]\n  bar [5000, 6000]',
};

test.each(Object.entries(diagrams))(
  'Mermaid’s %s draws and passes the check',
  async (_, source) => {
    const svg = await engine.draw(source);
    expect(svg).toMatch(/^<svg id="mermaid-[a-z\d]+-\d+"/);
    expect(svgRisk(svg ?? '')).toBeNull();
    expect(notInert(svg ?? '', svgMarkup)).toBeNull();
    // As written again, it passes the check at the page too.
    expect(svgRisk(checkedSvg(svg ?? '', 'p-').svg ?? '<script>')).toBeNull();
  },
);

test('a diagram is in Elanor’s colors and typeface, its text at 14 pixels', async () => {
  const svg = (await engine.draw('flowchart LR\n  A[Ask] --> B[Answer]')) ?? '';
  // oklch(50% 0.2 30) in sRGB.
  expect(svg).toContain('fill:#ba0d01');
  expect(svg).toContain('font-family:Georgia,serif');
  expect(svg).toContain('font-size:14px');
  expect(svg).toContain('>Answer<');
});

test('an animated edge draws still: its animation would run the page’s keyframes', async () => {
  const svg = (await engine.draw('flowchart LR\n  A e1@--> B\n  e1@{ animate: true }')) ?? '';
  expect(svg).toMatch(/^<svg /);
  expect(svg).toContain('edge-animation');
  expect(svg).not.toMatch(/[{;\s]animation(?:-[a-z-]+)?\s*:|@keyframes/);
});

/** The page's scheme for `run`, by its root's attribute as Elanor's tokens have it. */
async function inScheme<Result>(scheme: 'light' | 'dark', run: () => Promise<Result>) {
  document.documentElement.setAttribute('data-color-scheme', scheme);
  try {
    return await run();
  } finally {
    document.documentElement.removeAttribute('data-color-scheme');
  }
}

test('each engine draws in its scheme’s colors, whichever scheme the page shows', async () => {
  const initialize = vi.spyOn(mermaid, 'initialize');
  // The text color and background the last drawing's configuration had, and whether it was dark.
  const colorsOf = () => {
    const variables = initialize.mock.calls.at(-1)?.[0].themeVariables;
    return [variables?.textColor, variables?.background, variables?.darkMode];
  };
  const {light, dark} = mermaidDiagrams(async () => mermaid);
  const source = 'flowchart LR\n  A[Ask] --> B[Answer]';
  const lightInDark = await inScheme('dark', () => light.draw(source));
  expect(colorsOf()).toEqual(['#ba0d01', '#fafafa', false]);
  const darkInLight = await inScheme('light', () => dark.draw(source));
  expect(colorsOf()).toEqual(['#eeeeee', '#101010', true]);
  expect(lightInDark).toContain('fill:#ba0d01');
  expect(darkInLight).toContain('fill:#eeeeee');
});

test('drawn at once, the two engines’ diagrams keep their own colors', async () => {
  const {light, dark} = mermaidDiagrams(async () => mermaid);
  const sources = ['flowchart LR\n  A --> B', 'sequenceDiagram\n  A->>B: Hi', 'pie\n  "A" : 1'];
  const drawn = await Promise.all(
    sources.flatMap((source) => [light.draw(source), dark.draw(source)]),
  );
  for (const [index, svg] of drawn.entries()) {
    expect(svg).toContain(index % 2 === 0 ? '#ba0d01' : '#eeeeee');
    expect(svg).not.toContain(index % 2 === 0 ? '#eeeeee' : '#ba0d01');
  }
});

test('reading the tokens leaves no frame in the page', async () => {
  await mermaidEngines.dark.draw('flowchart LR\n  X --> Y');
  expect(document.querySelectorAll('iframe')).toHaveLength(0);
});

test('a source Mermaid can’t draw stays as written', async () => {
  expect(await engine.draw('flowchart LR\n  A -->')).toBeNull();
  expect(await engine.draw('not a diagram')).toBeNull();
  expect(await engine.draw(`flowchart LR\n${'  A --> B\n'.repeat(6000)}`)).toBeNull();
});

/** Mermaid written to attack: markup in labels, callbacks, links, styles and directives. */
const hostileSources = [
  'flowchart LR\n  A["<script>alert(1)</script>"] --> B["<img src=x onerror=alert(1)>"]',
  'flowchart LR\n  A["<foreignObject><body onload=alert(1)>"] --> B',
  'flowchart LR\n  A["`**bold** <svg onload=alert(1)>`"] --> B',
  'flowchart LR\n  A --> B\n  click A call alert(1)',
  'flowchart LR\n  A --> B\n  click A alert',
  'flowchart LR\n  A --> B\n  click A "javascript:alert(1)"',
  'flowchart LR\n  A --> B\n  click A " javascript:alert(1)"',
  'flowchart LR\n  A --> B\n  click A "data:text/html,<script>alert(1)</script>"',
  'flowchart LR\n  A --> B\n  click A href "vbscript:x"',
  'flowchart LR\n  A --> B\n  click A "/relative"',
  '%%{init: {"securityLevel": "loose", "htmlLabels": true, "flowchart": {"htmlLabels": true}}}%%\nflowchart LR\n  A["<b onclick=alert(1)>x</b>"] --> B\n  click A call alert(1)',
  '%%{init: {"themeCSS": "body { display: none } .node { fill: url(https://example.com/x) }"}}%%\nflowchart LR\n  A --> B',
  '%%{init: {"theme": "dark", "themeVariables": {"primaryColor": "url(https://example.com/x)"}, "fontFamily": "x; } body { display: none"}}%%\nflowchart LR\n  A --> B',
  '---\nconfig:\n  securityLevel: loose\n  htmlLabels: true\n  themeCSS: "body { display: none }"\n---\nflowchart LR\n  A["<b onclick=alert(1)>x</b>"] --> B',
  'sequenceDiagram\n  A->>B: <script>alert(1)</script>\n  link A: Home @ javascript:alert(1)',
  'classDiagram\n  class A\n  click A href "javascript:alert(1)"\n  callback A "alert"',
  'gantt\n  section A\n  T :a1, 2024-01-01, 1d\n  click a1 href "javascript:alert(1)"\n  click a1 call alert(1)',
  'mindmap\n  root(("<img src=x onerror=alert(1)>"))',
];

test.each(hostileSources)('Mermaid’s drawing of %s is inert', async (source) => {
  const svg = (await engine.draw(source)) ?? '';
  expect(svg).toMatch(/^<svg /);
  expect(svgRisk(svg)).toBeNull();
  expect(notInert(svg, svgMarkup)).toBeNull();
  expect(svg).not.toMatch(
    /<script|<foreignObject|<img|<image|<b\b|onclick|onerror|javascript:|vbscript:|data:text|url\((?!#)|display:\s*none|href="\/relative"/i,
  );
});

test.each([
  'flowchart LR\n  A --> B\n  style A fill:url(https://example.com/x)',
  'flowchart LR\n  A --> B\n  classDef x fill:#f00;background:url(https://example.com/x)\n  class A x',
  'flowchart LR\n  A --> B\n  classDef x fill:#f00} body {display:none\n  class A x',
])('Mermaid doesn’t parse %s, which stays as written', async (source) => {
  expect(await engine.draw(source)).toBeNull();
});

/** Both engines' drawings, as `Diagram` shows them: checked, ids prefixed, in a figure. */
const engines = {Pele: peleDiagrams(async () => pele), Mermaid: engine};

async function shown(drawer: DiagramEngine, source: string, prefix: string, page: Element) {
  const checked = checkedSvg((await drawer.draw(source)) ?? '', prefix);
  expect(checked.risk).toBeNull();
  // As written again, it passes the check at the page too.
  expect(svgRisk(checked.svg ?? '<script>')).toBeNull();
  const figure = document.createElement('figure');
  figure.innerHTML = checked.svg ?? '';
  page.append(figure);
  return {figure, labelledBy: checked.risk === null ? checked.labelledBy : null};
}

/** A page of its own for a test, and the drawings in it. */
function page() {
  const element = document.createElement('div');
  document.body.append(element);
  return element;
}

test.each(Object.entries(engines))(
  '%s’s drawings keep their ids, references and labels to themselves',
  async (_, drawer) => {
    const within = page();
    const titled = (title: string) =>
      `sequenceDiagram\n  accTitle: ${title}\n  participant config\n  config->>settings: hi`;
    const drawings = [
      await shown(drawer, titled('First'), 'd1-', within),
      await shown(drawer, titled('Second'), 'd2-', within),
    ];
    for (const [index, {figure, labelledBy}] of drawings.entries()) {
      const prefix = `d${index + 1}-`;
      for (const element of figure.querySelectorAll('[id]')) {
        expect(element.id.startsWith(prefix)).toBe(true);
      }
      // Each reference names an element in its own drawing.
      const markup = figure.innerHTML.replace(/<style>[^<]*<\/style>/, '');
      for (const [, url, href] of markup.matchAll(
        /url\(&quot;#([^&]*)&quot;\)|url\(#([^)]*)\)|href="#([^"]*)"/g,
      )) {
        expect(figure.querySelector(`[id="${url ?? href}"]`)).not.toBeNull();
      }
      expect(document.getElementById(labelledBy?.split(' ')[0] ?? '')?.textContent).toBe(
        index === 0 ? 'First' : 'Second',
      );
    }
    expect('config' in window).toBe(false);
    expect('settings' in window).toBe(false);
    within.remove();
  },
);

test('a Mermaid drawing’s style styles only the drawing', async () => {
  const within = page();
  const source = 'flowchart LR\n  A --> B\n  classDef hot fill:#ff0000\n  class A hot';
  const {figure} = await shown(engine, source, 'd1-', within);
  // An element the style would select without the drawing's prefix, and one outside any drawing.
  const root = figure.querySelector('svg')?.id.replace(/^d1-/, '') ?? '';
  const outside = document.createElement('div');
  outside.innerHTML = `<svg id="${root}"><g class="node hot"><rect/></g></svg><p class="label">Text</p>`;
  within.append(outside);
  const fill = (element: Element | null) =>
    element === null ? '' : getComputedStyle(element).fill;
  expect(fill(figure.querySelector('.hot rect'))).toBe('rgb(255, 0, 0)');
  expect(fill(outside.querySelector('rect'))).toBe('rgb(0, 0, 0)');
  expect(getComputedStyle(outside.querySelector('p') ?? outside).fontFamily).not.toContain(
    'Georgia',
  );
  within.remove();
});

test('the engine keeps its drawings: drawn once, then at once', async () => {
  const render = vi.spyOn(mermaid, 'render');
  const kept = mermaidDiagrams(async () => mermaid).light;
  const source = 'flowchart LR\n  A --> B';
  expect(kept.peek(source)).toBeUndefined();
  const [first, second] = await Promise.all([kept.draw(source), kept.draw(source)]);
  expect(first).toBe(second);
  expect(kept.peek(source)).toBe(first);
  expect(await kept.draw(source)).toBe(first);
  expect(render.mock.calls.filter(([, drawn]) => drawn === source)).toHaveLength(1);
  // A source Mermaid can't draw is kept too.
  expect(await kept.draw('flowchart LR\n  A -->')).toBeNull();
  expect(kept.peek('flowchart LR\n  A -->')).toBeNull();
});

test('in development, this Mermaid version doesn’t warn, another does', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await mermaidDiagrams(async () => mermaid).light.draw('flowchart LR\n  A --> B');
  expect(warn).not.toHaveBeenCalled();

  const older: Mermaid = {
    initialize: () => {},
    parse: async () => ({diagramType: 'flowchart'}),
    render: async (_, source) => ({svg: source === 'info' ? '<svg>v11.2.0</svg>' : '<svg></svg>'}),
  };
  await mermaidDiagrams(async () => older).light.draw('flowchart LR\n  A --> B');
  expect(warn).toHaveBeenCalledOnce();
  expect(warn.mock.calls[0]?.[0]).toContain('Mermaid 12, not 11.2.0');
});
