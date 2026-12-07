// Formulas, with cases ported from pi's terminal Markdown tests (packages/tui/test/markdown.test.ts).
// Expected HTML written by hand; `support/to-html.ts` writes formulas as `data-math` elements.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

const html = (markdown: string) => toHtml(parse(markdown, {breaks: false, taskOffset: 0}));
const inline = (tex: string) => `<span data-math="inline">${tex}</span>`;
const display = (tex: string) => `<div data-math="display">${tex}</div>\n`;
const table = (header: string, align = '') =>
  `<table>\n<thead>\n<tr>\n<th${align}>${header}</th>\n<th>B</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td${align}>1</td>\n<td>2</td>\n</tr>\n</tbody>\n</table>\n`;
const tableSource = '| A | B |\n|---|---|\n| 1 | 2 |';

test.each([
  [
    String.raw`A map $\mathbb{C}^3 \to \mathbb{C}^3$, $xy$, $x-y$, $-x$, $\frac{1}{2}$, $\rightarrow$, and \(s \to \infty\).`,
    `<p>A map ${inline(String.raw`\mathbb{C}^3 \to \mathbb{C}^3`)}, ${inline('xy')}, ${inline('x-y')}, ${inline('-x')}, ${inline(String.raw`\frac{1}{2}`)}, ${inline(String.raw`\rightarrow`)}, and ${inline(String.raw`s \to \infty`)}.</p>\n`,
  ],
  [
    String.raw`Inline display $$\sum_i x_i$$ and \[y\] stay in the line.`,
    `<p>Inline display <span data-math="display">\\sum_i x_i</span> and <span data-math="display">y</span> stay in the line.</p>\n`,
  ],
  [
    'Underscores $a_1 * b_2$ stay in the formula.',
    `<p>Underscores ${inline('a_1 * b_2')} stay in the formula.</p>\n`,
  ],
])('a formula in a line: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

test.each([
  [
    String.raw`Before

$$\{3x+2y,\; x \in \{0, \pm 1\}\}$$

after`,
    `<p>Before</p>\n${display(String.raw`\{3x+2y,\; x \in \{0, \pm 1\}\}`)}<p>after</p>\n`,
  ],
  [
    String.raw`Before

\[
E \approx \frac{0.1\ \text{lux}}{100\ \text{lm/W}}
\]

after`,
    `<p>Before</p>\n${display(String.raw`E \approx \frac{0.1\ \text{lux}}{100\ \text{lm/W}}`)}<p>after</p>\n`,
  ],
  [
    String.raw`Consider the matrix
\[
A=
\begin{pmatrix}
\pi & 0\\
0 & \frac{1}{\pi}
\end{pmatrix}.
\]`,
    `<p>Consider the matrix</p>\n${display(String.raw`A=
\begin{pmatrix}
\pi &amp; 0\\
0 &amp; \frac{1}{\pi}
\end{pmatrix}.`)}`,
  ],
  ['```math\n\\int_0^1 x\\,dx\n```', display(String.raw`\int_0^1 x\,dx`)],
  [`$$\na\n+ b\n$$\n\n${tableSource}`, `${display('a\n+ b')}${table('A')}`],
])('a formula on lines of its own: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

test('formulas in lists and tables', () => {
  expect(html('- Formula: $F_1 = u^2$\n\n| Value |\n| --- |\n| $\\mathbb{C}^3$ |')).toBe(
    `<ul>\n<li>Formula: ${inline('F_1 = u^2')}</li>\n</ul>\n<table>\n<thead>\n<tr>\n<th>Value</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>${inline(String.raw`\mathbb{C}^3`)}</td>\n</tr>\n</tbody>\n</table>\n`,
  );
});

test.each([
  ['$5', '<p>$5</p>\n'],
  ['$5 and $6', '<p>$5 and $6</p>\n'],
  ['$ x$', '<p>$ x$</p>\n'],
  ['$x $', '<p>$x $</p>\n'],
  [
    'Costs $5 and $10 or $8k–$12k; use `$x$`, $HOME, and ${PATH}.',
    '<p>Costs $5 and $10 or $8k–$12k; use <code>$x$</code>, $HOME, and ${PATH}.</p>\n',
  ],
  [
    'Paths: $HOME/$USER and $XDG_CONFIG_HOME/$APP_CONFIG',
    '<p>Paths: $HOME/$USER and $XDG_CONFIG_HOME/$APP_CONFIG</p>\n',
  ],
  ['Costs +$50 for **this** option.', '<p>Costs +$50 for <strong>this</strong> option.</p>\n'],
  [
    '**A:** costs +$50 (once).\n**B:** next.',
    '<p><strong>A:</strong> costs +$50 (once).\n<strong>B:</strong> next.</p>\n',
  ],
  [
    '**A:** costs $x + y\n**B:** next.',
    '<p><strong>A:</strong> costs $x + y\n<strong>B:</strong> next.</p>\n',
  ],
  ['A formula $x\ny$ stays on one line.', '<p>A formula $x\ny$ stays on one line.</p>\n'],
  [String.raw`Escaped \$x-y\$.`, '<p>Escaped $x-y$.</p>\n'],
  [
    '```text\n$\\mathbb{C}^3$\n```',
    '<pre><code class="language-text">$\\mathbb{C}^3$\n</code></pre>\n',
  ],
])('not a formula: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

// In a finished text, an opening without its closing delimiter is text: `\(` and `\[` are then
// CommonMark's escaped brackets.
test.each([
  [String.raw`Streaming $\mathbb{C}^3`, '<p>Streaming $\\mathbb{C}^3</p>\n'],
  [String.raw`Map \(\mathbb{C}^3`, '<p>Map (\\mathbb{C}^3</p>\n'],
  ['\\[\nx^2', '<p>[\nx^2</p>\n'],
  [
    `Intro\n\n$$\n\n${tableSource}\n\nAfter`,
    `<p>Intro</p>\n<p>$$</p>\n${table('A')}<p>After</p>\n`,
  ],
  [`$$\nx = 1\n\n${tableSource}`, `<p>$$\nx = 1</p>\n${table('A')}`],
  [
    `Intro\n\n$$\nx = 1\n\n${tableSource}\n\n$$\ny^2\n$$`,
    `<p>Intro</p>\n<p>$$\nx = 1</p>\n${table('A')}${display('y^2')}`,
  ],
  [
    '$$\n\n| A |\n:---:\n| 1 |',
    '<p>$$</p>\n<table>\n<thead>\n<tr>\n<th align="center">A</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td align="center">1</td>\n</tr>\n</tbody>\n</table>\n',
  ],
  [`\\[\nx^2\n\n${tableSource}`, `<p>[\nx^2</p>\n${table('A')}`],
  [
    '$$\nx^2\n\nValue\n| --- |\n1',
    '<p>$$\nx^2</p>\n<table>\n<thead>\n<tr>\n<th>Value</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>1</td>\n</tr>\n</tbody>\n</table>\n',
  ],
  ['$$\na\n\nb\n$$', '<p>$$\na</p>\n<p>b\n$$</p>\n'],
  // Never across a table, even without a blank line: `$$` is the table's last row.
  [
    `$$\nx = 1\n${tableSource}\n$$`,
    '<p>$$\nx = 1</p>\n<table>\n<thead>\n<tr>\n<th>A</th>\n<th>B</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>1</td>\n<td>2</td>\n</tr>\n<tr>\n<td>$$</td>\n<td></td>\n</tr>\n</tbody>\n</table>\n',
  ],
])('an opening without its closing delimiter is text: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

test('TeX a renderer may not know is still a formula: the math engine decides', () => {
  expect(html(String.raw`Unknown $x + \unknown{y}$ after`)).toBe(
    `<p>Unknown ${inline(String.raw`x + \unknown{y}`)} after</p>\n`,
  );
});
