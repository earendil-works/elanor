import {
  ImageViewer,
  type ImageViewerHandle,
  type ImageViewerItem,
} from '@earendil-works/elanor-react';
import {memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';

import {
  MarkdownBlocks,
  parseBlock,
  type MarkdownBlock as Block,
  type MarkdownBlocksUpdate,
  type UrlTransform,
} from '../core/index.ts';
import type {MarkdownComponents} from './components.ts';
import {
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
}

/**
 * A text in Markdown: holds what its blocks share (the components, the task items' ticks and the
 * pictures) and renders the `root` component around them, `Prose` by default.
 */
export function MarkdownRoot({
  breaks = false,
  components,
  tasks,
  viewer,
  urlTransform,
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
    tasks,
    sameTicks,
    'MarkdownRoot: `tasks` changed while its ticks did not, so every task item renders again. Pass a new object only when a tick changes.',
  );
  const blocks = useMemo(
    () => ({components: {...markdownComponents, ...components}, breaks, ...guarded(urlTransform)}),
    [components, breaks, urlTransform],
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
  readonly blocks: MarkdownBlocks;
  readonly update: MarkdownBlocksUpdate;
}

/**
 * A text's blocks as it grows (an answer being written): settled blocks keep their identity in
 * later updates, and so do open blocks until they change, so a memoized `MarkdownBlock` renders
 * each once. Render settled and open blocks in one list keyed by `start`: a block keeps its element
 * from open to settled. A text that doesn't continue the last one starts over.
 */
export function useMarkdownBlocks(text: string): MarkdownBlocksUpdate {
  const [state, setState] = useState<BlocksState>(() => {
    const blocks = new MarkdownBlocks();
    return {text, blocks, update: blocks.update(text)};
  });
  if (state.text === text) return state.update;
  // From a fork of the committed blocks: a render React discards leaves them as they were. React's
  // way to go on from the last render: it runs the component again at once, before its children,
  // which render once. The second run finds the blocks made.
  const blocks = state.blocks.fork();
  const next = {text, blocks, update: blocks.update(text)};
  setState(next);
  return next.update;
}

export interface MarkdownBlockProps {
  /** A block from `useMarkdownBlocks`. */
  readonly block: Block;
  /**
   * The block is where a text being written grows: the last open block, while `writing`. Its end is
   * repaired so Markdown's markers never show, and what can't show yet is held back, after a
   * `data-reveal="hold"` marker. Its last paragraph doesn't keep its last two words together yet.
   */
  readonly open?: boolean | undefined;
}

/**
 * One block of a text, inside `MarkdownRoot`. Renders again only when it gets another block, so
 * a settled block renders once.
 */
export const MarkdownBlock = memo(function MarkdownBlock({
  block,
  open = false,
}: MarkdownBlockProps) {
  const {components, breaks, urlTransform, reportFailures} =
    useMarkdownBlocksContext('MarkdownBlock');
  const {nodes, held} = parseBlock(block, {breaks, open, urlTransform});
  // After every render: each one parses.
  useEffect(reportFailures);
  return renderBlocks(nodes, {
    components,
    complete: !open,
    hold: held !== '',
    tight: false,
    inLink: false,
  });
});

export interface MarkdownProps extends Omit<MarkdownRootProps, 'children'> {
  /** The Markdown: CommonMark with GitHub's tables, task lists, strikethrough and autolinks. */
  readonly text: string;
  /**
   * More text is on its way, as while an answer is written. The last block is then repaired as it
   * grows. Each block renders again only when it changes, writing or not.
   */
  readonly writing?: boolean | undefined;
}

/**
 * Markdown text rendered with Elanor's components: `MarkdownRoot`, `useMarkdownBlocks` and a
 * `MarkdownBlock` for each block. Raw HTML shows as text and only web and mail addresses become
 * links, so the text may come from anyone.
 */
export function Markdown({text, writing = false, ...props}: MarkdownProps) {
  const {settled, open} = useMarkdownBlocks(text);
  const growing = writing ? open.at(-1) : undefined;
  return (
    <MarkdownRoot {...props}>
      {/* One list, so a block keeps its element as it moves from open to settled. */}
      {[...settled, ...open].map((block) => (
        <MarkdownBlock key={block.start} block={block} open={block === growing} />
      ))}
    </MarkdownRoot>
  );
}
