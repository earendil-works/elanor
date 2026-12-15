import type {HighlightedLines} from '@earendil-works/elanor-react';
import {createContext, use} from 'react';

import type {AllowedTags, UrlTransform} from '../core/index.ts';
import type {DiagramEngine, HighlighterEngine, MathEngine} from '../engines/index.ts';
import type {MarkdownComponents} from './components.ts';

/** What the blocks of one text render with. */
export interface MarkdownBlocksContextValue {
  readonly components: MarkdownComponents;
  readonly breaks: boolean;
  readonly allowedTags: AllowedTags | undefined;
  readonly urlTransform: UrlTransform | undefined;
  /** Reports what `urlTransform` threw since the last call, each error once. */
  readonly reportFailures: () => void;
  /** The warnings the root's blocks gave, kept as long as the root is mounted. */
  readonly warned: Set<string>;
}

/**
 * The reader's ticks of a text's task items, by the task's `index`. A task item not in `ticked`
 * shows as written. Ticks don't change the text: copied or quoted, it stays as written.
 */
export interface MarkdownTasks {
  readonly ticked: ReadonlyMap<number, boolean>;
  readonly onChange: (index: number, checked: boolean) => void;
}

/** The text's pictures, which a press opens in the viewer, in the order they appear. */
export interface MarkdownPictures {
  /** Adds a picture's `img`, and returns how to remove it. */
  readonly register: (image: HTMLImageElement) => () => void;
  /** Opens the viewer on the picture in `item`, with the text's other pictures to step through. */
  readonly open: (item: HTMLElement) => void;
}

/** The engines `CodeBlock`, `Formula` and `Diagram` draw with when they're given none. */
export interface MarkdownEngines {
  /** Draws formulas, such as `katexMath`: `Formula`'s `engine`. */
  readonly math?: MathEngine | undefined;
  /** Draws diagrams, such as `peleDiagrams`: `Diagram`'s `engine`. */
  readonly diagram?: DiagramEngine | undefined;
  /** Colors code, such as `highlighterEngine`: `CodeBlock`'s `highlighter`. */
  readonly highlighter?: HighlighterEngine<HighlightedLines> | undefined;
}

export const MarkdownBlocksContext =
  /* @__PURE__ */ createContext<MarkdownBlocksContextValue | null>(null);
export const MarkdownTasksContext = /* @__PURE__ */ createContext<MarkdownTasks | null>(null);
export const MarkdownPicturesContext = /* @__PURE__ */ createContext<MarkdownPictures | null>(null);
// No provider is a supported setup: no engines, so each part shows its source.
export const MarkdownEnginesContext = /* @__PURE__ */ createContext<MarkdownEngines>({});
export const MarkdownBlockOpenContext = /* @__PURE__ */ createContext(false);
export const MarkdownInLinkContext = /* @__PURE__ */ createContext(false);

function required<Value>(value: Value | null, part: string): Value {
  if (value === null) throw new Error(`${part} must be inside MarkdownRoot.`);
  return value;
}

export const useMarkdownBlocksContext = (part: string) =>
  required(use(MarkdownBlocksContext), part);
export const useMarkdownTasks = (part: string) => required(use(MarkdownTasksContext), part);
export const useMarkdownPictures = (part: string) => required(use(MarkdownPicturesContext), part);
