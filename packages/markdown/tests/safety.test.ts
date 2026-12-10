// Text from anyone renders inert: no script runs, nothing but web and mail addresses becomes a link,
// nothing but web addresses a picture, and raw HTML is text. Each case's HTML is written by hand
// (support/attacks.ts); `notInert` checks every case on its own terms too.
import {readdirSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {attacks, notInert} from './support/attacks.ts';
import {toHtml, toHtmlMarkup as markup} from './support/to-html.ts';

const html = (markdown: string) => toHtml(parse(markdown));

test.each(attacks)('%s', (markdown, expected) => {
  const output = html(markdown);
  expect(notInert(output, markup)).toBeNull();
  expect(output).toBe(expected);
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
