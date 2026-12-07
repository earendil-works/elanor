// Mentions and file references, as their text forms are written (Elanor's chip and mention specs).
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

const html = (markdown: string) => toHtml(parse(markdown, {breaks: false, taskOffset: 0}));
const mention = (name: string) => `<span data-mention="${name}">@${name}</span>`;
const file = (place: string, path: string) =>
  `<span data-place="${place}" data-path="${path}">@${place}:${path}</span>`;

test.each([
  ['@ann.', `<p>${mention('ann')}.</p>\n`],
  ['@john.doe, hi', `<p>${mention('john.doe')}, hi</p>\n`],
  ['@john.doe.', `<p>${mention('john.doe')}.</p>\n`],
  ['@devbox: hi', `<p>${mention('devbox')}: hi</p>\n`],
  ['ask @pi:', `<p>ask ${mention('pi')}:</p>\n`],
  [
    '**@ann** and *@devbox:x.md*',
    `<p><strong>${mention('ann')}</strong> and <em>${file('devbox', 'x.md')}</em></p>\n`,
  ],
  ['# Hi @ann', `<h1>Hi ${mention('ann')}</h1>\n`],
  [
    '- [ ] @devbox:t.md',
    `<ul>\n<li><input disabled="" type="checkbox"> ${file('devbox', 't.md')}</li>\n</ul>\n`,
  ],
  ['(see @devbox:a/b)', `<p>(see ${file('devbox', 'a/b')})</p>\n`],
  ['@devbox:a.md: done!', `<p>${file('devbox', 'a.md')}: done!</p>\n`],
  ['@devbox:dir/[id].tsx', `<p>${file('devbox', 'dir/[id].tsx')}</p>\n`],
])('found: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

test.each([
  ['请看@devbox:报告.pdf。谢谢', `<p>请看${file('devbox', '报告.pdf')}。谢谢</p>\n`],
  ['谢谢@张三，你好', `<p>谢谢${mention('张三')}，你好</p>\n`],
  ['@pi看看', `<p>${mention('pi')}看看</p>\n`],
])('in CJK text, CJK punctuation and letters end them: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

test.each([
  ['name@example.com', '<p><a href="mailto:name@example.com">name@example.com</a></p>\n'],
  ['a@ann', '<p>a@ann</p>\n'],
  ['@@ann', '<p>@@ann</p>\n'],
  ['@ann@example.com', '<p>@<a href="mailto:ann@example.com">ann@example.com</a></p>\n'],
  ['@devbox:.', '<p>@devbox:.</p>\n'],
  ['@devbox:, here', '<p>@devbox:, here</p>\n'],
  ['@ alone', '<p>@ alone</p>\n'],
  ['`@ann`', '<p><code>@ann</code></p>\n'],
  ['```\n@ann\n```', '<pre><code>@ann\n</code></pre>\n'],
  ['[@ann](https://example.com)', '<p><a href="https://example.com">@ann</a></p>\n'],
  [
    'https://example.com/@ann',
    '<p><a href="https://example.com/@ann">https://example.com/@ann</a></p>\n',
  ],
  ['<@ann>', `<p>&lt;${mention('ann')}&gt;</p>\n`],
])('not found, or not as it seems: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});
