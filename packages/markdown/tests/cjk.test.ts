// Chinese, Japanese and Korean text, with cases from pi's terminal Markdown tests.
import {describe, expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

const html = (markdown: string) => toHtml(parse(markdown));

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

test.each([
  ['**bold**', '<p><strong>bold</strong></p>\n'],
  ['*emphasis*', '<p><em>emphasis</em></p>\n'],
  ['__bold__', '<p><strong>bold</strong></p>\n'],
  ['_emphasis_', '<p><em>emphasis</em></p>\n'],
  ['**bold** and *emphasis*', '<p><strong>bold</strong> and <em>emphasis</em></p>\n'],
])('emphasis away from CJK uses the ordinary rule: %s', (markdown, expected) => {
  expect(html(markdown)).toBe(expected);
});

test('CommonMark flanking rules stay for other text', () => {
  expect(html('**end.**Then next')).toBe('<p>**end.**Then next</p>\n');
});

const link = (address: string, href = address) => `<a href="${encodeURI(href)}">${address}</a>`;

describe('a web address in text ends at CJK punctuation', () => {
  const punctuation = [...'。，；：！？、“”‘’（）【】《》「」『』…—·・〈〉［］｛｝．｡｢｣､･'];
  const addresses = [
    'https://example.com',
    'https://example.com/中文?q=搜索#片段',
    'www.example.com',
  ];
  test('at each CJK punctuation mark, after each kind of address', () => {
    // The pairs whose address takes the mark in: none.
    const wrong = punctuation.flatMap((mark) =>
      addresses.flatMap((address) => {
        const href = address.startsWith('www.') ? `http://${address}` : address;
        const expected = `<p>${link(address, href)}${mark}后面的中文</p>\n`;
        return html(`${address}${mark}后面的中文`) === expected ? [] : [`${address}${mark}`];
      }),
    );
    expect(wrong).toEqual([]);
  });

  test.each([
    'https://example.com紧接着中文',
    'https://example.com/中文?q=搜索#片段',
    'https://example.com/テストー한글',
  ])('CJK letters stay in it: %s', (address) => {
    expect(html(address)).toBe(`<p>${link(address)}</p>\n`);
  });

  test('English punctuation before CJK punctuation is left out too', () => {
    expect(html('https://example.com.，后面的中文')).toBe(
      `<p>${link('https://example.com')}.，后面的中文</p>\n`,
    );
  });
});

test.each([
  '[文档](https://example.com/中文，路径·テスト・한글…—。)',
  '<https://example.com/中文，路径·テスト・한글…—。>',
])('links written as such keep CJK punctuation: %s', (markdown) => {
  const href = encodeURI('https://example.com/中文，路径·テスト・한글…—。');
  expect(html(markdown)).toContain(`<a href="${href}">`);
});
