// Each construct renders as the component the map names for it, with Elanor's props: a map of plain
// elements (support.tsx) writes them out, so each case's HTML shows what the components got.
import {expect, test} from 'vitest';

import {githubTags} from '../../src/core/index.ts';
import {
  Markdown,
  MarkdownElement,
  useMarkdownBlockOpen,
  type MarkdownComponents,
} from '../../src/react/index.ts';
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
    '[a *`b`*](https://e.com) [`c`](docs/a.md) [`d`][r] `e`\n\n[r]: https://f.com',
    '<main><p><a href="https://e.com">a <em><code data-in-link="true">b</code></em></a> <span data-local="docs/a.md"><code data-in-link="true">c</code></span> <a href="https://f.com"><code data-in-link="true">d</code></a> <code>e</code></p></main>',
  ],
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
  // Inside a link, a picture renders with `inLink`, as a badge: nothing pressable nests.
  [
    '[![a](https://e.com/a.png)](https://e.com)',
    '<main><p><a href="https://e.com"><img src="https://e.com/a.png" alt="a" loading="lazy" data-in-link="true"/></a></p></main>',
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
  ['```js\n', '<main></main>'],
  [
    '- a\n  ```js\n',
    '<main><ul data-loose="false"><li>a<span data-reveal="hold"></span></li></ul></main>',
  ],
  // A component reads whether its block grows, on the server too: only in the last.
  [
    'Hi @ann now\n\nAsk @bob now',
    '<main><p>Hi <span data-mention="ann"></span> now</p><p>Ask <span data-mention="bob" data-block-open="true"></span> now</p></main>',
  ],
])('while writing: %j', (text, expected) => {
  expect(render(text, true)).toBe(expected);
});

/** GitHub's tags and one of the app's, which the app's component draws. */
const citations = {...githubTags, citation: ['id']};
const withCitations: MarkdownComponents = {
  ...plainComponents,
  elements: {
    citation: ({attributes, children}) => <cite data-id={attributes.id}>{children}</cite>,
    // A component of the app's may draw the default around what it adds.
    div: (props) => (
      <section data-log="">
        <MarkdownElement {...props} />
      </section>
    ),
  },
};

test.each([
  [
    'See <citation id="3">the report</citation>, <span title="t">a <b>span</b></span>.',
    '<main><p>See <cite data-id="user-content-3">the report</cite>, <span title="t">a <strong>span</strong></span>.</p></main>',
  ],
  ['<div>\nx\n</div>', '<main><section data-log=""><div>x</div></section></main>'],
  [
    '<details>\n<summary>Hi <kbd>K</kbd></summary>\nBody\n</details>',
    '<main><details><summary>Hi <kbd>K</kbd></summary>Body</details></main>',
  ],
  // Nothing pressable nests in a link, or in a summary.
  [
    '<a href="https://e.com">a [b](https://f.com) <img src="https://e.com/c.png" alt="c"> <a name="d">d</a></a>',
    '<main><p><a href="https://e.com">a b <img src="https://e.com/c.png" alt="c" loading="lazy" data-in-link="true"/> </a><a name="user-content-d">d</a></p></main>',
  ],
  [
    '<a href="https://e.com"><code>c</code></a> <a name="d"><code>d</code></a> <code>e</code>',
    '<main><p><a href="https://e.com"><code data-in-link="true">c</code></a> <a name="user-content-d"><code data-in-link="true">d</code></a> <code>e</code></p></main>',
  ],
  [
    '<details>\n<summary><code>s</code></summary>\n\n`b`\n</details>',
    '<main><details><summary><code data-in-link="true">s</code></summary><p><code>b</code></p></details></main>',
  ],
  [
    '<details>\n<summary><a href="https://e.com">a</a> <img src="https://e.com/c.png" alt="c"></summary>\n</details>',
    '<main><details><summary>a <img src="https://e.com/c.png" alt="c" loading="lazy" data-in-link="true"/></summary></details></main>',
  ],
  [
    '<div><a href="https://e.com"><table><tr><td><img src="https://e.com/c.png" alt="c"></td></tr></table></a></div>',
    '<main><section data-log=""><div><table><tbody><tr data-head="false"><td><a href="https://e.com"><img src="https://e.com/c.png" alt="c" loading="lazy" data-in-link="true"/></a></td></tr></tbody></table></div></section></main>',
  ],
  // A row group bounds `rowspan`, `0` reaching its end: the table has one body.
  [
    '<table><tbody><tr><td rowspan="0">A</td><td>B</td></tr><tr><td>C</td></tr></tbody><tbody><tr><td>D</td><td>E</td></tr></tbody></table>',
    '<main><table><tbody><tr data-head="false"><td rowSpan="2">A</td><td>B</td></tr><tr data-head="false" data-spanned-edges="start"><td>C</td></tr><tr data-head="false"><td>D</td><td>E</td></tr></tbody></table></main>',
  ],
  // An open tag closes while it's written, also one that holds the blocks after it.
  ['<details>\n<summary>Hi', '<main><details><summary>Hi</summary></details></main>', true],
  [
    '<details>\n<summary>Hi</summary>\n\nBody **bo',
    '<main><details><summary>Hi</summary><p>Body <strong>bo</strong></p></details></main>',
    true,
  ],
  // One hold marker, after what shows: never in an inline element, a void one or a table's rows.
  [
    'A <span>a</span> and <span>b</span> [hi',
    '<main><p>A <span>a</span> and <span>b</span><span data-reveal="hold"></span></p></main>',
    true,
  ],
  [
    '<div>\n<hr>\n<kb',
    '<main><section data-log=""><div><hr/><span data-reveal="hold"></span></div></section></main>',
    true,
  ],
  [
    '<table><tr><td></td><td',
    '<main><table><tbody><tr data-head="false"><td><span data-reveal="hold"></span></td></tr></tbody></table></main>',
    true,
  ],
])('raw HTML an allowlist draws: %j', (text, expected, writing = false) => {
  expect(
    html(
      <Markdown text={text} writing={writing} allowedTags={citations} components={withCitations} />,
    ),
  ).toBe(expected);
});

test('outside a block, such as in `root`, nothing grows', () => {
  const components: MarkdownComponents = {
    ...plainComponents,
    root: function Root({children}) {
      return <main data-block-open={useMarkdownBlockOpen()}>{children}</main>;
    },
  };
  expect(html(<Markdown text="Hi there" writing components={components} />)).toBe(
    '<main data-block-open="false"><p>Hi there</p></main>',
  );
});

test('a finished text is never repaired', () => {
  expect(render('Hello **wor')).toBe('<main><p>Hello **wor</p></main>');
});

test.each([
  [
    'The release brings two changes.',
    '<main><p>The release brings <span>two changes.</span></p></main>',
  ],
  [
    '- buy some fresh milk\n- and bread',
    '<main><ul data-loose="false"><li>buy some <span>fresh milk</span></li><li>and bread</li></ul></main>',
  ],
  // A last word over 12 characters, or a pair over 24, fills a line well enough.
  ['It needs internationalization', '<main><p>It needs internationalization</p></main>'],
  ['It is abcdefghijklm abcdefghijk', '<main><p>It is abcdefghijklm abcdefghijk</p></main>'],
  // Only where the paragraph ends in text.
  [
    'Run the tests with `pnpm test`',
    '<main><p>Run the tests with <code>pnpm test</code></p></main>',
  ],
  ['Some **very bold words**', '<main><p>Some <strong>very bold words</strong></p></main>'],
  ['Two words', '<main><p>Two words</p></main>'],
])('a paragraph’s last two words stay together: %j', (text, expected) => {
  expect(render(text)).toBe(expected);
});

test('the last two words stay together in every paragraph but the one being written', () => {
  const text = 'The first paragraph is complete.\n\nA second one.\n\nThe third is being written';
  expect(render(text, true)).toBe(
    '<main><p>The first paragraph <span>is complete.</span></p><p>A <span>second one.</span></p><p>The third is being written</p></main>',
  );
  expect(render(text)).toBe(
    '<main><p>The first paragraph <span>is complete.</span></p><p>A <span>second one.</span></p><p>The third is <span>being written</span></p></main>',
  );
});

test('the words held together copy as written, without a no-break space', () => {
  const text = 'The release brings two changes.';
  const output = render(text);
  expect(output).not.toContain('\u00a0');
  expect(output.replaceAll(/<[^>]*>/g, '')).toBe(text);
});
