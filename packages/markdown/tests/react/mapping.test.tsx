// Each construct renders as the component the map names for it, with Elanor's props: a map of plain
// elements (support.tsx) writes them out, so each case's HTML shows what the components got.
import {expect, test} from 'vitest';

import {Markdown} from '../../src/react/index.ts';
import {html, plainComponents} from './support.tsx';

const render = (text: string, writing = false) =>
  html(<Markdown text={text} writing={writing} components={plainComponents} />);

test.each([
  ['# One\n\n###### Six\n\nTitle\n=====', '<main><h1>One</h1><h6>Six</h6><h1>Title</h1></main>'],
  [
    'a *b* **c** ~~d~~ `e` <kbd>K</kbd> H<sub>2</sub>O x<sup>2</sup> <u>u</u> <mark>m</mark> <small>s</small>',
    '<main><p>a <em>b</em> <strong>c</strong> <del>d</del> <code>e</code> <kbd>K</kbd> H<sub>2</sub>O x<sup>2</sup> <u>u</u> <mark>m</mark> <small>s</small></p></main>',
  ],
  [
    '[web](https://example.com "T") [local](docs/a.md) <https://example.org>',
    '<main><p><a href="https://example.com" title="T">web</a> <span data-local="docs/a.md">local</span> <a href="https://example.org">https://example.org</a></p></main>',
  ],
  [
    'Hi @ann, see @devbox:src/a.ts',
    '<main><p>Hi <span data-mention="ann"></span>, see <span data-place="devbox" data-path="src/a.ts"></span></p></main>',
  ],
  ['line one  \nline two', '<main><p>line one<br/>line two</p></main>'],
  [
    '- a\n- b\n\n3. x\n4. y',
    '<main><ul data-loose="false"><li>a</li><li>b</li></ul><ol start="3" data-loose="false"><li>x</li><li>y</li></ol></main>',
  ],
  [
    '- a\n\n  more\n- b',
    '<main><ul data-loose="true"><li><p>a</p><p>more</p></li><li><p>b</p></li></ul></main>',
  ],
  [
    '- [ ] open\n- [x] done',
    '<main><ul data-loose="false"><li data-task="0 false">open</li><li data-task="1 true">done</li></ul></main>',
  ],
  [
    '| a | b | c |\n|:-|:-:|-:|\n| 1 | 2 | 3 |',
    '<main><table><thead><tr data-head="true"><th data-align="start">a</th><th data-align="center">b</th><th data-align="end">c</th></tr></thead><tbody><tr data-head="false"><td data-align="start">1</td><td data-align="center">2</td><td data-align="end">3</td></tr></tbody></table></main>',
  ],
  [
    '| a |\n|---|',
    '<main><table><thead><tr data-head="true"><th>a</th></tr></thead><tbody></tbody></table></main>',
  ],
  [
    '```ts\nlet a;\n```\n\n    indented',
    '<main><pre data-language="ts" data-open="false">let a;</pre><pre data-open="false">indented</pre></main>',
  ],
  ['```js\nlet a;', '<main><pre data-language="js" data-open="true">let a;</pre></main>'],
  [
    'Inline $x^2$ and $$y$$.\n\n$$\nz\n$$',
    '<main><p>Inline <span data-math="inline">x^2</span> and <span data-math="display">y</span>.</p><span data-math="display">z</span></main>',
  ],
  ['```mermaid\ngraph TD\n```', '<main><div data-diagram="">graph TD</div></main>'],
  ['> quote\n\n---', '<main><blockquote><p>quote</p></blockquote><hr/></main>'],
  // A `<br>` between blocks is a block of its own.
  ['a\n\n<br>\n\nb', '<main><p>a</p><br/><p>b</p></main>'],
])('%j', (text, expected) => {
  expect(render(text)).toBe(expected);
});

test('a single line break breaks the line with `breaks`', () => {
  expect(html(<Markdown text={'a\nb'} breaks components={plainComponents} />)).toBe(
    '<main><p>a<br/>b</p></main>',
  );
});

test.each([
  // Pictures with spaces and line breaks between them are one run, a space between each two.
  [
    '![a](https://e.com/a.png) ![b](https://e.com/b.png)\n![c](https://e.com/c.png)',
    '<main><p><span data-images=""><img src="https://e.com/a.png" alt="a" loading="lazy"/> <img src="https://e.com/b.png" alt="b" loading="lazy"/> <img src="https://e.com/c.png" alt="c" loading="lazy"/></span></p></main>',
  ],
  [
    'text ![a](https://e.com/a.png) more',
    '<main><p>text <span data-images=""><img src="https://e.com/a.png" alt="a" loading="lazy"/></span> more</p></main>',
  ],
  // Inside a link, a picture is its description: nothing pressable nests.
  [
    '[![a](https://e.com/a.png)](https://e.com)',
    '<main><p><a href="https://e.com">a</a></p></main>',
  ],
])('pictures: %j', (text, expected) => {
  expect(render(text)).toBe(expected);
});

test.each([
  // Repaired: the open emphasis closes.
  ['Hello **wor', '<main><p>Hello <strong>wor</strong></p></main>'],
  // Held: the marker sits where the held tail starts, inside the innermost last block.
  [
    '- a\n- b [li',
    '<main><ul data-loose="false"><li>a</li><li>b<span data-reveal="hold"></span></li></ul></main>',
  ],
  [
    '| a |\n|---|\n| 1 [x',
    '<main><table><thead><tr data-head="true"><th>a<span data-reveal="hold"></span></th></tr></thead><tbody></tbody></table></main>',
  ],
  ['Text $x^', '<main><p>Text<span data-reveal="hold"></span></p></main>'],
  ['```js\nlet a;\nlet', '<main><pre data-language="js" data-open="true">let a;\nlet</pre></main>'],
])('while writing: %j', (text, expected) => {
  expect(render(text, true)).toBe(expected);
});

test('a finished text is never repaired', () => {
  expect(render('Hello **wor')).toBe('<main><p>Hello **wor</p></main>');
});
