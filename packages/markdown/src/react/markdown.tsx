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
  /** Preserve single line breaks in paragraphs. By default, they appear as spaces. */
  readonly breaks?: boolean | undefined;
  /**
   * Override `markdownComponents` by node type. Define the object outside your component to avoid
   * rendering every block again.
   */
  readonly components?: Partial<MarkdownComponents> | undefined;
  /**
   * Control task checkboxes with `ticked` and `onChange`. Pass a new object only when a checkbox
   * changes. By default, changes last until unmount.
   */
  readonly tasks?: MarkdownTasks | undefined;
  /**
   * Share an `ImageViewer.createHandle()` with `ImageViewer.Root` across messages. By default, each
   * document with pictures has its own viewer.
   */
  readonly viewer?: ImageViewerHandle | undefined;
  /**
   * Keep, replace, or block link and image addresses. Markdown checks the result and blocks the
   * address on error. Keep the function stable to avoid rendering every block again.
   */
  readonly urlTransform?: UrlTransform | undefined;
  /**
   * Allow HTML tags and attributes, for example with `githubTags`. By default, only a few
   * formatting tags such as `<kbd>` and `<sub>` render, without attributes. Keep the object stable
   * to avoid parsing every block again.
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
 * Wraps blocks in `components.root`, which defaults to `Prose`. Shares components, HTML rules, task
 * state, and pictures across the blocks.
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
 * Splits the full text so far into `settled` and `open` blocks. Render both in one list keyed by
 * `block.start`. Blocks keep their identity until they change, including when a reference
 * definition changes the rendered content.
 *
 * Pass `writing` during streaming. Set `open` on `MarkdownBlock` only for `growing`. Reference
 * definitions take effect once their lines end. Call the hook inside `MarkdownRoot` to use its
 * `allowedTags`. Outside a root, the hook uses no allowlist. Changing the allowlist or replacing
 * rather than appending text restarts parsing.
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
   * Set to `block === growing` while streaming. Markdown repairs incomplete syntax, marks withheld
   * content with `data-reveal="hold"`, and lets the last two words wrap. Read this flag with
   * `useMarkdownBlockOpen`.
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
 * Renders one block inside `MarkdownRoot`. Reuses the previous render when the block, `open`, and
 * root settings stay the same.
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
 * Returns the enclosing `MarkdownBlock`'s `open` prop throughout the block, including list items
 * and `<details>` content. Only `growing` should return `true`. Other blocks and components outside
 * a block, including `root`, return `false` on the server and in the browser. Use it to delay
 * formatting incomplete mentions.
 */
export function useMarkdownBlockOpen(): boolean {
  return use(MarkdownBlockOpenContext);
}

export interface MarkdownProps extends Omit<MarkdownRootProps, 'children'> {
  /** The Markdown: CommonMark with GitHub's tables, task lists, strikethrough and autolinks. */
  readonly text: string;
  /**
   * Set while text streams in to repair incomplete syntax in the growing block. Defaults to
   * `false`.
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
 * Renders Markdown with Elanor components. Pass the full `text` on each update. By default, links
 * accept web and mail addresses. Restrict image hosts with `urlTransform` or use `imageLinks` to
 * avoid loading pictures.
 */
export function Markdown({text, writing = false, ...props}: MarkdownProps) {
  return (
    <MarkdownRoot {...props}>
      <MarkdownText text={text} writing={writing} />
    </MarkdownRoot>
  );
}
