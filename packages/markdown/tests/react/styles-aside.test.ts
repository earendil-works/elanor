// `stylesAside`: markup's `style` attributes kept aside, each one's place marked, so a page whose CSP
// refuses styles in markup sets them through the CSSOM instead.
import {expect, test} from 'vitest';

import {stylesAside} from '../../src/react/styles-aside.ts';

test.each([
  [
    'KaTeX’s markup',
    '<span class="strut" style="height:0.4306em;"></span><span class="mord">x</span>',
    '<span class="strut" data-markdown-style="0"></span><span class="mord">x</span>',
    ['height:0.4306em;'],
  ],
  [
    'quoted each way, and bare',
    `<b style='color:red'></b><i style=color:blue></i><s STYLE="top:0"></s>`,
    '<b data-markdown-style="0"></b><i data-markdown-style="1"></i><s data-markdown-style="2"></s>',
    ['color:red', 'color:blue', 'top:0'],
  ],
  [
    'only the first of two',
    '<b style="color:red" title="t" style="color:blue">x</b>',
    '<b title="t" data-markdown-style="0">x</b>',
    ['color:red'],
  ],
  [
    'character references, as the page reads them',
    '<b style="font-family:&quot;A&quot;;color:&#x72;ed"></b>',
    '<b data-markdown-style="0"></b>',
    ['font-family:"A";color:red'],
  ],
  [
    'text, a comment and a text-only element, as written',
    '<b>a style="x" b</b><!-- <i style="x"> --><textarea><i style="x"></textarea>',
    '<b>a style="x" b</b><!-- <i style="x"> --><textarea><i style="x"></textarea>',
    [],
  ],
  [
    'after a slash, which separates attributes as a space does',
    '<span/style="color:red">x</span><i title="t"/style=top:0 />',
    '<span data-markdown-style="0">x</span><i title="t" data-markdown-style="1" />',
    ['color:red', 'top:0'],
  ],
  [
    'right after a quoted value',
    '<b title="t"style="color:red">x</b>',
    '<b title="t" data-markdown-style="0">x</b>',
    ['color:red'],
  ],
  [
    'after a no-break space, which is no space in HTML: a tag of a longer name',
    '<b\u00a0style="color:red">x</b>',
    '<b\u00a0style="color:red">x</b>',
    [],
  ],
  [
    'after a quote in a name, which opens no value',
    '<b a"b style="color:red">x</b>',
    '<b a"b data-markdown-style="0">x</b>',
    ['color:red'],
  ],
  [
    'after a comment of no text, `<!-->`',
    '<!--><b style="color:red">x</b>',
    '<!--><b data-markdown-style="0">x</b>',
    ['color:red'],
  ],
  [
    'after a comment that ends with `--!>`',
    '<!-- a --!><b style="color:red">x</b>',
    '<!-- a --!><b data-markdown-style="0">x</b>',
    ['color:red'],
  ],
  [
    'in an end tag or a comment of `<!` or `<?`, which make no element',
    '<b>x</b style="color:red"><!x style="a"><?x style="b">',
    '<b>x</b style="color:red"><!x style="a"><?x style="b">',
    [],
  ],
  [
    'on an element whose content is text, which keeps its content',
    '<textarea style="color:red"><b style="x"></textarea>',
    '<textarea data-markdown-style="0"><b style="x"></textarea>',
    ['color:red'],
  ],
  [
    'with the mark’s name as text, as `$\\text{data-markdown-style}$` draws it',
    '<span class="mord text">data-markdown-style</span>',
    '<span class="mord text">data-markdown-style</span>',
    [],
  ],
  [
    'with an attribute that only looks like the mark: HTML lowercases ASCII alone',
    '<b data-mar\u212Adown-style="0">x</b>',
    '<b data-mar\u212Adown-style="0">x</b>',
    [],
  ],
  [
    'with the mark in an end tag or a comment, which make no element',
    '<b>x</b data-markdown-style="0"><!-- data-markdown-style="0" -->',
    '<b>x</b data-markdown-style="0"><!-- data-markdown-style="0" -->',
    [],
  ],
])('%s', (_, html, markup, styles) => {
  expect(stylesAside(html)).toEqual({markup, styles});
});

// A mark in the markup itself could name a style for another element: the markup is refused.
test.each([
  ['a mark', '<b data-markdown-style="5">x</b>'],
  ['one right after a quoted value', '<span title="x"data-markdown-style="0">x</span>'],
  ['one in capitals', '<span DATA-MARKDOWN-STYLE="0">x</span>'],
  ['one on an element whose content is text', '<textarea data-markdown-style="0"></textarea>'],
])('HTML with %s of its own is refused', (_, html) => {
  expect(() => stylesAside(html)).toThrow(TypeError);
});
