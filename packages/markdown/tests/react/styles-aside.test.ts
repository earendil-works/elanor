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
    'a mark already in it, which names no style',
    '<b data-markdown-style="5">x</b>',
    '<b>x</b>',
    [],
  ],
])('%s', (_, html, markup, styles) => {
  expect(stylesAside(html)).toEqual({markup, styles});
});
