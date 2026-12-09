// The CommonMark and GFM specs' examples (examples.json, from scripts/import-spec-examples.mjs), as
// a ratchet: every example must pass, except the ones in excluded.json. An example leaves the
// passing ones only through a deliberate exclusion: an entry in excluded.json with the reason
// Elanor differs on purpose, starting with what decides it (`safety:`, `Elanor:`, `GFM:` or
// `marked:`). Record the count in each commit that changes it.
//
// Elanor makes links only to web and mail addresses, so an example compares as Elanor shows it
// (elanor-html.ts): a local link keeps its address, as the spec's link without its title, and any
// other link shows its label. An example excluded for safety renders inert; another excluded example
// must still differ, so a stale exclusion fails.
import {readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

import {parse} from '../../src/core/index.ts';
import {notInert} from '../support/attacks.ts';
import {toHtml, toHtmlMarkup} from '../support/to-html.ts';
import {asElanorShows, asSpecWrites} from './elanor-html.ts';

interface Example {
  readonly id: string;
  readonly section: string;
  readonly markdown: string;
  readonly html: string;
}

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

const examples: readonly Example[] = JSON.parse(read('examples.json')).examples;
const excluded = new Map<string, string>(Object.entries(JSON.parse(read('excluded.json'))));

const html = (example: Example) => toHtml(parse(example.markdown));

/** Elanor's HTML and the spec's, each as the other writes what Elanor shows differently. */
const compared = (example: Example) => ({
  actual: asSpecWrites(html(example)),
  expected: asElanorShows(example.html),
});

test.each(examples.filter((example) => !excluded.has(example.id)))('$id ($section)', (example) => {
  const {actual, expected} = compared(example);
  expect(actual).toBe(expected);
});

test.each(examples.filter((example) => excluded.get(example.id)?.startsWith('safety:')))(
  '$id ($section) renders inert',
  (example) => {
    expect(notInert(html(example), toHtmlMarkup)).toBeNull();
  },
);

/** Whether `example` is excluded for a reason other than safety: it doesn't run. */
const differsOnPurpose = (example: Example) => {
  const reason = excluded.get(example.id);
  return reason !== undefined && !reason.startsWith('safety:');
};

// An exclusion whose example passes is stale: the example joins the passing ones instead.
test.each(examples.filter(differsOnPurpose))('$id ($section) still differs', (example) => {
  const {actual, expected} = compared(example);
  expect(actual).not.toBe(expected);
});

test('excluded.json names only examples the specs have', () => {
  const ids = new Set(examples.map((example) => example.id));
  expect([...excluded.keys()].filter((id) => !ids.has(id))).toEqual([]);
});

test('each exclusion gives its reason', () => {
  const unexplained = [...excluded].filter(
    ([, reason]) => !/^(?:safety|Elanor|GFM|marked): \S/.test(reason),
  );
  expect(unexplained).toEqual([]);
});
