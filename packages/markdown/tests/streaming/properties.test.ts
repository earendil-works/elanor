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
  noPrefixShowsHalfFormulaOrDiagram,
  noPrefixShowsSyntax,
  settledBlocksNeverChange,
  streamingEndsAsWhole,
  type Streaming,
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
      update(text, writing): MarkdownBlocksUpdate {
        const sources = cut(text);
        const open = writing ? (sources.pop() ?? '') : '';
        settled = sources.map((source, index) => {
          const previous = settled[index];
          return previous?.source === source ? previous : {source, taskOffset: 0};
        });
        return {settled, open: {source: open, taskOffset: 0}};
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
};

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
        update(text, writing) {
          const {settled, open} = settlingAll(atBlankLines)().update(text, writing);
          return {settled: settled.map((block) => ({...block})), open};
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
    const listsAcrossBlankLines: Streaming = {
      ...standIn,
      parse: (text) => paragraphs(text.replaceAll(/\n\n(?=\d+\. )/g, '\n')),
    };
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
    const linksAnything: Streaming = {
      ...standIn,
      parse: () => [
        {
          type: 'paragraph',
          children: [{type: 'link', target: {kind: 'web', href}, title: null, children: []}],
        },
      ],
    };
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
    const fences: Streaming = {
      ...standIn,
      parse: (text) =>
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
    };
    expect(() => noPrefixShowsHalfFormulaOrDiagram(fences, '```mermaid\ngraph TD\n```\n')).toThrow(
      'Shows an open ```mermaid block after "```mermaid" (10)',
    );
  });

  test('passes for prices', () => {
    expect(() => noPrefixShowsHalfFormulaOrDiagram(standIn, 'It costs $5 and $6.')).not.toThrow();
  });
});
