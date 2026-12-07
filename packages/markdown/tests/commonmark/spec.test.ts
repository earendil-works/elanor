// The CommonMark and GFM specs' examples (examples.json, from scripts/import-spec-examples.mjs), as
// a ratchet: every example in pass.json must pass, and every other example that passes must be added
// to it, so the count only goes up. excluded.json gives each example Elanor differs on on purpose a
// reason; those don't run.
import {readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

import {parse} from '../../src/core/index.ts';
import {toHtml} from '../support/to-html.ts';

interface Example {
  readonly id: string;
  readonly section: string;
  readonly markdown: string;
  readonly html: string;
}

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

const examples: readonly Example[] = JSON.parse(read('examples.json')).examples;
const passList: readonly string[] = JSON.parse(read('pass.json'));
const passing = new Set(passList);
const excluded = new Map<string, string>(Object.entries(JSON.parse(read('excluded.json'))));

const html = (example: Example) => toHtml(parse(example.markdown, {breaks: false, taskOffset: 0}));

function passes(example: Example): boolean {
  try {
    return html(example) === example.html;
  } catch {
    return false;
  }
}

test.each(examples.filter((example) => passing.has(example.id)))('$id ($section)', (example) => {
  expect(html(example)).toBe(example.html);
});

test('every example that passes is in pass.json', () => {
  const newlyPassing = examples
    .filter((example) => !passing.has(example.id) && !excluded.has(example.id))
    .filter(passes)
    .map((example) => example.id);
  expect(newlyPassing, 'add these to pass.json').toEqual([]);
});

test('pass.json and excluded.json name each example at most once, and not both', () => {
  const ids = new Set(examples.map((example) => example.id));
  expect(passList.filter((id) => !ids.has(id) || excluded.has(id))).toEqual([]);
  expect([...excluded.keys()].filter((id) => !ids.has(id))).toEqual([]);
  expect(passing.size).toBe(passList.length);
});
