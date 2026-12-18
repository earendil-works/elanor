// Text from anyone renders inert: no script runs, nothing but web and mail addresses becomes a link,
// nothing but web addresses a picture, and raw HTML is text but the tags an allowlist draws, which
// keep only what it lists and the rules allow. Each case's HTML is written by hand
// (support/attacks.ts); `notInert` checks every case on its own terms too, also with `githubTags`.
import {readdirSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

import {githubTags, parse, type AllowedTags} from '../src/core/index.ts';
import {attacks, notInert, withGithubMarkup} from './support/attacks.ts';
import {toHtml, toHtmlMarkup as markup} from './support/to-html.ts';

const html = (markdown: string, allowedTags?: AllowedTags) =>
  toHtml(parse(markdown, {allowedTags}));

test.each(attacks)('%s', (markdown, expected) => {
  const output = html(markdown);
  expect(notInert(output, markup)).toBeNull();
  expect(output).toBe(expected);
});

test.each(attacks)('%s, with githubTags', (markdown) => {
  expect(notInert(html(markdown, githubTags), withGithubMarkup(markup))).toBeNull();
});

/**
 * Tags an app lists that the text may not use as it lists them; and tags no allowlist draws, which
 * the type has no place for, as an app's JavaScript may list them.
 */
const unwise: AllowedTags = {
  ...Object.fromEntries(
    'script iframe body legend dialog rb video'.split(' ').map((tag) => [tag, ['src', 'lang']]),
  ),
  span: [
    'id',
    'name',
    'onclick',
    'style',
    'title',
    'itemid',
    'is',
    'srcset',
    'background',
    'aria-labelledby',
    ['class', 'note', /^badge-/],
  ],
  q: ['cite'],
  'x-note': ['title'],
};

test.each([
  ['<script>alert(1)</script>', '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>\n'],
  [
    'a <iframe src="https://example.com"></iframe>',
    '<p>a &lt;iframe src=&quot;https://example.com&quot;&gt;&lt;/iframe&gt;</p>\n',
  ],
  ['<body lang="de">Hallo</body>', '<p>Hallo</p>\n'],
  ['a <span onclick="alert(1)" title="t">b</span>', '<p>a <span title="t">b</span></p>\n'],
  ['a <span style="color: red" is="x-y">b</span>', '<p>a <span>b</span></p>\n'],
  [
    'a <q cite="https://example.com">b</q> <q cite="javascript:alert(1)">c</q>',
    '<p>a <q cite="https://example.com">b</q> <q>c</q></p>\n',
  ],
  [
    '<span itemid="javascript:alert(1)">a</span> <span itemid="https://example.org/b">b</span>',
    '<p><span>a</span> <span itemid="https://example.org/b">b</span></p>\n',
  ],
  [
    'a <span id="cookie" name="x">b</span>',
    '<p>a <span id="user-content-cookie" name="user-content-x">b</span></p>\n',
  ],
  // Ids are apart where HTML's spaces are, not at a no-break space.
  [
    '<span id="first&nbsp;name">a</span> <span aria-labelledby="first&nbsp;name other">b</span>',
    '<p><span id="user-content-first\u00A0name">a</span> <span aria-labelledby="user-content-first\u00A0name user-content-other">b</span></p>\n',
  ],
  // A value-limited `class` keeps the classes it lists, each on its own.
  [
    '<span class="badge-x fixed inset-0">a</span> <span class="note badge-x">b</span> <span class="other">c</span>',
    '<p><span class="badge-x">a</span> <span class="note badge-x">b</span> <span>c</span></p>\n',
  ],
  // Every address, on any tag.
  [
    '<span srcset="javascript:x 1x, https://e.com/a.png 2x" background="javascript:alert(1)">a</span> <span background="https://e.com/b.png">b</span>',
    '<p><span srcset="https://e.com/a.png 2x">a</span> <span background="https://e.com/b.png">b</span></p>\n',
  ],
  // Only GitHub's tags and tags of the app's own draw: any other HTML element has rules of its own.
  [
    'a <legend>b</legend> <dialog>c</dialog> <rb>d</rb> <video src="https://e.com/v.mp4">e</video> <x-note title="t">f</x-note>',
    '<p>a b c d e <x-note title="t">f</x-note></p>\n',
  ],
])('whatever the allowlist says: %s', (markdown, expected) => {
  expect(html(markdown, unwise)).toBe(expected);
});

test.each([
  '<p><a href="javascript:alert(1)">x</a></p>',
  '<p><img src="x" onerror="alert(1)" /></p>',
  '<script>alert(1)</script>',
  '<p><a href=" https://example.com">x</a></p>',
])('the inertness check catches %s', (output) => {
  expect(notInert(output, markup)).not.toBeNull();
});

test('only the safety module makes a SafeHref', () => {
  const directory = new URL('../src/core/', import.meta.url);
  const makers = readdirSync(directory).filter((file) =>
    /\bas SafeHref\b/.test(readFileSync(new URL(file, directory), 'utf8')),
  );
  expect(makers).toEqual(['safety.ts']);
});
