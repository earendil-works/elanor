// @vitest-environment jsdom
// A text that streams in: each block renders again only when it changes, and keeps its elements
// from open to settled; its components read whether it grows.
import {expect, test} from 'vitest';

import {
  githubTags,
  MarkdownBlocks,
  parse,
  repairOpenEnd,
  type MarkdownBlocksUpdate,
  type UrlTransform,
} from '../../src/core/index.ts';
import {
  Markdown,
  MarkdownBlock,
  MarkdownRoot,
  useMarkdownBlocks,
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
  parse(source).filter((node) => node.type === 'paragraph').length;

test('each block renders again only when it changes, and keeps its elements as it settles', async () => {
  const steps = Array.from({length: Math.ceil(text.length / 3)}, (_, step) =>
    text.slice(0, (step + 1) * 3),
  );
  // What renders if each block renders only when it or whether it grows changes: its paragraphs.
  const blocks = new MarkdownBlocks();
  let shownBefore = new Map<number, string>();
  let expected = 0;
  const count = (update: MarkdownBlocksUpdate, writing: boolean) => {
    const growing = writing ? update.open.at(-1) : undefined;
    // A block whose start went away and came back mounts again.
    const shownNow = new Map<number, string>();
    for (const block of [...update.settled, ...update.open]) {
      const props = `${block === growing}\u0000${block.source}`;
      if (shownBefore.get(block.start) !== props) {
        expected += paragraphs(block === growing ? repairOpenEnd(block.source).text : block.source);
      }
      shownNow.set(block.start, props);
    }
    shownBefore = shownNow;
  };
  for (const step of steps) count(blocks.update(step), true);
  count(blocks.update(text), false);

  paragraphRenders = 0;
  const mounted = await mount(<Markdown text="" writing components={counted} />);
  let first: HTMLParagraphElement | null = null;
  for (const step of steps) {
    await mounted.render(<Markdown text={step} writing components={counted} />);
    first ??= mounted.container.querySelector('p');
  }
  await mounted.render(<Markdown text={text} components={counted} />);

  expect(paragraphRenders).toBe(expected);
  // The first block's element stays from when it was open, through settling, to the finished text.
  expect(first).not.toBeNull();
  expect(mounted.container.querySelector('p')).toBe(first);
  await mounted.unmount();
});

test('a paragraph keeps its element when the block after it starts', async () => {
  const mounted = await mount(<Markdown text="One two three" writing components={counted} />);
  const first = mounted.container.querySelector('p');
  await mounted.render(<Markdown text={'One two three\n\nFour'} writing components={counted} />);
  expect(mounted.container.querySelector('p')).toBe(first);
  // Followed by another block, it's complete: its last two words go together.
  expect(first?.innerHTML).toMatch(/^One <span[^>]*>two three<\/span>$/);
  await mounted.unmount();
});

test.each([
  ['a list', 'a\n\n- one', 'a\n\n- one\n- two', 'ul'],
  ['a fence', '```js\nlet a', '```js\nlet a\n```\n\nDone.', 'pre'],
])('%s that goes on after the text was complete stays one', async (_, ended, more, tag) => {
  const mounted = await mount(<Markdown text={ended} components={counted} />);
  await mounted.render(<Markdown text={more} writing components={counted} />);
  await mounted.render(<Markdown text={more} components={counted} />);
  expect(mounted.container.querySelectorAll(tag)).toHaveLength(1);
  const fresh = await mount(<Markdown text={more} components={counted} />);
  expect(mounted.container.innerHTML).toBe(fresh.container.innerHTML);
  await fresh.unmount();
  await mounted.unmount();
});

const mentions = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-mention]')]
    .map(({dataset}) => `${dataset.mention}${dataset.blockOpen === undefined ? '' : ' open'}`)
    .join(', ');

test.each<[string, (readonly [text: string, writing: boolean, shown: string])[]]>([
  [
    'a paragraph, until the next block starts or writing ends',
    [
      ['Ask @ann now', true, 'ann open'],
      ['Ask @ann now\n\nThen @bob now', true, 'ann, bob open'],
      ['Ask @ann now\n\nThen @bob now', false, 'ann, bob'],
    ],
  ],
  [
    'the blocks a <details> holds, also once it closes, until the next block starts',
    [
      ['<details>\n<summary>Log</summary>\n\n- @ann now\n\n@bob now', true, 'ann open, bob open'],
      [
        '<details>\n<summary>Log</summary>\n\n- @ann now\n\n@bob now\n\n</details>',
        true,
        'ann open, bob open',
      ],
      [
        '<details>\n<summary>Log</summary>\n\n- @ann now\n\n@bob now\n\n</details>\n\nDone',
        true,
        'ann, bob',
      ],
    ],
  ],
])('a component reads whether its block grows: in %s', async (_, steps) => {
  const shown = (text: string, writing: boolean) => (
    <Markdown text={text} writing={writing} allowedTags={githubTags} components={plainComponents} />
  );
  const mounted = await mount(shown('', true));
  for (const [text, writing, expected] of steps) {
    await mounted.render(shown(text, writing));
    expect(mentions(mounted.container)).toBe(expected);
  }
  await mounted.unmount();
});

const linkTo =
  (route: string): UrlTransform =>
  (url, _kind, defaultUrl) =>
    url.startsWith('pi://') ? `/${route}/${url.slice('pi://'.length)}` : defaultUrl;
const sessions = linkTo('sessions');

test('a settled block renders once for one `urlTransform`, and again with what another gives', async () => {
  const before = '[first](pi://42)\n\nTwo.\n\nThree';
  const mounted = await mount(
    <Markdown text={before} writing urlTransform={sessions} components={counted} />,
  );
  paragraphRenders = 0;
  await mounted.render(
    <Markdown text={`${before} and four.`} writing urlTransform={sessions} components={counted} />,
  );
  const links = () =>
    [...mounted.container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  expect(links()).toEqual(['/sessions/42']);
  expect(paragraphRenders).toBe(1);
  await mounted.render(
    <Markdown text={`${before} and four.`} urlTransform={linkTo('archive')} components={counted} />,
  );
  expect(links()).toEqual(['/archive/42']);
  await mounted.unmount();
});

test('a block renders again when a definition its reference link finds arrives, and no other block does', async () => {
  const text = 'See [docs][d].\n\nNo link.\n\nNone here either.\n\n[d]: https://example.com';
  const shown = (written: string, writing: boolean) => (
    <Markdown text={written} writing={writing} components={counted} />
  );
  paragraphRenders = 0;
  const mounted = await mount(shown(text, true));
  const links = () =>
    [...mounted.container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  // The definition's line hasn't ended: its address may be half typed.
  expect({links: links(), renders: paragraphRenders}).toEqual({links: [], renders: 3});
  await mounted.render(shown(`${text}\n`, true));
  expect({links: links(), renders: paragraphRenders}).toEqual({
    links: ['https://example.com'],
    renders: 4,
  });
  await mounted.render(shown(`${text}\n`, false));
  expect(paragraphRenders).toBe(4);
  await mounted.unmount();
});

let partRenders = 0;

/** Paragraphs, list items and table rows, each render counted. */
const countedParts: MarkdownComponents = {
  ...plainComponents,
  paragraph: ({children}) => {
    partRenders++;
    return <p>{children}</p>;
  },
  listItem: ({children}) => {
    partRenders++;
    return <li>{children}</li>;
  },
  tableRow: ({children}) => {
    partRenders++;
    return <tr>{children}</tr>;
  },
};

/** How many paragraphs, list items and table rows render while `text` streams in, 20 characters at a time. */
async function partRendersWhileStreamed(text: string): Promise<number> {
  const shown = (end: number) => (
    <Markdown
      text={text.slice(0, end)}
      writing={end < text.length}
      allowedTags={githubTags}
      components={countedParts}
    />
  );
  partRenders = 0;
  const mounted = await mount(shown(0));
  for (let end = 20; end < text.length + 20; end += 20) await mounted.render(shown(end));
  await mounted.unmount();
  return partRenders;
}

const lines = (line: (index: number) => string) => (count: number) =>
  Array.from({length: count}, (_, index) => line(index)).join('');

test.each<[string, (count: number) => string]>([
  [
    'paragraphs in an open <details>',
    (count) =>
      `<details>\n<summary>Log</summary>\n\n${lines((i) => `Step ${i} ran with *emphasis* and \`code\`.\n\n`)(count)}`,
  ],
  [
    "a table's rows in an open <details>",
    (count) =>
      `<details>\n\n| name | notes |\n| --- | --- |\n${lines((i) => `| test ${i} | passed in 12 ms<br>no retries |\n`)(count)}`,
  ],
  ["a long list's items", lines((i) => `- item ${i} with *emphasis* and \`code\`\n`)],
])('%s render a number of times growing with their count', async (_, make) => {
  const few = await partRendersWhileStreamed(make(25));
  const many = await partRendersWhileStreamed(make(100));
  // Four times as many render about four times as often; in their square, sixteen times.
  expect(many / few).toBeLessThan(8);
});

function Blocks({text}: {readonly text: string}) {
  const {settled, open} = useMarkdownBlocks(text);
  return [...settled, ...open].map((block) => <MarkdownBlock key={block.start} block={block} />);
}

test('the parts draw the raw HTML their `MarkdownRoot` takes, in a block built by hand too', async () => {
  const text = '<details>\n<summary>Log</summary>\n\nIt *ran*.\n\n</details>';
  const mounted = await mount(
    <MarkdownRoot allowedTags={githubTags} components={plainComponents}>
      <Blocks text={text} />
      <MarkdownBlock block={{source: text, start: 0, taskOffset: 0}} />
    </MarkdownRoot>,
  );
  const shown = '<details><summary>Log</summary><p>It <em>ran</em>.</p></details>';
  expect(mounted.container.innerHTML).toBe(`<main>${shown}${shown}</main>`);
  await mounted.unmount();
});
