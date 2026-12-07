// The SVG check against Chromium's own reading of CSS: a style that would reach past its drawing in
// the page fails the check, and every style the check passes selects, as the page reads it, only
// within its drawing.
import mermaid from 'mermaid';
import {expect, test} from 'vitest';

import {mermaidDiagrams} from '../../src/engines/index.ts';
import {checkedSvg} from '../../src/react/svg-check.ts';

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
