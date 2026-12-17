// @vitest-environment jsdom
// What a reader does with a text, and what the parts warn about in development.
import type {ImageViewerHandle} from '@earendil-works/elanor-react';
import {act} from 'react';
import {afterEach, expect, test, vi} from 'vitest';

import {githubTags, type AllowedTags, type UrlTransform} from '../../src/core/index.ts';
import {
  Markdown,
  MarkdownBlock,
  MarkdownRoot,
  useMarkdownBlocks,
  type MarkdownProps,
  type MarkdownTasks,
} from '../../src/react/index.ts';
import {mount} from './client.tsx';
import {plainComponents} from './support.tsx';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const checkboxes = (container: HTMLElement) =>
  [...container.querySelectorAll('[role="checkbox"]')].map((box) =>
    box.getAttribute('aria-checked'),
  );

const click = (element: Element | null | undefined) =>
  act(async () => {
    element?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  });

test('a reader ticks a task item; the text stays as written', async () => {
  const text = '- [ ] one\n- [x] two';
  const mounted = await mount(<Markdown text={text} />);
  expect(checkboxes(mounted.container)).toEqual(['false', 'true']);
  await click(mounted.container.querySelector('[role="checkbox"]'));
  expect(checkboxes(mounted.container)).toEqual(['true', 'true']);
  // Settled blocks of a text that grows keep the tick.
  await mounted.render(<Markdown text={`${text}\n\nMore.`} />);
  expect(checkboxes(mounted.container)).toEqual(['true', 'true']);
  await mounted.unmount();
});

test('with `tasks`, a tick goes to its owner', async () => {
  const onChange = vi.fn<MarkdownTasks['onChange']>();
  const tasks: MarkdownTasks = {ticked: new Map(), onChange};
  const mounted = await mount(<Markdown text={'- [ ] one\n- [x] two'} tasks={tasks} />);
  await click(mounted.container.querySelectorAll('[role="checkbox"]')[1]);
  expect(onChange).toHaveBeenCalledWith(1, false);
  // The owner hasn't changed the ticks, so the item shows as written.
  expect(checkboxes(mounted.container)).toEqual(['false', 'true']);
  await mounted.unmount();
});

test('a press on a picture opens the viewer with the text’s pictures', async () => {
  const open = vi.fn<ImageViewerHandle['open']>();
  const viewer: ImageViewerHandle = {open, close: () => {}, isOpen: false};
  const mounted = await mount(
    <Markdown
      text={
        '![a](https://e.com/a.png)\n\nText.\n\n![b](https://e.com/b.png) ![c](https://e.com/c.png)'
      }
      viewer={viewer}
    />,
  );
  const buttons = mounted.container.querySelectorAll('button[data-image-grid-item]');
  await click(buttons[1]);
  expect(open).toHaveBeenCalledWith(
    {
      pictures: ['a', 'b', 'c'].map((name) => ({
        src: `https://e.com/${name}.png`,
        alt: name,
        width: 1,
        height: 1,
      })),
      index: 1,
    },
    buttons[1],
  );
  await mounted.unmount();
});

const keepAddress: UrlTransform = (_url, _kind, defaultUrl) => defaultUrl;

test.each<[string, MarkdownProps, MarkdownProps]>([
  [
    'components',
    {text: 'a', components: {...plainComponents}},
    {text: 'a', components: plainComponents},
  ],
  [
    'urlTransform',
    {text: 'a', urlTransform: (url, kind, defaultUrl) => keepAddress(url, kind, defaultUrl)},
    {text: 'a', urlTransform: keepAddress},
  ],
  ['allowedTags', {text: 'a', allowedTags: {...githubTags}}, {text: 'a', allowedTags: githubTags}],
])('a new `%s` each render is warned about', async (prop, first, stable) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const mounted = await mount(<Markdown {...first} />);
  await mounted.render(<Markdown {...stable} />);
  await mounted.render(<Markdown {...stable} text="b" />);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]?.[0]).toMatch(new RegExp(`\`${prop}\` changed`));
  await mounted.unmount();
});

test('a block cut outside its `MarkdownRoot`, without its `allowedTags`, is warned about once', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  function Answer({text}: {readonly text: string}) {
    const {settled, open} = useMarkdownBlocks(text);
    return (
      <MarkdownRoot allowedTags={githubTags}>
        {[...settled, ...open].map((block) => (
          <MarkdownBlock key={block.start} block={block} />
        ))}
      </MarkdownRoot>
    );
  }
  const mounted = await mount(
    <Answer text={'<details><summary>S</summary></details>\n\nInside'} />,
  );
  await mounted.render(<Answer text={'<details><summary>S</summary></details>\n\nInside.'} />);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]?.[0]).toMatch(/cut with another `allowedTags`/);
  await mounted.unmount();
});

const writingWarning =
  'MarkdownBlock: it grows, but its `useMarkdownBlocks` cut the text as complete, so a link reference definition being typed reaches the other blocks with half its address. Pass `{writing}` to `useMarkdownBlocks`, and `open` to the block it gives as `growing`.';

test.each<[string, boolean, boolean, string[]]>([
  ['without `writing`, as 0.1.0 cut it, is warned about once', false, false, [writingWarning]],
  [
    'without `writing` is warned about once, though its root’s `breaks` changes',
    false,
    true,
    [writingWarning],
  ],
  ['with `writing` is not', true, false, []],
])('a growing block cut %s', async (_, writing, breaks, warnings) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  function Answer({text}: {readonly text: string}) {
    const {settled, open, growing} = useMarkdownBlocks(text, writing ? {writing} : {});
    const grows = writing ? growing : open.at(-1);
    return [...settled, ...open].map((block) => (
      <MarkdownBlock key={block.start} block={block} open={block === grows} />
    ));
  }
  const text = 'See [the docs][d].\n\nMore.\n\n[d]: https://exa';
  const mounted = await mount(
    <MarkdownRoot>
      <Answer text={text} />
    </MarkdownRoot>,
  );
  await mounted.render(
    <MarkdownRoot breaks={breaks}>
      <Answer text={`${text}mple.com`} />
    </MarkdownRoot>,
  );
  expect(warn.mock.calls.map(([message]) => message)).toEqual(warnings);
  await mounted.unmount();
});

test('an allowlist that names tags no allowlist draws is warned about once', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  // As an app's JavaScript may write it, past the type's checks.
  const allowedTags: AllowedTags = {
    ...githubTags,
    ...Object.fromEntries(['section', 'Video'].map((tag) => [tag, ['id']])),
  };
  const mounted = await mount(<Markdown text="<section>a</section>" allowedTags={allowedTags} />);
  await mounted.render(<Markdown text="<section>b</section>" allowedTags={allowedTags} />);
  expect(warn.mock.calls.map(([message]) => message)).toEqual([
    'MarkdownRoot: `allowedTags` names `section`, `Video`, which no allowlist draws: such a tag is removed, and what it holds shows.',
  ]);
  expect(mounted.container.textContent).toBe('b');
  await mounted.unmount();
});

const failure = new Error('Invalid URL');

test.each<[string, UrlTransform, Error[]]>([
  [
    'throws',
    () => {
      throw failure;
    },
    [failure],
  ],
  // From JavaScript, a transform may give anything.
  ['gives what isn’t a string', () => JSON.parse('42'), []],
])(
  'a `urlTransform` that %s makes no address; the text renders',
  async (_, urlTransform, reports) => {
    const reported = vi.fn<typeof reportError>();
    vi.stubGlobal('reportError', reported);
    const text = '[a](https://example.com/a) and [b](https://example.com/b)';
    const mounted = await mount(<Markdown text={text} writing urlTransform={urlTransform} />);
    await mounted.render(<Markdown text={`${text}.`} urlTransform={urlTransform} />);
    expect(mounted.container.querySelectorAll('a')).toHaveLength(0);
    expect(mounted.container.textContent).toBe('a and b.');
    expect(reported.mock.calls).toEqual(reports.map((error) => [error]));
    await mounted.unmount();
  },
);

test('a new `tasks` object without a new tick is warned about, one with a new tick isn’t', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const onChange = () => {};
  const ticked = new Map<number, boolean>();
  const mounted = await mount(<Markdown text="- [ ] a" tasks={{ticked, onChange}} />);
  await mounted.render(
    <Markdown text="- [ ] a" tasks={{ticked: new Map([[0, true]]), onChange}} />,
  );
  expect(warn).not.toHaveBeenCalled();
  await mounted.render(<Markdown text="- [ ] a" tasks={{ticked, onChange}} />);
  await mounted.render(<Markdown text="- [ ] a" tasks={{ticked, onChange}} />);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]?.[0]).toMatch(/`tasks` changed/);
  await mounted.unmount();
});

test('a text without a viewer opens its own', async () => {
  const mounted = await mount(<Markdown text="![a](https://e.com/a.png)" />);
  await click(mounted.container.querySelector('button[data-image-grid-item]'));
  expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('a');
  await mounted.unmount();
});

interface Copied {
  readonly text: string;
  readonly html: string;
  readonly intercepted: boolean;
}

/** Copies `range` as a person would, the event at the text's root. */
function copy(range: Range): Copied {
  getSelection()?.removeAllRanges();
  getSelection()?.addRange(range);
  const clipboardData = new DataTransfer();
  const event = new ClipboardEvent('copy', {bubbles: true, cancelable: true, clipboardData});
  const root =
    range.commonAncestorContainer instanceof Element
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentElement;
  root?.closest('[data-text-context]')?.dispatchEvent(event);
  return {
    text: clipboardData.getData('text/plain'),
    html: clipboardData.getData('text/html'),
    intercepted: event.defaultPrevented,
  };
}

function rangeOf(container: HTMLElement, start: [Node, number], end: [Node, number]): Range {
  const range = document.createRange();
  range.setStart(...start);
  range.setEnd(...end);
  if (!container.contains(range.commonAncestorContainer)) throw new Error('Out of the text.');
  return range;
}

/** The text's root element, `Prose`. */
function rootOf(container: HTMLElement): Element {
  const root = container.querySelector('[data-text-context]');
  if (!root) throw new Error('No text rendered.');
  return root;
}

const textIn = (container: HTMLElement, selector: string): Node => {
  const node = container.querySelector(selector)?.firstChild;
  if (!node) throw new Error(`Nothing at ${selector}.`);
  return node;
};

test('a copy from inside a formula takes the whole formula, and keeps the paragraph break', async () => {
  const mounted = await mount(<Markdown text={'Area $\\pi r^2$ here.\n\nNext paragraph.'} />);
  const {container} = mounted;
  const copied = copy(
    rangeOf(container, [textIn(container, '[data-tex] code'), 2], [textIn(container, 'p + p'), 4]),
  );
  expect(copied).toMatchObject({text: '$\\pi r^2$ here.\n\nNext', intercepted: true});
  // The HTML keeps the formula as it shows.
  expect(copied.html).toMatch(/^<p[^>]*><span[^>]* data-tex="\$\\pi r\^2\$"/);
  await mounted.unmount();
});

test('a copy that ends inside a formula takes the whole formula', async () => {
  const mounted = await mount(<Markdown text="Before $x^2$ after" />);
  const {container} = mounted;
  const copied = copy(
    rangeOf(container, [textIn(container, 'p'), 0], [textIn(container, '[data-tex] code'), 1]),
  );
  expect(copied.text).toBe('Before $x^2$');
  await mounted.unmount();
});

test('a formula on its own copies with $$, on a line of its own', async () => {
  const mounted = await mount(<Markdown text={'Before.\n\n$$\nz\n$$\n\nAfter.'} />);
  const range = document.createRange();
  range.selectNodeContents(rootOf(mounted.container));
  expect(copy(range).text).toBe('Before.\n\n$$z$$\n\nAfter.');
  await mounted.unmount();
});

test('list items, table rows and line breaks copy on lines of their own, cells a tab apart', async () => {
  const mounted = await mount(
    <Markdown text={'- a $x$\n- b  \n  c\n\n| h | i |\n|---|---|\n| 1 | 2 |'} />,
  );
  const range = document.createRange();
  range.selectNodeContents(rootOf(mounted.container));
  expect(copy(range).text).toBe('a $x$\nb\nc\n\nh\ti\n1\t2');
  await mounted.unmount();
});

test('without a formula, the browser copies as it does', async () => {
  const mounted = await mount(<Markdown text={'One.\n\nTwo.'} />);
  const range = document.createRange();
  range.selectNodeContents(rootOf(mounted.container));
  expect(copy(range)).toEqual({text: '', html: '', intercepted: false});
  await mounted.unmount();
});
