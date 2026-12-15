import {
  ImageViewer,
  type ImageViewerHandle,
  type ImageViewerItem,
} from '@earendil-works/elanor-react';
import {memo, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';

import {cutWithOther, cutWithoutWriting} from '../core/blocks.ts';
import {undrawnTags} from '../core/html.ts';
import {
  MarkdownBlocks,
  parseBlock,
  type MarkdownBlock as Block,
  type AllowedTags,
  type MarkdownBlocksUpdate,
  type MarkdownBlocksUpdateOptions,
  type UrlTransform,
} from '../core/index.ts';
import type {MarkdownComponents} from './components.ts';
import {
  MarkdownBlockOpenContext,
  MarkdownBlocksContext,
  MarkdownInLinkContext,
  MarkdownPicturesContext,
  MarkdownTasksContext,
  useMarkdownBlocksContext,
  type MarkdownBlocksContextValue,
  type MarkdownPictures,
  type MarkdownTasks,
} from './context.ts';
import {copyFormulasAsTex} from './copy-tex.ts';
import {markdownComponents} from './defaults.tsx';
import {inDevelopment} from './development.ts';
import {renderBlocks} from './render.tsx';

/** Warns in development when `value` gets a new identity while `same` says nothing changed. */
function useIdentityWarning<Value>(
  value: Value,
  same: (a: Value, b: Value) => boolean,
  message: string,
) {
  const previous = useRef(value);
  useEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (inDevelopment() && before !== value && same(before, value)) {
      console.warn(message);
    }
  }, [value, same, message]);
}

/**
 * `urlTransform` as the blocks parse with it, so that a mistake in it leaves the text rendering: an
 * error it throws, or a result that isn't a string, makes no address. `reportFailures` reports each
 * error, by its message, once, after the block that met it rendered: a server, which runs no effects,
 * reports none.
 */
function guarded(
  urlTransform: UrlTransform | undefined,
): Pick<MarkdownBlocksContextValue, 'urlTransform' | 'reportFailures'> {
  if (urlTransform === undefined) return {urlTransform, reportFailures: () => {}};
  const reported = new Set<string>();
  const failures: Error[] = [];
  return {
    urlTransform: (url, kind, defaultUrl) => {
      try {
        const result = urlTransform(url, kind, defaultUrl);
        // From JavaScript, it may give anything: a string is its own `String()`, nothing else is.
        return String(result) === result ? result : null;
      } catch (thrown) {
        const error =
          thrown instanceof Error ? thrown : new Error('`urlTransform` threw.', {cause: thrown});
        if (!reported.has(error.message)) failures.push(error);
        reported.add(error.message);
        return null;
      }
    },
    reportFailures: () => {
      for (const error of failures.splice(0)) reportError(error);
    },
  };
}

const always = () => true;
const sameTicks = (a: MarkdownTasks | undefined, b: MarkdownTasks | undefined) =>
  a?.ticked === b?.ticked && a?.onChange === b?.onChange;

const noTicks: ReadonlyMap<number, boolean> = new Map();

/** The text's own ticks, for a text without `tasks`: kept while it's shown. */
function useOwnTasks(): MarkdownTasks {
  const [ticked, setTicked] = useState(noTicks);
  return useMemo(
    () => ({
      ticked,
      onChange: (index, checked) => setTicked((ticks) => new Map(ticks).set(index, checked)),
    }),
    [ticked],
  );
}

/** The picture of each `img` the viewer shows, at the size it loaded at. */
function viewerItem(image: HTMLImageElement): ImageViewerItem {
  return {
    src: image.currentSrc || image.src,
    alt: image.alt,
    width: image.naturalWidth || image.offsetWidth || 1,
    height: image.naturalHeight || image.offsetHeight || 1,
  };
}

/** `onRegister`: called as each picture shows. */
function usePictures(viewer: ImageViewerHandle, onRegister: () => void): MarkdownPictures {
  return useMemo(() => {
    const images = new Set<HTMLImageElement>();
    return {
      register: (image) => {
        images.add(image);
        onRegister();
        return () => images.delete(image);
      },
      open: (item) => {
        const shown = [...images].sort((a, b) =>
          a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
        );
        const index = shown.findIndex((image) => item.contains(image));
        if (index < 0) return;
        viewer.open({pictures: shown.map(viewerItem), index}, item);
      },
    };
  }, [viewer, onRegister]);
}

/** A viewer for a text that isn't given one. */
function OwnViewer({handle}: {readonly handle: ImageViewerHandle}) {
  return (
    <ImageViewer.Root handle={handle}>
      <ImageViewer.Popup>
        <ImageViewer.Picture />
        <ImageViewer.Count />
        <ImageViewer.Close />
        <ImageViewer.Previous />
        <ImageViewer.Next />
      </ImageViewer.Popup>
    </ImageViewer.Root>
  );
}

export interface MarkdownRootProps {
  /** The text's `MarkdownBlock`s. */
  readonly children?: ReactNode;
  /**
   * A single line break in a paragraph breaks the line, as people expect in chat. Without it, it's
   * a space, as Markdown has it.
   */
  readonly breaks?: boolean | undefined;
  /**
   * Components of yours in place of the defaults (`markdownComponents`), by construct. Define the
   * object outside your component: a new one renders every block again.
   */
  readonly components?: Partial<MarkdownComponents> | undefined;
  /**
   * The ticks of the text's task items, if you keep them, such as per reader. Without it, the
   * text keeps them while it's shown. Pass a new object only when a tick changes.
   */
  readonly tasks?: MarkdownTasks | undefined;
  /**
   * The viewer a press on a picture opens, from `ImageViewer.createHandle()`. Pass one for a whole
   * conversation, with its `ImageViewer.Root`. Without it, the text renders a viewer of its own.
   */
  readonly viewer?: ImageViewerHandle | undefined;
  /**
   * Decides each link's and picture's address, within Elanor's checks: see `UrlTransform`. What it
   * throws is reported, and makes no address. Define the function outside your component: a new
   * one renders every block again.
   */
  readonly urlTransform?: UrlTransform | undefined;
  /**
   * The raw HTML drawn, such as `githubTags`: see `AllowedTags`. Without it, raw HTML shows as
   * written, but for a few formatting tags, such as `<kbd>` and `<sub>`, without their attributes.
   * Define the object outside your component: a new one parses every block again.
   */
  readonly allowedTags?: AllowedTags | undefined;
}

const warnedAllowlists = new WeakSet<AllowedTags>();

/**
 * Warns in development when `allowedTags` names a tag no allowlist draws, such as `section`, which
 * its type has no place for but JavaScript may name.
 */
function useUndrawnWarning(allowedTags: AllowedTags | undefined) {
  useEffect(() => {
    if (!inDevelopment() || allowedTags === undefined || warnedAllowlists.has(allowedTags)) return;
    warnedAllowlists.add(allowedTags);
    const undrawn = undrawnTags(allowedTags);
    if (undrawn.length === 0) return;
    console.warn(
      `MarkdownRoot: \`allowedTags\` names ${undrawn.map((tag) => `\`${tag}\``).join(', ')}, which no allowlist draws: such a tag is removed, and what it holds shows.`,
    );
  }, [allowedTags]);
}

/**
 * A text in Markdown: holds what its blocks share (the components, the raw HTML drawn, the task
 * items' ticks and the pictures) and renders the `root` component around them, `Prose` by default.
 */
export function MarkdownRoot({
  breaks = false,
  components,
  tasks,
  viewer,
  urlTransform,
  allowedTags,
  children,
}: MarkdownRootProps) {
  useIdentityWarning(
    components,
    always,
    'MarkdownRoot: `components` changed, so every block renders again. Define the object outside your component.',
  );
  useIdentityWarning(
    urlTransform,
    always,
    'MarkdownRoot: `urlTransform` changed, so every block renders again. Define the function outside your component.',
  );
  useIdentityWarning(
    allowedTags,
    always,
    'MarkdownRoot: `allowedTags` changed, so every block parses again. Define the object outside your component.',
  );
  useIdentityWarning(
    tasks,
    sameTicks,
    'MarkdownRoot: `tasks` changed while its ticks did not, so every task item renders again. Pass a new object only when a tick changes.',
  );
  useUndrawnWarning(allowedTags);
  const [warned] = useState(() => new Set<string>());
  const blocks = useMemo(
    () => ({
      components: {...markdownComponents, ...components},
      breaks,
      allowedTags,
      ...guarded(urlTransform),
      warned,
    }),
    [components, breaks, allowedTags, urlTransform, warned],
  );
  const ownTasks = useOwnTasks();
  const [ownViewer] = useState(ImageViewer.createHandle);
  // Rendered once the text has a picture, so a text without any costs no viewer.
  const [hasPictures, setHasPictures] = useState(false);
  const pictures = usePictures(
    viewer ?? ownViewer,
    useCallback(() => setHasPictures(true), []),
  );
  const Root = blocks.components.root;
  return (
    <MarkdownBlocksContext value={blocks}>
      <MarkdownTasksContext value={tasks ?? ownTasks}>
        <MarkdownPicturesContext value={pictures}>
          <Root onCopy={copyFormulasAsTex}>{children}</Root>
          {viewer === undefined && hasPictures ? <OwnViewer handle={ownViewer} /> : null}
        </MarkdownPicturesContext>
      </MarkdownTasksContext>
    </MarkdownBlocksContext>
  );
}

interface BlocksState {
  readonly text: string;
  readonly writing: boolean;
  readonly allowedTags: AllowedTags | undefined;
  readonly blocks: MarkdownBlocks;
  readonly update: MarkdownBlocksUpdate;
}

/**
 * A text's blocks as it grows (an answer being written): settled blocks keep their identity in
 * later updates, and so do open blocks until they change, so a memoized `MarkdownBlock` renders
 * each once. A block that shows otherwise once a definition its reference link finds arrives or
 * changes gets a new identity, so it renders again. Render settled and open blocks in one list
 * keyed by `start`: a block keeps its element from open to settled. Pass `writing` while more text
 * arrives, and `open` to the block the update gives as `growing`: a definition being typed reaches
 * the other blocks once its line ends. It cuts the text with the `allowedTags` of the
 * `MarkdownRoot` it's in, none outside one, and starts over when that changes, as with a text that
 * doesn't continue the last one.
 */
export function useMarkdownBlocks(
  text: string,
  {writing = false}: MarkdownBlocksUpdateOptions = {},
): MarkdownBlocksUpdate {
  const allowedTags = use(MarkdownBlocksContext)?.allowedTags;
  const [state, setState] = useState<BlocksState>(() => {
    const blocks = new MarkdownBlocks({allowedTags});
    return {text, writing, allowedTags, blocks, update: blocks.update(text, {writing})};
  });
  if (state.text === text && state.writing === writing && state.allowedTags === allowedTags)
    return state.update;
  // From a fork of the committed blocks: a render React discards leaves them as they were. React's
  // way to go on from the last render: it runs the component again at once, before its children,
  // which render once. The second run finds the blocks made.
  const blocks =
    state.allowedTags === allowedTags ? state.blocks.fork() : new MarkdownBlocks({allowedTags});
  const next = {text, writing, allowedTags, blocks, update: blocks.update(text, {writing})};
  setState(next);
  return next.update;
}

export interface MarkdownBlockProps {
  /** A block from `useMarkdownBlocks`. */
  readonly block: Block;
  /**
   * The block is where a text being written grows: the `growing` of `useMarkdownBlocks(text,
   * {writing})`. Its end is repaired so Markdown's markers never show, and what can't show yet is
   * held back, after a `data-reveal="hold"` marker. Its last paragraph doesn't keep its last two
   * words together yet. Its components read it with `useMarkdownBlockOpen`.
   */
  readonly open?: boolean | undefined;
}

/**
 * Warns in development when `block` was cut with another `allowedTags` than `root` has: its
 * `useMarkdownBlocks` is outside the `MarkdownRoot`.
 */
function useCutWarning(block: Block, root: MarkdownBlocksContextValue) {
  useEffect(() => {
    const message =
      'MarkdownBlock: its block was cut with another `allowedTags` than its `MarkdownRoot` has, so its raw HTML may show wrong. Call `useMarkdownBlocks` inside the `MarkdownRoot`.';
    if (!inDevelopment() || root.warned.has(message) || !cutWithOther(block, root.allowedTags))
      return;
    root.warned.add(message);
    console.warn(message);
  }, [block, root]);
}

/**
 * Warns in development when `block` is `open` but its `useMarkdownBlocks` cut the text as complete:
 * it wasn't told `writing`.
 */
function useWritingWarning(block: Block, open: boolean, root: MarkdownBlocksContextValue) {
  useEffect(() => {
    const message =
      'MarkdownBlock: it grows, but its `useMarkdownBlocks` cut the text as complete, so a link reference definition being typed reaches the other blocks with half its address. Pass `{writing}` to `useMarkdownBlocks`, and `open` to the block it gives as `growing`.';
    if (!inDevelopment() || !open || root.warned.has(message) || !cutWithoutWriting(block)) return;
    root.warned.add(message);
    console.warn(message);
  }, [block, open, root]);
}

/**
 * One block of a text, inside `MarkdownRoot`. Renders again only when it gets another block, so
 * a settled block renders once.
 */
export const MarkdownBlock = memo(function MarkdownBlock({
  block,
  open = false,
}: MarkdownBlockProps) {
  const root = useMarkdownBlocksContext('MarkdownBlock');
  const {components, breaks, allowedTags, urlTransform, reportFailures} = root;
  const {nodes, held} = parseBlock(block, {breaks, open, urlTransform, allowedTags});
  // After every render: each one parses.
  useEffect(reportFailures);
  useCutWarning(block, root);
  useWritingWarning(block, open, root);
  // Around a block that doesn't grow too, so a block keeps its elements as it stops growing.
  return (
    <MarkdownBlockOpenContext value={open}>
      {renderBlocks(nodes, {
        components,
        complete: !open,
        hold: held !== '',
        tight: false,
        inLink: false,
      })}
    </MarkdownBlockOpenContext>
  );
});

/**
 * Whether the block a component renders in still grows: its `MarkdownBlock`'s `open`, in every part
 * of it, such as a list item or what a `<details>` holds. `false` once the next block starts or the
 * text is complete, and outside a block, such as in `root`; on the server as in the page. Only the
 * block given `open` grows: the other blocks in `useMarkdownBlocks().open` read `false`. While it's
 * `true`, show as written what the next characters may change, such as a mention.
 */
export function useMarkdownBlockOpen(): boolean {
  return use(MarkdownBlockOpenContext);
}

/**
 * Whether a component renders in a link's content, at any depth: a link of Markdown's, an autolink,
 * a reference link or a raw `<a>`, whatever `link` component draws it. Also in a `<details>`'
 * summary, which a press acts on too. `false` in the link component itself, and outside a link.
 * While it's `true`, render nothing pressable, such as a chip: it would nest in the link.
 */
export function useMarkdownInLink(): boolean {
  return use(MarkdownInLinkContext);
}

export interface MarkdownProps extends Omit<MarkdownRootProps, 'children'> {
  /** The Markdown: CommonMark with GitHub's tables, task lists, strikethrough and autolinks. */
  readonly text: string;
  /**
   * More text is on its way, as while an answer is written. The last block is then repaired as it
   * grows. Each block renders again only when it changes, writing or not.
   */
  readonly writing?: boolean | undefined;
}

function MarkdownText({text, writing}: {readonly text: string; readonly writing: boolean}) {
  const {settled, open, growing} = useMarkdownBlocks(text, {writing});
  // One list, so a block keeps its element as it moves from open to settled.
  return [...settled, ...open].map((block) => (
    <MarkdownBlock key={block.start} block={block} open={block === growing} />
  ));
}

/**
 * Markdown text rendered with Elanor's components: `MarkdownRoot`, `useMarkdownBlocks` and a
 * `MarkdownBlock` for each block. By default, raw HTML shows as text and only web and mail
 * addresses become links, so the text may come from anyone; `allowedTags` draws the tags it allows.
 */
export function Markdown({text, writing = false, ...props}: MarkdownProps) {
  return (
    <MarkdownRoot {...props}>
      <MarkdownText text={text} writing={writing} />
    </MarkdownRoot>
  );
}
