// Chinese, Japanese and Korean text, with cases from pi's terminal Markdown tests.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

const html = (markdown: string) => toHtml(parse(markdown, {breaks: false, taskOffset: 0}));

test.each([
  ['**这是测试。**后面', '<p><strong>这是测试。</strong>后面</p>\n'],
  ['**一句话说清：**一台机器', '<p><strong>一句话说清：</strong>一台机器</p>\n'],
  ['**要点到此为止。**20 小时', '<p><strong>要点到此为止。</strong>20 小时</p>\n'],
  ['字**「引用」**字', '<p>字<strong>「引用」</strong>字</p>\n'],
  ['*斜体。*后面', '<p><em>斜体。</em>后面</p>\n'],
  ['~~删除。~~后面', '<p><del>删除。</del>后面</p>\n'],
])('emphasis next to CJK punctuation: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

test('CommonMark flanking rules stay for other text', () => {
  expect(html('**end.**Then next')).toBe('<p>**end.**Then next</p>\n');
});
