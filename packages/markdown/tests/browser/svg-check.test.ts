// The SVG check against Chromium's own reading of CSS: a style that would reach past its drawing in
// the page fails the check, and every style the check passes selects, as the page reads it, only
// within its drawing.
import mermaid from 'mermaid';
import {expect, test, vi} from 'vitest';

import {mermaidDiagrams} from '../../src/engines/index.ts';
import {checkedSvg} from '../../src/react/svg-check.ts';
import {breakouts, inertLookalikes, run} from '../support/svg-breakouts.ts';

/** What `svg`'s markup does to the page's background, in a page of its own. */
function pageBackground(svg: string) {
  const page = document.createElement('div');
  page.innerHTML = svg;
  document.body.append(page);
  const background = getComputedStyle(document.body).backgroundColor;
  page.remove();
  return background;
}

// A form feed or a carriage return ends a CSS string as a line feed does, written or as a
// character reference.
const restyling = ['\f', '\r', '&#12;', '&#13;', '\r\n'].map(
  (lineBreak) =>
    `<svg id="r"><style>#r x{fill:"a${lineBreak}} body{background-color:red} y{"}</style></svg>`,
);

test.each(restyling)('%j restyles the page, and fails the check', (svg) => {
  expect(pageBackground(svg)).toBe('rgb(255, 0, 0)');
  expect(checkedSvg(svg, 'p-').risk).not.toBeNull();
  expect(pageBackground('<svg></svg>')).not.toBe('rgb(255, 0, 0)');
});

const sources = [
  'flowchart LR\n  A --> B\n  classDef hot fill:#f00,stroke:#333\n  class A hot',
  'sequenceDiagram\n  A->>B: Hello\n  Note over A,B: A note',
  'classDiagram\n  Animal <|-- Dog',
  'stateDiagram-v2\n  [*] --> Still\n  Still --> [*]',
  'erDiagram\n  CUSTOMER ||--o{ ORDER : places',
  'pie title Pets\n  "Dogs" : 386\n  "Cats" : 85',
  'gitGraph\n  commit\n  branch develop\n  commit',
];

test.each(sources)(
  'the style of Mermaid’s %j selects, as the page reads it, only in its drawing',
  async (source) => {
    const svg = (await mermaidDiagrams(async () => mermaid).light.draw(source)) ?? '';
    const checked = checkedSvg(svg, 'p-');
    const drawing = new DOMParser().parseFromString(checked.svg ?? '', 'image/svg+xml');
    const root = drawing.documentElement.id;
    const css = drawing.querySelector('style')?.textContent ?? '';
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    const selectors = [...sheet.cssRules].flatMap((rule) =>
      rule instanceof CSSStyleRule
        ? rule.selectorText.split(',')
        : [`not a style rule: ${rule.cssText}`],
    );
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors)
      expect(selector.trim()).toMatch(new RegExp(`^#${root}(?=$|[ >.:\\[])`));
  },
);

/** How many times `effects` has run: each run's script sets a name of its own. */
let runs = 0;

/**
 * `markup` in a page of its own: the name its script sets, the page, and whether it restyled the
 * page. The name is this run's, so that a handler of an earlier run, late under load, can't count.
 */
function inPage(markup: string) {
  runs += 1;
  const flag = `${run}${runs}`;
  const page = document.createElement('div');
  page.innerHTML = markup.replaceAll(run, flag);
  document.body.append(page);
  const restyled = getComputedStyle(document.body).backgroundColor === 'rgb(255, 0, 0)';
  return {flag, page, restyled};
}

/** What `markup` that should do nothing does in a page of its own, once a handler would have run. */
async function effects(markup: string) {
  const {flag, page, restyled} = inPage(markup);
  await new Promise((done) => setTimeout(done, 100));
  page.remove();
  return {ran: flag in window, restyled, page};
}

test('as written, the review’s breakouts run a script and restyle the page', async () => {
  const running = inPage(breakouts[0] ?? '');
  // A picture's error handler runs once its load fails: given the time it needs, also under load.
  await vi.waitFor(() => expect(running.flag in window).toBe(true), {timeout: 5_000});
  running.page.remove();
  const restyling = inPage(breakouts[2] ?? '');
  restyling.page.remove();
  expect(restyling.restyled).toBe(true);
});

test.each(breakouts)('%s fails the check', (svg) => {
  expect(checkedSvg(svg, 'p-').risk).not.toBeNull();
});

/** The attribute names of each start tag in `markup`, in order, as the check reads them. */
function attributeNames(markup: string) {
  return [...markup.matchAll(/<[A-Za-z][\w:-]*((?:[ \t\n\r]+[A-Za-z_:][\w:.-]*="[^"]*")*)/g)].map(
    ([, attributes = '']) =>
      [...attributes.matchAll(/[ \t\n\r]+([A-Za-z_:][\w:.-]*)="[^"]*"/g)].map(([, name]) =>
        name?.toLowerCase(),
      ),
  );
}

/**
 * The attributes Chromium gives each element of `page` that its input `svg` didn't have, other
 * than the `rel` a link gets: none, when the check wrote each value as one.
 */
function addedAttributes(svg: string, page: Element) {
  const had = attributeNames(svg);
  return [...page.querySelectorAll('*')].flatMap((element, index) =>
    element
      .getAttributeNames()
      .map((name) => name.toLowerCase())
      .filter((name) => !(had[index] ?? []).includes(name) && name !== 'rel'),
  );
}

test.each(inertLookalikes)(
  '%s, written again, runs nothing, and Chromium parses the elements the check read',
  async (svg) => {
    const checked = checkedSvg(svg, 'p-').svg ?? '';
    const {ran, restyled, page} = await effects(checked);
    expect([ran, restyled]).toEqual([false, false]);
    const read = [...checked.matchAll(/<([A-Za-z][\w:-]*)/g)].map(([, name]) =>
      name?.toLowerCase(),
    );
    const parsed = [...page.querySelectorAll('*')].map((element) =>
      element.localName.toLowerCase(),
    );
    expect(parsed).toEqual(read);
    expect(addedAttributes(svg, page)).toEqual([]);
  },
);

/** A generator of numbers in [0, 1), the same for the same seed: mulberry32. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const script = `<img src=x onerror=window.${run}=1>`;
const restyle = '<style>body{background-color:rgb(255, 0, 0)}</style>';

/**
 * A drawing of SVG elements the check allows, title and desc among them, with pieces written to
 * leave SVG here and there: markup in attribute values and in text, comments and CDATA, end tags
 * that don't match, elements left open and content after the root.
 */
function generated(next: () => number) {
  // An item of a list that isn't empty: `next()` is below 1, so the index is within it.
  const pick = (items: readonly string[]) => items[Math.floor(next() * items.length)] ?? '';
  const attributes = [
    '',
    ' id="x"',
    ' href="#x"',
    ' fill="url(#x)"',
    ` data-x="</title>${script}"`,
    ` data-x="</desc></svg>${restyle}"`,
    ' data-x="&lt;/title&gt;"',
    ` data-x="&quot; onload=&quot;window.${run}=1"`,
    ' data-x="&amp;quot; x=&amp;quot;"',
    ` aria-label="&quot;&gt;&lt;img src=x onerror=window.${run}=1&gt;"`,
    ` aria-label="</style>${script}"`,
  ];
  const texts = [
    't',
    '&lt;b&gt;',
    '<!--',
    '-->',
    '<![CDATA[',
    ']]>',
    script,
    restyle,
    '</title>',
    '</svg>',
  ];
  const names = ['g', 'title', 'desc', 'a', 'text', 'tspan', 'rect', 'svg'];
  const element = (depth: number): string => {
    if (depth > 3 || next() < 0.25) return next() < 0.9 ? 't' : pick(texts);
    const name = pick(names);
    const children = Array.from({length: Math.floor(next() * 3)}, () => element(depth + 1)).join(
      '',
    );
    const end = next() < 0.95 ? `</${name}>` : next() < 0.5 ? '' : `</${pick(names)}>`;
    return `<${name}${pick(attributes)}>${children}${end}`;
  };
  const style = next() < 0.3 ? '<style>#r a{fill:red}</style>' : '';
  // After the root, the page's HTML: text, or SVG's elements and a style as HTML.
  const after =
    next() < 0.15
      ? pick([...texts, '<g></g>', '<title>t</title>', '<style>#r a{fill:red}</style>'])
      : '';
  return `<svg id="r">${style}${element(0)}${element(1)}</svg>${after}`;
}

test('drawings the check passes, Chromium parses as the check reads them: SVG alone, inert', async () => {
  const next = random(20_251_201);
  let passed = 0;
  for (let index = 0; index < 1_500; index++) {
    const svg = generated(next);
    const checked = checkedSvg(svg, 'p-');
    if (checked.risk !== null) continue;
    passed += 1;
    const page = document.createElement('div');
    page.innerHTML = checked.svg;
    document.body.append(page);
    const parsed = [...page.querySelectorAll('*')];
    const read = [...checked.svg.matchAll(/<([A-Za-z][\w:-]*)/g)].map(([, name]) => name);
    const background = getComputedStyle(document.body).backgroundColor;
    const added = addedAttributes(svg, page);
    page.remove();
    const found = {
      svg,
      added,
      outsideSvg: parsed.filter((element) => element.namespaceURI !== 'http://www.w3.org/2000/svg')
        .length,
      elements: parsed.map((element) => element.localName.toLowerCase()).join(' '),
      restyled: background === 'rgb(255, 0, 0)',
    };
    expect(found).toEqual({
      svg,
      added: [],
      outsideSvg: 0,
      elements: read.map((name) => name?.toLowerCase()).join(' '),
      restyled: false,
    });
  }
  // The handlers of pictures in any of them would have run by now.
  await new Promise((done) => setTimeout(done, 100));
  expect(run in window).toBe(false);
  // Enough of them pass for the comparison to mean something.
  expect(passed).toBeGreaterThan(100);
});
