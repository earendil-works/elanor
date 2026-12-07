// Strikethrough needs two tildes on each side; cases in part from pi's terminal Markdown tests.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

const html = (markdown: string) => toHtml(parse(markdown, {breaks: false, taskOffset: 0}));

test.each([
  ['Use ~~strikethrough~~ here', '<p>Use <del>strikethrough</del> here</p>\n'],
  ['~~**bold** inside~~', '<p><del><strong>bold</strong> inside</del></p>\n'],
  ['a~~b~~c', '<p>a<del>b</del>c</p>\n'],
])('struck: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

test.each([
  ['Use ~strikethrough~ literally', '<p>Use ~strikethrough~ literally</p>\n'],
  ['It was 20~25 degrees', '<p>It was 20~25 degrees</p>\n'],
  ['From ~5 to ~10 minutes', '<p>From ~5 to ~10 minutes</p>\n'],
  ['~~ spaced ~~', '<p>~~ spaced ~~</p>\n'],
  ['a ~~~three~~~ b', '<p>a ~~~three~~~ b</p>\n'],
])('not struck: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});
