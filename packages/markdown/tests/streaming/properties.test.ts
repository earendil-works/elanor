// The streaming properties against stand-ins, to show each fails where it should and passes where
// nothing is wrong. "1. a\n\n2. b" is one list: a splitter that settles `1. a` at its blank line
// breaks one property or another.
import {describe, expect, test} from 'vitest';

import type {
  BlockNode,
  MarkdownBlock,
  MarkdownBlocksUpdate,
  SafeHref,
} from '../../src/core/index.ts';
import {
  core,
  noPrefixShowsHalfFormulaOrDiagram,
  noPrefixShowsSyntax,
  noPrefixShowsWhatTheEndHasNot,
  repairIsIdempotent,
  repairKeepsTheAuthorsCharacters,
  settledBlocksNeverChange,
  streamingEndsAsWhole,
  type Streaming,
  wholeTextShowsAsWritten,
} from './properties.ts';

const orderedItem = /^\d+\. /;

/** Cuts a text at blank lines. */
const atBlankLines = (text: string) => text.split(/(?<=\n\n)/);

/** As `atBlankLines`, but joins numbered items into one block, as a lexer does. */
function joiningLists(text: string): string[] {
  const blocks: string[] = [];
  for (const chunk of atBlankLines(text)) {
    const last = blocks.length - 1;
    if (last >= 0 && orderedItem.test(chunk) && orderedItem.test(blocks[last] ?? '')) {
      blocks[last] += chunk;
    } else blocks.push(chunk);
  }
  return blocks;
}

/**
 * A splitter that settles every block `cut` gives but the last, without waiting for two blocks to
 * follow. It keeps a settled block's object while its source stays. The stand-ins have no tasks.
 */
function settlingAll(cut: (text: string) => string[]): Streaming['createBlocks'] {
  return () => {
    let settled: readonly MarkdownBlock[] = [];
    return {
      update(text): MarkdownBlocksUpdate {
        const sources = cut(text);
        const open = sources.pop() ?? '';
        let start = 0;
        settled = sources.map((source, index) => {
          const previous = settled[index];
          const block = previous?.source === source ? previous : {source, start, taskOffset: 0};
          start += source.length;
          return block;
        });
        return {settled, open: [{source: open, start, taskOffset: 0}], growing: undefined};
      },
    };
  };
}

/** Each paragraph's text as written, with no Markdown read. */
const paragraphs = (text: string): readonly BlockNode[] =>
  text
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim() !== '')
    .map((paragraph) => ({type: 'paragraph', children: [{type: 'text', value: paragraph.trim()}]}));

const standIn: Streaming = {
  createBlocks: settlingAll(atBlankLines),
  parse: paragraphs,
  repairOpenEnd: (source) => ({text: source, held: ''}),
  parseBlock: (block) => paragraphs(block.source),
};

/** The stand-in with another parser, which shows each block with it too. */
const parsing = (parse: Streaming['parse']): Streaming => ({
  ...standIn,
  parse,
  parseBlock: (block) => parse(block.source),
});

describe('settled blocks never change', () => {
  test('fails when a block settles before the list it belongs to is complete', () => {
    const eager: Streaming = {...standIn, createBlocks: settlingAll(joiningLists)};
    expect(() => settledBlocksNeverChange(eager, '1. a\n\n2. b\n')).toThrow(
      'Settled block 0 changed after "1. a\\n\\n2. " (9): "1. a\\n\\n" is open again',
    );
  });

  test('fails when a settled block becomes a new object, even with the same source', () => {
    const fresh: Streaming = {
      ...standIn,
      createBlocks: () => ({
        update(text) {
          const update = settlingAll(atBlankLines)().update(text);
          return {...update, settled: update.settled.map((block) => ({...block}))};
        },
      }),
    };
    expect(() => settledBlocksNeverChange(fresh, 'One.\n\nTwo.\n')).toThrow(
      'Settled block 0 changed after "One.\\n\\nTw" (8): "One.\\n\\n" is a new object',
    );
  });

  test('passes for blocks cut at blank lines', () => {
    expect(() => settledBlocksNeverChange(standIn, '1. a\n\n2. b\n')).not.toThrow();
  });
});

describe('streaming ends as the whole text parsed once', () => {
  test('fails when a list is cut into blocks at its blank lines', () => {
    const listsAcrossBlankLines = parsing((text) =>
      paragraphs(text.replaceAll(/\n\n(?=\d+\. )/g, '\n')),
    );
    expect(() => streamingEndsAsWhole(listsAcrossBlankLines, '1. a\n\n2. b\n')).toThrow(
      'Streamed:\n<p>1. a</p>\n<p>2. b</p>\n\ndiffers from the whole text parsed once:\n<p>1. a\n2. b</p>\n',
    );
  });

  test('passes for paragraphs', () => {
    expect(() => streamingEndsAsWhole(standIn, 'One.\n\nTwo.\n')).not.toThrow();
  });
});

describe('no prefix shows syntax or an unsafe link', () => {
  test('fails when an open marker shows', () => {
    expect(() => noPrefixShowsSyntax(standIn, 'Some **bold** words.')).toThrow(
      'Shows text "Some **" after "Some **" (7)',
    );
  });

  test('fails when half a link shows', () => {
    expect(() => noPrefixShowsSyntax(standIn, 'See [docs](https://example.com).')).toThrow(
      'Shows text "See [" after "See [" (5)',
    );
  });

  test('fails when a link goes to something other than a web or mail address', () => {
    // SAFETY: deliberately not safe, a parser's mistake the property has to catch.
    const href = 'javascript:alert(1)' as SafeHref;
    const linksAnything = parsing(() => [
      {
        type: 'paragraph',
        children: [{type: 'link', target: {kind: 'web', href}, title: null, children: []}],
      },
    ]);
    expect(() => noPrefixShowsSyntax(linksAnything, 'a')).toThrow(
      'Shows a link to javascript:alert(1) after "a" (1)',
    );
  });

  test('passes for plain text', () => {
    expect(() => noPrefixShowsSyntax(standIn, 'Plain words.\n\nMore words.\n')).not.toThrow();
  });
});

describe('no prefix shows half a formula or diagram', () => {
  test('fails when a formula shows before its closing delimiter', () => {
    expect(() => noPrefixShowsHalfFormulaOrDiagram(standIn, 'Area $\\pi r^2$.')).toThrow(
      'Shows half a formula, text "Area $\\\\" after "Area $\\\\" (7)',
    );
  });

  test('fails when a mermaid block shows before its closing fence', () => {
    const fences = parsing((text) =>
      text.startsWith('```mermaid')
        ? [
            {
              type: 'codeBlock',
              code: '',
              language: 'mermaid',
              open: !text.trimEnd().endsWith('\n```'),
            },
          ]
        : paragraphs(text),
    );
    expect(() => noPrefixShowsHalfFormulaOrDiagram(fences, '```mermaid\ngraph TD\n```\n')).toThrow(
      'Shows an open ```mermaid block after "```mermaid" (10)',
    );
  });

  test('passes for prices', () => {
    expect(() => noPrefixShowsHalfFormulaOrDiagram(standIn, 'It costs $5 and $6.')).not.toThrow();
  });
});

/** Elanor's parser with another repair, which shows the growing block repaired by it. */
const repairing = (repair: Streaming['repairOpenEnd']): Streaming => ({
  ...core,
  repairOpenEnd: repair,
  parseBlock: (block, growing) =>
    core.parse(growing ? repair(block.source).text : block.source, {taskOffset: block.taskOffset}),
});

const unrepaired = repairing((source) => ({text: source, held: ''}));
describe('no prefix shows what the whole text has not', () => {
  test('fails when a line under text shows as a heading before it turns out to start a list', () => {
    expect(() => noPrefixShowsWhatTheEndHasNot(unrepaired, 'Title\n- item\n')).toThrow(
      'Shows "2 Title", which the whole text hasn\'t, after "Title\\n-" (7)',
    );
  });

  test('fails when a mention shows half typed', () => {
    expect(() => noPrefixShowsWhatTheEndHasNot(unrepaired, 'Ask @ann now.')).toThrow(
      'Shows "@a", which the whole text hasn\'t, after "Ask @a" (6)',
    );
  });

  test("fails when a fence's language shows half typed", () => {
    expect(() => noPrefixShowsWhatTheEndHasNot(unrepaired, '```ts\na\n```\n')).toThrow(
      'Shows "\\n", which the whole text hasn\'t, after "```" (3)',
    );
  });

  test('passes for the repairs', () => {
    expect(() =>
      noPrefixShowsWhatTheEndHasNot(core, 'Title\n- item\n\nAsk @ann now.\n'),
    ).not.toThrow();
  });
});

describe("repairs keep the author's characters", () => {
  test('fails when a repair changes what was written', () => {
    const rewriting = repairing((source) => ({text: source.toUpperCase(), held: ''}));
    expect(() => repairKeepsTheAuthorsCharacters(rewriting, 'ab')).toThrow('Shows "A" for "a"');
  });

  test('passes for the repairs', () => {
    expect(() =>
      repairKeepsTheAuthorsCharacters(core, 'Some **bold [link](https://example.com)'),
    ).not.toThrow();
  });
});

describe('repairing a repaired text changes nothing', () => {
  test('fails when a repair adds to what it added', () => {
    const adding = repairing((source) => ({text: `${source}*`, held: ''}));
    expect(() => repairIsIdempotent(adding, 'a')).toThrow('Repairs "a*" again into');
  });
});

describe('the whole text shows as written', () => {
  test('fails when a repair holds the end of a complete text', () => {
    const holding = repairing((source) => ({text: source.slice(0, -1), held: source.slice(-1)}));
    expect(() => wholeTextShowsAsWritten(holding, 'Done.\n')).toThrow(
      'Repairs the complete text into {"text":"Done.","held":"\\n"}',
    );
    expect(() => wholeTextShowsAsWritten(holding, 'One.\n\nTwo.')).toThrow(
      'Written to its end, shows',
    );
  });
});
