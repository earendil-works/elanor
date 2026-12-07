// Each `fixtures/<name>.md` parsed and written as HTML (`support/to-html.ts`) against
// `fixtures/<name>.html`, written by hand from the specs. A name ending in `.breaks` is parsed with
// `breaks`. Fixtures in `fixtures/pending.json` wait for the part of `parse` named there: they're
// expected to fail until it lands, and a pending fixture that passes fails the run, so it's taken
// off the list.
import {readdirSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

const directory = new URL('fixtures/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, directory), 'utf8');

const names = readdirSync(directory)
  .filter((file) => file.endsWith('.md'))
  .map((file) => file.slice(0, -'.md'.length));
const pending = new Map<string, string>(Object.entries(JSON.parse(read('pending.json'))));

const html = (name: string) =>
  toHtml(parse(read(`${name}.md`), {breaks: name.endsWith('.breaks'), taskOffset: 0}));
const cases = names.map((name) => ({name, reason: pending.get(name)}));

test.each(cases.filter(({reason}) => reason === undefined))('$name', ({name}) => {
  expect(html(name)).toBe(read(`${name}.html`));
});

test.fails.each(cases.filter(({reason}) => reason !== undefined))(
  '$name (pending: $reason)',
  ({name}) => {
    expect(html(name)).toBe(read(`${name}.html`));
  },
);

test('pending.json names only fixtures', () => {
  expect([...pending.keys()].filter((name) => !names.includes(name))).toEqual([]);
});
