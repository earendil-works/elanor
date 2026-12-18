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
 * Map each task's zero-based `index` to its checked state. Tasks missing from `ticked` use their
 * original state. Changes don't affect copied or quoted source.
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

/** Default engines for `CodeBlock`, `Formula`, and `Diagram`. */
export interface MarkdownEngines {
  /** Default `Formula` engine, such as `katexMath`. */
  readonly math?: MathEngine | undefined;
  /** Default `Diagram` engine, such as `peleDiagrams`. */
  readonly diagram?: DiagramEngine | undefined;
  /** Default `CodeBlock` highlighter. Create one with `highlighterEngine`. */
  readonly highlighter?: HighlighterEngine<HighlightedLines> | undefined;
}

export const MarkdownBlocksContext =
  /* @__PURE__ */ createContext<MarkdownBlocksContextValue | null>(null);
export const MarkdownTasksContext = /* @__PURE__ */ createContext<MarkdownTasks | null>(null);
export const MarkdownPicturesContext = /* @__PURE__ */ createContext<MarkdownPictures | null>(null);
// No provider is a supported setup: no engines, so each part shows its source.
export const MarkdownEnginesContext = /* @__PURE__ */ createContext<MarkdownEngines>({});
export const MarkdownBlockOpenContext = /* @__PURE__ */ createContext(false);

function required<Value>(value: Value | null, part: string): Value {
  if (value === null) throw new Error(`${part} must be inside MarkdownRoot.`);
  return value;
}

export const useMarkdownBlocksContext = (part: string) =>
  required(use(MarkdownBlocksContext), part);
export const useMarkdownTasks = (part: string) => required(use(MarkdownTasksContext), part);
export const useMarkdownPictures = (part: string) => required(use(MarkdownPicturesContext), part);
