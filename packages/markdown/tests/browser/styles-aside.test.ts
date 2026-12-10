// The formula's styles kept aside against the browser's own reading, in Chromium and WebKit: for
// markup well formed or not, each element the page makes has the style the scanner kept for it, and
// none keeps a `style` attribute, which a strict CSP would refuse.
import {expect, test} from 'vitest';

import {stylesAside} from '../../src/react/styles-aside.ts';

/** Each element the page makes of `html`: its name and its style as the page reads it. */
function read(html: string, styles: readonly string[] = []) {
  const page = new DOMParser().parseFromString(`<body>${html}`, 'text/html');
  return [...page.body.querySelectorAll('*')].map((element) => {
    const mark = element.getAttribute('data-markdown-style');
    return {
      name: element.localName,
      style: mark === null ? element.getAttribute('style') : (styles[Number(mark)] ?? 'unknown'),
      kept: element.hasAttribute('style'),
    };
  });
}

/** What the page makes of `html`, and of it with its styles aside. */
function compared(html: string) {
  // None of these has a mark of its own, which would be refused.
  const aside = stylesAside(html) ?? {markup: 'refused', styles: []};
  const original = read(html).map(({name, style}) => ({name, style, kept: false}));
  return {html, original, aside: read(aside.markup, aside.styles)};
}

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

const pieces = [
  '<b style="color:red">',
  "<i style='top:0'>",
  '<s style=left:0>',
  '<span/style="a:b">',
  '<u title="t"style="c:d">',
  '<em a"b style="e:f">',
  '<b\u00a0style="g:h">',
  '<i\vstyle="i:j">',
  '<b title=">" style="k:l">',
  '<b title="x style="m:n">',
  '<b style="o:p" style="q:r">',
  '<b STYLE="s:&quot;t&quot;">',
  '<b style',
  '<b style=">',
  '<b style = "u:v" >',
  '</b style="w:x">',
  '</i>',
  '<!-->',
  '<!--->',
  '<!-- a --!>',
  '<!-- b -->',
  '<!--',
  '<!x style="y:z">',
  '<?x style="y:z">',
  '<textarea><b style="a:a"></textarea>',
  '<textarea style="e:e" title=x><b style="f:f"></textarea>',
  "<title style='g:g'>t</title>",
  '<title><i style="b:b"></title>',
  '<script><b style="c:c"></script>',
  '<style>b{x:y}</style>',
  'text ',
  'a style="d:d" ',
  '> ',
  '" ',
  "' ",
  '= ',
  '/',
];

test.each([
  '<b\u00a0style="color:red">x</b>',
  '<b a"b style="color:red">x</b>',
  '<!--><b style="color:red">x</b>',
  '<!-- a --!><b style="color:red">x</b>',
  '<b>x</b style="color:red"><!x style="a"><?x style="b">',
  '<span/style="color:red">x</span><i title="t"/style=top:0 />',
  '<b title="t"style="color:red">x</b>',
])('%j reads as the page reads it', (html) => {
  const {original, aside} = compared(html);
  expect(aside).toEqual(original);
});

test('markup of every kind, well formed or not, reads as the page reads it', () => {
  const next = random(20_261_210);
  for (let index = 0; index < 2_000; index++) {
    const count = 1 + Math.floor(next() * 8);
    const html = Array.from(
      {length: count},
      () => pieces[Math.floor(next() * pieces.length)] ?? '',
    ).join('');
    const {original, aside} = compared(html);
    expect({html, aside}).toEqual({html, aside: original});
  }
});
