// @vitest-environment jsdom
// What a diagram engine draws from a text that may come from anyone: Pele's drawings pass the check
// at the `Diagram` boundary and are inert; a drawing that could run or load something shows its
// source instead.
import * as pele from 'pele/lazy';
import {afterEach, expect, test, vi} from 'vitest';

import {diagramEngine, peleDiagrams} from '../../src/engines/index.ts';
import {Diagram} from '../../src/react/index.ts';
import {checkedSvg, svgRisk} from '../../src/react/svg-check.ts';
import {notInert, type InertMarkup} from '../support/attacks.ts';
import {breakouts, inertLookalikes} from '../support/svg-breakouts.ts';
import {mount, settle} from './client.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

const engine = peleDiagrams(async () => pele);

/** Still SVG, its links only to web and mail addresses. */
const svgMarkup: InertMarkup = {
  tags: new Set(
    'svg g a title desc path rect circle ellipse line polyline polygon text tspan'.split(' '),
  ),
  attributes: (name) => !name.startsWith('on') && !['src', 'srcdoc', 'xlink:href'].includes(name),
};

const diagrams = {
  flowchart: `flowchart TD
  A[Start] -->|yes| B(Round)
  B --> C{Decide}
  C -.-> D[(Store)]
  classDef hot fill:#f96,stroke:#333,stroke-width:4px
  class A hot
  style B fill:#bbf,color:#fff
  click A "https://example.com" "A tip"
  subgraph S [Group]
    F --> G
  end`,
  sequence: `sequenceDiagram
  autonumber
  actor B as Bob
  participant A as Alice
  A->>B: Hello
  Note over A,B: A note
  alt ok
    A->>B: x
  else not
    B-->>A: y
  end`,
  class: `classDiagram
  class Animal { +String name
    +eat() void }
  Animal <|-- Dog
  link Dog "https://example.com"`,
  state: `stateDiagram-v2
  [*] --> Still
  Still --> Moving
  Moving --> [*]`,
  entities: `erDiagram
  CUSTOMER ||--o{ ORDER : places`,
  gantt: `gantt
  dateFormat YYYY-MM-DD
  section A
  Task :a1, 2024-01-01, 30d
  click a1 href "https://example.com"`,
  pie: `pie title Pets
  "Dogs" : 386
  "Cats" : 85`,
  mindmap: `mindmap
  root((Ideas))
    One
    Two`,
  timeline: `timeline
  2002 : One
  2004 : Two`,
  git: `gitGraph
  commit
  branch develop
  commit
  checkout main
  merge develop`,
  chart: `xychart-beta
  x-axis [jan, feb]
  bar [5000, 6000]`,
  architecture: `architecture-beta
  service db(database)[Database]
  service server(server)[Server]
  db:L -- R:server`,
};

test.each(Object.entries(diagrams))('Pele’s %s passes the check', async (_, source) => {
  const svg = await engine.draw(source);
  expect(svg).not.toBeNull();
  expect(svgRisk(svg ?? '')).toBeNull();
  // As written again, it passes the check at the page too.
  expect(svgRisk(checkedSvg(svg ?? '', 'p-').svg ?? '<script>')).toBeNull();
});

/** Mermaid written to attack: links, markup in labels, styles and directives. */
const hostileSources = [
  'flowchart LR\n  A --> B\n  click A "javascript:alert(1)"',
  'flowchart LR\n  A --> B\n  click A "JaVaScRiPt:alert(1)"',
  'flowchart LR\n  A --> B\n  click A " javascript:alert(1)"',
  'flowchart LR\n  A --> B\n  click A "java\tscript:alert(1)"',
  'flowchart LR\n  A --> B\n  click A "&#106;avascript:alert(1)"',
  'flowchart LR\n  A --> B\n  click A "data:text/html,<script>alert(1)</script>"',
  'flowchart LR\n  A --> B\n  click A href "vbscript:x"',
  'flowchart LR\n  A --> B\n  click A call alert(1)',
  'flowchart LR\n  A["<script>alert(1)</script>"] --> B["<img src=x onerror=alert(1)>"]',
  'flowchart LR\n  A["<foreignObject><body onload=alert(1)>"] --> B',
  'flowchart LR\n  A["`**bold** <svg onload=alert(1)>`"] --> B',
  '%%{init: {"themeCSS": "* { background: url(https://example.com/x) }", "securityLevel": "loose"}}%%\nflowchart LR\n  A --> B',
  '%%{init: {"flowchart": {"htmlLabels": true}}}%%\nflowchart LR\n  A["<a href=javascript:alert(1)>x</a>"] --> B',
  'flowchart LR\n  A@{ img: "https://example.com/a.png", label: "x" }',
  'flowchart LR\n  A@{ icon: "fa:user", label: "<img src=x onerror=alert(1)>" }',
  'sequenceDiagram\n  A->>B: <script>alert(1)</script>\n  link A: Home @ javascript:alert(1)',
  'sequenceDiagram\n  participant A\n  links A: {"x": "javascript:alert(1)"}',
  'classDiagram\n  class A\n  click A href "javascript:alert(1)"',
  'gantt\n  section A\n  T :a1, 2024-01-01, 1d\n  click a1 href "javascript:alert(1)"',
  'mindmap\n  root(("<img src=x onerror=alert(1)>"))',
  'flowchart LR\n  root --> location\n  click root "//example.com"',
];

test.each(hostileSources)('Pele’s drawing of %s is inert', async (source) => {
  const svg = (await engine.draw(source)) ?? '';
  expect(svg).toMatch(/^<svg /);
  expect(svgRisk(svg)).toBeNull();
  expect(notInert(svg, svgMarkup)).toBeNull();
  expect(svg).not.toMatch(
    /<script|<foreignObject|<image|javascript:|vbscript:|data:text|url\((?!#)/i,
  );
});

test('Pele doesn’t draw a style that loads something, which stays as written', async () => {
  expect(
    await engine.draw('flowchart LR\n  A --> B\n  style A fill:url(https://example.com/x)'),
  ).toBeNull();
});

/** Drawings an engine other than Pele, or a broken one, could give. */
const hostileDrawings = [
  '<svg><script>alert(1)</script></svg>',
  '<svg><SCRIPT>alert(1)</SCRIPT></svg>',
  '<svg onload="alert(1)"></svg>',
  '<svg ONLOAD="alert(1)"></svg>',
  '<svg/onload=alert(1)>',
  '<svg><g onclick="alert(1)"></g></svg>',
  '<svg><foreignObject><div onmouseover="alert(1)">x</div></foreignObject></svg>',
  '<svg><foreignobject><iframe src="https://example.com"></iframe></foreignobject></svg>',
  '<svg><a href="javascript:alert(1)"><text>x</text></a></svg>',
  '<svg><a href=" javascript:alert(1)"><text>x</text></a></svg>',
  '<svg><a href="java&#x09;script:alert(1)"><text>x</text></a></svg>',
  '<svg><a href="jav&#x61;script:alert(1)"><text>x</text></a></svg>',
  '<svg><a href="jav&Tab;ascript:alert(1)"><text>x</text></a></svg>',
  '<svg><a href="&#106avascript:alert(1)"><text>x</text></a></svg>',
  '<svg><a href="data:text/html,x"><text>x</text></a></svg>',
  '<svg><a href="//example.com"><text>x</text></a></svg>',
  '<svg><a href="/settings"><text>x</text></a></svg>',
  '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>',
  '<svg><a XLINK:HREF="javascript:alert(1)"><text>x</text></a></svg>',
  '<svg><a href="https://example.com" ping="https://example.com/track"><text>x</text></a></svg>',
  '<svg><use href="https://example.com/sprite.svg#x"/></svg>',
  '<svg><image href="https://example.com/a.png"/></svg>',
  '<svg><animate attributeName="href" to="javascript:alert(1)"/></svg>',
  '<svg><set attributeName="onmouseover" to="alert(1)"/></svg>',
  '<svg><style>@import url(https://example.com/x.css)</style></svg>',
  '<svg><rect style="fill:url(https://example.com/x)"/></svg>',
  '<svg><rect fill="url(&quot;https://example.com/x&quot;)"/></svg>',
  '<svg><rect style="background:image-set(&quot;https://example.com/x&quot; 1x)"/></svg>',
  '<svg><rect style="background:u\\72l(https://example.com/x)"/></svg>',
  '<svg><rect fill="url&#40;https://example.com/x)"/></svg>',
  '<svg><filter><feImage href="https://example.com/a.png"/></filter></svg>',
  '<svg><!-- x --><g></g></svg>',
  '<svg><![CDATA[<img src=x onerror=alert(1)>]]></svg>',
  "<svg><g class='x'></g></svg>",
  '<svg><g class=x></g></svg>',
  '<svg><title><img src=x onerror=alert(1)></title></svg>',
  '<svg></p><img src=x onerror=alert(1)></svg>',
  '<svg><a href="https://example.com" data-x="&#x110000;"><text>x</text></a></svg>',
  '<svg><iframe srcdoc="<script>alert(1)</script>"></iframe></svg>',
];

/** Styles an engine could give: only rules for the drawing, which load nothing, pass. */
const hostileStyles = [
  '<svg><style>.node{fill:red}</style></svg>',
  '<svg id="m"><style>body{display:none}</style></svg>',
  '<svg id="m"><style>#m .a,body{display:none}</style></svg>',
  '<svg id="m"><style>#other .a{display:none}</style></svg>',
  '<svg id="m"><style>#m-x .a{display:none}</style></svg>',
  '<svg id="m"><style>#m~p{display:none}</style></svg>',
  '<svg id="m"><style>#m + p{display:none}</style></svg>',
  '<svg id="m"><style>#m ~ p{display:none}</style></svg>',
  '<svg id="m"><style>#m:is(*) ~ p{display:none}</style></svg>',
  '<svg id="m"><style>#m:is(.a .b) ~ p{display:none}</style></svg>',
  '<svg id="m"><style>#m:is(x,#m a) ~ p{display:none}</style></svg>',
  '<svg id="m"><style>#m .a{display:none}</style></svg>',
  '<svg id="m"><style>#m .a{x:y}}body{display:none}</style></svg>',
  '<svg id="m"><style>#m .a{content:"}"} body{display:none}</style></svg>',
  '<svg id="m"><style>#m .a{content:"x} body{display:none}</style></svg>',
  '<svg id="m"><style>#m .a{x:(}body{display:none})}</style></svg>',
  '<svg id="m"><style>#m .a{x:y}/* */body{display:none}</style></svg>',
  '<svg id="m"><style>#m .a{x:y}@media all{body{display:none}}</style></svg>',
  '<svg id="m"><style>@import "https://example.com/x.css";</style></svg>',
  '<svg id="m"><style>@font-face{font-family:x;src:url(https://example.com/x)}</style></svg>',
  '<svg id="m"><style>#m .a{fill:url(https://example.com/x)}</style></svg>',
  '<svg id="m"><style>#m .a{background:image-set("https://example.com/x" 1x)}</style></svg>',
  '<svg id="m"><style>#m .a{background:\\75rl(https://example.com/x)}</style></svg>',
  '<svg id="m"><style>#m .a{background:&#117;rl(https://example.com/x)}</style></svg>',
  '<svg id="m"><style>#m .a{x:y}&lt;/style&gt;</style></svg>',
  '<svg id="m"><style>#m .a{x:y}<rect/></style></svg>',
  '<svg id="m"><style>#m .a{x:y}</svg>',
  '<svg id="m"><g><svg id="n"><style>#n .a{x:y}</style></svg></g></svg>',
  '<svg id="1m"><style>#1m .a{x:y}</style></svg>',
  '<svg id="m" id="page"><style>#page .a{display:none}</style></svg>',
  '<svg ID="m" id="page"><style>#page .a{display:none}</style></svg>',
  '<svg id="m"></style></svg>',
  // A form feed or a carriage return ends a CSS string as a line feed does.
  '<svg id="r"><style>#r x{fill:"a\f} body{background-color:red} y{"}</style></svg>',
  '<svg id="r"><style>#r x{fill:"a\r} body{background-color:red} y{"}</style></svg>',
  '<svg id="r"><style>#r x{fill:"a&#12;} body{background-color:red} y{"}</style></svg>',
  '<svg id="r"><style>#r x{fill:"a&#13;} body{background-color:red} y{"}</style></svg>',
  '<svg id="r"><style>#r x{fill:\'a\r\n} body{background-color:red} y{\'}</style></svg>',
  // Other control characters, which CSS reads as names or drops.
  '<svg id="r"><style>#r x{fill:red}\v</style></svg>',
  '<svg id="r"><style>#r x{fill:red}&#0;</style></svg>',
];

test.each(breakouts)('%s, which leaves SVG in a page, fails the check', (svg) => {
  expect(svgRisk(svg)).not.toBeNull();
});

test.each([
  '<title>x</title>',
  '<g/>',
  ' x <svg/>',
  '<svg id="r"><title>x</title>',
  '<svg id="r"><g></g>',
  '<svg id="r"><title><title>x</title></title></svg>',
  '<svg id="r"><title><a data-x="x"></a></title></svg>',
  '<svg id="r"><g></G></svg></svg>',
  '',
])('%j isn’t one whole drawing in SVG alone, and fails the check', (svg) => {
  expect(svgRisk(svg)).not.toBeNull();
});

test.each(inertLookalikes)('%s passes, its attributes written escaped', (svg) => {
  const checked = checkedSvg(svg, 'p-');
  expect(checked.risk).toBeNull();
  // No `<` or `>` in an attribute's value, as the drawing writes it.
  for (const [, value] of (checked.svg ?? '').matchAll(/="([^"]*)"/g)) {
    expect(value).not.toMatch(/[<>]/);
  }
});

test.each(hostileStyles)('%s fails the check', (svg) => {
  expect(svgRisk(svg)).not.toBeNull();
});

test('a style’s line breaks read as CSS reads them, each a line feed', () => {
  expect(
    checkedSvg(
      '<svg id="r"><style>#r a{fill:red}\r\n#r b{fill:blue}\f#r c{x:y}</style></svg>',
      'p-',
    ),
  ).toMatchObject({
    svg: '<svg id="p-r"><style>#p-r a{fill:red}\n#p-r b{fill:blue}\n#p-r c{x:y}</style></svg>',
  });
});

test('a style for the drawing alone, which loads nothing, passes the check', () => {
  expect(
    svgRisk(
      '<svg id="mermaid-x1-2" xmlns="http://www.w3.org/2000/svg"><style>#mermaid-x1-2{font-family:"Inter Variable",sans-serif;fill:#333;}#mermaid-x1-2 .node rect,#mermaid-x1-2 [data-look="neo"].node:not(.a) > path{stroke:url(#mermaid-x1-2-gradient);}#mermaid-x1-2>g .a ~ .b{fill:hsl(1, 2%, 3%);}#mermaid-x1-2 .label{content:"{,}"}</style><g class="node"><rect/></g></svg>',
    ),
  ).toBeNull();
});

test.each(hostileDrawings)('%s fails the check', (svg) => {
  expect(svgRisk(svg)).not.toBeNull();
});

test('a drawing within itself and to web addresses passes the check', () => {
  expect(
    svgRisk(
      '<svg xmlns="http://www.w3.org/2000/svg" style="max-width:100%;font-family:var(--pele-font, &quot;Inter&quot;)"><defs><linearGradient id="g"><stop offset="0"/></linearGradient></defs><a href="https://example.com/?a=1&amp;b=2" rel="noopener"><rect fill="url(#g)" aria-label="An image (left)"/></a><use href="#g"/><text>1 &lt; 2 &amp; 3 > 2</text></svg>',
    ),
  ).toBeNull();
});

test('a drawing with a style for itself shows, its ids prefixed from the page’s own id', async () => {
  const styled = diagramEngine(
    async () => '<svg id="m"><style>#m .a{fill:red}</style><g class="a"/></svg>',
  );
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const mounted = await mount(<Diagram source="graph TD" engine={styled} />);
  await settle();
  const figure = mounted.container.querySelector('figure');
  expect(figure?.getAttribute('data-state')).toBe('drawn');
  const id = figure?.querySelector('svg')?.id ?? '';
  expect(id).toMatch(/^[A-Za-z][\w-]*-m$/);
  // Its style is for its root, by the root's prefixed id, and the rest of the drawing stays.
  expect(figure?.querySelector('style')?.textContent).toBe(`#${id} .a{fill:red}`);
  expect(figure?.querySelector('g.a')).not.toBeNull();
  expect(reported).not.toHaveBeenCalled();
  await mounted.unmount();
});

test('a drawing takes no focus of its own and sets no tab order: no autofocus, no tabindex', () => {
  expect(
    checkedSvg(
      '<svg id="m" tabindex="0" autofocus=""><a href="https://example.com" tabindex="1"><text>x</text></a><a href="https://example.com" TABINDEX="-1"><text>y</text></a><g TabIndex="-1" AUTOFOCUS=""/></svg>',
      'p-',
    ).svg,
  ).toBe(
    '<svg id="p-m"><a href="https://example.com" rel="noopener noreferrer"><text>x</text></a><a href="https://example.com" rel="noopener noreferrer"><text>y</text></a><g/></svg>',
  );
});

test('a drawing’s name and description are its first, as the page keeps the first attribute', () => {
  expect(
    checkedSvg(
      '<svg id="m" aria-labelledby="a" aria-labelledby="b" aria-describedby="c" aria-describedby="d"/>',
      'p-',
    ),
  ).toMatchObject({labelledBy: 'p-a', describedBy: 'p-c'});
});

test('a prefix that wouldn’t start an id is a mistake', () => {
  for (const prefix of ['_r_1_-', '1-', '-a-', 'a b-']) {
    expect(() => checkedSvg('<svg id="m"/>', prefix)).toThrow(RangeError);
  }
  expect(checkedSvg('<svg id="m"/>', 'r1-').svg).toBe('<svg id="r1-m"/>');
});

test('a drawing that fails the check shows its source, reported by each diagram that shows it', async () => {
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const hostile = diagramEngine(async () => '<svg onload="alert(1)"></svg>');
  const mounted = await mount(<Diagram source="graph TD" engine={hostile} />);
  await settle();
  expect(mounted.container.querySelector('pre')?.getAttribute('data-state')).toBe('source');
  expect(mounted.container.querySelector('[onload]')).toBeNull();
  expect(reported).toHaveBeenCalledOnce();
  await mounted.unmount();

  // The engine kept the drawing: on the next mount, the check rejects it at once, and says why.
  const again = await mount(<Diagram source="graph TD" engine={hostile} />);
  expect(again.container.querySelector('pre')?.getAttribute('data-state')).toBe('source');
  expect(reported).toHaveBeenCalledTimes(2);
  await again.unmount();
});

test('a drawing it passes, it writes again with its ids prefixed and its links without an opener', () => {
  expect(
    checkedSvg(
      '<svg aria-labelledby="t  d" role="img"><title id="t">T</title><desc ID="d">D</desc><defs><linearGradient id="g"/></defs><rect fill="url(#g)" style="stroke:url(\'#g\')"/><use xlink:href=" #g"/><a href="https://example.com" rel="opener" target="_blank"><text>x</text></a><a href="#t"><text>y</text></a></svg>',
      'p-',
    ),
  ).toEqual({
    svg: '<svg aria-labelledby="p-t p-d" role="img"><title id="p-t">T</title><desc ID="p-d">D</desc><defs><linearGradient id="p-g"/></defs><rect fill="url(#p-g)" style="stroke:url(\'#p-g\')"/><use xlink:href="#p-g"/><a href="https://example.com" target="_blank" rel="noopener noreferrer"><text>x</text></a><a href="#p-t" rel="noopener noreferrer"><text>y</text></a></svg>',
    labelledBy: 'p-t p-d',
    describedBy: null,
    risk: null,
  });
});

test('a style it passes, it writes again with the ids it names prefixed', () => {
  expect(
    checkedSvg(
      '<svg id="m" ID="other"><style>#m .a[data-x="#b{,}"],#m > #b{fill:#333;stroke:url("#g");content:"#b &amp; &lt;"}</style><linearGradient id="g"/></svg>',
      'p-',
    ).svg,
  ).toBe(
    '<svg id="p-m" ID="p-other"><style>#p-m .a[data-x="#b{,}"],#p-m > #p-b{fill:#333;stroke:url("#p-g");content:"#b &amp; &lt;"}</style><linearGradient id="p-g"/></svg>',
  );
});

test('a diagram is a picture, named by its drawing’s title or by its label', async () => {
  const mounted = await mount(
    <>
      <Diagram source={'flowchart LR\n  accTitle: Steps\n  A --> B'} engine={engine} />
      <Diagram source={'flowchart LR\n  A --> B'} engine={engine} />
      <Diagram source={'flowchart LR\n  A --> B'} engine={engine} label="Schaubild" />
    </>,
  );
  await settle();
  const names = [...mounted.container.querySelectorAll('figure')].map((figure) => [
    figure.getAttribute('role'),
    figure.getAttribute('aria-label') ??
      document.getElementById(figure.getAttribute('aria-labelledby') ?? '')?.textContent,
  ]);
  expect(names).toEqual([
    ['img', 'Steps'],
    ['img', 'Diagram'],
    ['img', 'Schaubild'],
  ]);
  await mounted.unmount();
});

test('two drawings on a page keep their own labels', async () => {
  const titled = (title: string) =>
    `flowchart LR\n  accTitle: ${title}\n  accDescr: About ${title}\n  A --> B`;
  const mounted = await mount(
    <>
      <Diagram source={titled('First')} engine={engine} />
      <Diagram source={titled('Second')} engine={engine} />
    </>,
  );
  await settle();
  const labels = [...mounted.container.querySelectorAll('figure, figure > svg')].map((element) =>
    ['aria-labelledby', 'aria-describedby'].map(
      (name) => document.getElementById(element.getAttribute(name) ?? '')?.textContent,
    ),
  );
  expect(labels).toEqual([
    ['First', 'About First'],
    ['First', 'About First'],
    ['Second', 'About Second'],
    ['Second', 'About Second'],
  ]);
  await mounted.unmount();
});

test('a drawing’s ids and references name nothing outside it', async () => {
  const page = document.createElement('div');
  page.innerHTML = '<p id="root">page</p><p id="x">page</p>';
  document.body.append(page);
  const custom = diagramEngine(
    async () =>
      '<svg aria-labelledby="root"><g id="root"/><use href="#x"/><rect fill="url(#x)"/><a href="#root"><text>x</text></a></svg>',
  );
  const mounted = await mount(<Diagram source="graph TD" engine={custom} />);
  await settle();
  const figure = mounted.container.querySelector('figure');
  expect(figure?.getAttribute('data-state')).toBe('drawn');
  expect(document.querySelectorAll('#root, #x')).toHaveLength(2);
  const svg = figure?.querySelector('svg');
  const reference = (value: string | null | undefined) => value?.match(/#([^)]+)/)?.[1] ?? value;
  const names = [
    svg?.getAttribute('aria-labelledby'),
    reference(figure?.querySelector('use')?.getAttribute('href')),
    reference(figure?.querySelector('rect')?.getAttribute('fill')),
    reference(figure?.querySelector('a')?.getAttribute('href')),
  ];
  for (const name of names) {
    expect(page.contains(document.getElementById(name ?? ''))).toBe(false);
  }
  expect(figure?.querySelector('g')?.id).toBe(names[0]);
  await mounted.unmount();
  page.remove();
});
