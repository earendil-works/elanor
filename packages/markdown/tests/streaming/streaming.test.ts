// The streaming properties (properties.ts) over each answer in tests/corpus, streamed one character
// at a time; one whose name ends in `.github.md` with `githubTags`. Those about what a text ends as
// over the specs' examples too.
import {readdirSync, readFileSync} from 'node:fs';

import {describe, expect, test} from 'vitest';

import {githubTags} from '../../src/core/index.ts';
import {
  core,
  coreWith,
  flickeringWritingEndsAsWhole,
  noPrefixShowsHalfFormulaOrDiagram,
  noPrefixShowsSyntax,
  noPrefixShowsWhatTheEndHasNot,
  repairIsIdempotent,
  repairKeepsTheAuthorsCharacters,
  settledBlocksNeverChange,
  streamingEndsAsWhole,
  wholeTextShowsAsWritten,
} from './properties.ts';

const directory = new URL('../corpus/', import.meta.url);
const corpus = readdirSync(directory).filter((file) => file.endsWith('.md'));
const examples: readonly {readonly id: string; readonly markdown: string}[] = JSON.parse(
  readFileSync(new URL('../commonmark/examples.json', import.meta.url), 'utf8'),
).examples;

describe.each(corpus)('%s', (file) => {
  const text = readFileSync(new URL(file, directory), 'utf8');
  const streaming = file.endsWith('.github.md') ? coreWith(githubTags) : core;

  test('settled blocks never change', () => {
    expect(() => settledBlocksNeverChange(streaming, text)).not.toThrow();
  });

  test('streaming ends as the whole text parsed once', () => {
    expect(() => streamingEndsAsWhole(streaming, text)).not.toThrow();
  });

  test('no prefix shows syntax or an unsafe link', () => {
    expect(() => noPrefixShowsSyntax(streaming, text)).not.toThrow();
  });

  test('no prefix shows half a formula or diagram', () => {
    expect(() => noPrefixShowsHalfFormulaOrDiagram(streaming, text)).not.toThrow();
  });

  test('no prefix shows what the whole text has not', () => {
    expect(() => noPrefixShowsWhatTheEndHasNot(streaming, text)).not.toThrow();
  });

  test("repairs keep the author's characters", () => {
    expect(() => repairKeepsTheAuthorsCharacters(streaming, text)).not.toThrow();
  });

  test('repairing a repaired text changes nothing', () => {
    expect(() => repairIsIdempotent(streaming, text)).not.toThrow();
  });

  test('a text whose writing turns off and on shows the text so far each time it is off', () => {
    expect(() => flickeringWritingEndsAsWhole(streaming, text)).not.toThrow();
  });

  test('the whole text shows as written', () => {
    expect(() => wholeTextShowsAsWritten(streaming, text)).not.toThrow();
  });
});

test('a text with \\r\\n line breaks streams as one with \\n', () => {
  const text = readFileSync(new URL('setup-steps.md', directory), 'utf8').replaceAll('\n', '\r\n');
  expect(() => settledBlocksNeverChange(core, text)).not.toThrow();
  expect(() => streamingEndsAsWhole(core, text)).not.toThrow();
});

// A table at its limit of cells (src/core/limits.ts) has its last rows show as text, which the
// properties about what shows would take for syntax: only those about what it ends as apply. Its
// 20,000 cells take about 2 s, and a loaded machine more than the 5 s default.
test('a table past its limit of rows streams as the whole text', {timeout: 30_000}, () => {
  const text = `|${'h|'.repeat(64)}\n|${'-|'.repeat(64)}\n${'| b |\n'.repeat(320)}\nDone.\n`;
  expect(() => settledBlocksNeverChange(core, text)).not.toThrow();
  expect(() => streamingEndsAsWhole(core, text)).not.toThrow();
  expect(() => flickeringWritingEndsAsWhole(core, text)).not.toThrow();
});

// Among them, reference links whose definition is in another block, before or after them.
test("the specs' examples stream as the whole text", () => {
  const broken = examples.flatMap(({id, markdown}) =>
    [settledBlocksNeverChange, streamingEndsAsWhole, flickeringWritingEndsAsWhole].flatMap(
      (property) => {
        try {
          property(core, markdown);
          return [];
        } catch {
          return [`${id}: ${property.name}`];
        }
      },
    ),
  );
  expect(broken).toEqual([]);
});
