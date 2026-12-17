// Without `allowedTags`, raw HTML reaches no element: whatever the text, at every prefix while it's
// written and once complete, no node is an element, so raw HTML shows as written but for the
// default formatting tags, and no block holds the blocks after it. Over the specs' examples, the
// attacks, the corpus and random texts of tags.
import {readdirSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

import {MarkdownBlocks, parse, parseBlock, type BlockNode} from '../../src/core/index.ts';
import {attacks} from '../support/attacks.ts';
import {seeded, texts as randomTexts} from '../support/random.ts';

const read = (url: URL) => readFileSync(url, 'utf8');
const corpus = new URL('../corpus/', import.meta.url);
const examples: readonly {readonly markdown: string}[] = JSON.parse(
  read(new URL('../commonmark/examples.json', import.meta.url)),
).examples;

/** Pieces of a text: tags drawn by default and others, with and without attributes, and blocks. */
const pieces = [
  ...'kbd b code sub div details span table li'
    .split(' ')
    .flatMap((tag) => [`<${tag}>`, `</${tag}>`, `<${tag}/>`]),
  '<kbd class="x">',
  '<br>',
  '<td>',
  'x',
  '*',
  '`',
  '\n',
  '\n\n',
  '- ',
  '> ',
  '# ',
  '|',
];

/** Whether a node of `nodes`, at any depth, is an element or the inline content of one. */
const hasElement = (nodes: readonly BlockNode[]) =>
  /"type":"(?:element|phrasing)"/.test(JSON.stringify(nodes));

const texts = [
  ...examples.map((example) => example.markdown),
  ...attacks.map(([markdown]) => markdown),
  ...readdirSync(corpus).map((file) => read(new URL(file, corpus))),
  ...randomTexts(seeded(7), pieces, 2_000, 10),
];

test(
  `${texts.length} texts make no element, at every prefix while written and once complete`,
  {timeout: 30_000},
  () => {
    for (const text of texts) {
      const blocks = new MarkdownBlocks();
      for (let end = 1; end <= text.length; end++) {
        const {settled, open} = blocks.update(text.slice(0, end));
        const growing = open.at(-1);
        const shown = [...settled, ...open].flatMap(
          (block) => parseBlock(block, {open: block === growing}).nodes,
        );
        expect({text: text.slice(0, end), element: hasElement(shown)}).toEqual({
          text: text.slice(0, end),
          element: false,
        });
      }
      for (const breaks of [false, true]) {
        expect({text, element: hasElement(parse(text, {breaks}))}).toEqual({text, element: false});
      }
    }
  },
);
