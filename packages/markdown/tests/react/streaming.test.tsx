// @vitest-environment happy-dom
// A text that streams in: settled blocks render once, only the open rest renders again.
import {expect, test} from 'vitest';

import {MarkdownBlocks, parse, repairOpenEnd} from '../../src/core/index.ts';
import {
  Markdown,
  type MarkdownComponents,
  type MarkdownContentProps,
} from '../../src/react/index.ts';
import {mount} from './client.tsx';
import {plainComponents} from './support.tsx';

let paragraphRenders = 0;

function CountedParagraph({children}: MarkdownContentProps) {
  paragraphRenders++;
  return <p>{children}</p>;
}

const counted: MarkdownComponents = {...plainComponents, paragraph: CountedParagraph};

/** Paragraphs and headings only, so each paragraph is a top-level block. */
const text = [
  '# Release notes',
  'The release brings *two* changes,\nand it fixes a crash.',
  'Parsing is faster: a long answer takes **half** the time it did.',
  '## Fixes',
  'A table without rows no longer crashes, and a link at the end of an answer holds until its address is complete.',
  'Thanks to everyone who reported them.',
].join('\n\n');

const paragraphs = (source: string) =>
  parse(source, {breaks: false, taskOffset: 0}).filter((node) => node.type === 'paragraph').length;

test('settled blocks render once while the text streams in', async () => {
  const steps = Array.from({length: Math.ceil(text.length / 3)}, (_, step) =>
    text.slice(0, (step + 1) * 3),
  );
  // What renders if only the open rest renders again: its paragraphs at each step, and each
  // settled block's once.
  const blocks = new MarkdownBlocks();
  let expected = 0;
  for (const step of steps)
    expected += paragraphs(repairOpenEnd(blocks.update(step, true).open.source).text);
  expected += paragraphs(text);

  paragraphRenders = 0;
  const mounted = await mount(<Markdown text="" writing components={counted} />);
  for (const step of steps) {
    await mounted.render(<Markdown text={step} writing components={counted} />);
  }
  const first = mounted.container.querySelector('p');
  await mounted.render(<Markdown text={text} components={counted} />);

  expect(paragraphRenders).toBe(expected);
  // A settled block's elements stay once the text is finished.
  expect(first).not.toBeNull();
  expect(mounted.container.querySelector('p')).toBe(first);
  await mounted.unmount();
});
