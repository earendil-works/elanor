import {createContext, use, type RefObject} from 'react';

import type {DrumTurnReason} from './gestures.ts';

export type TickerValueChangeReason = DrumTurnReason | 'new-item';

export interface TickerContextValue {
  readonly state: {
    readonly active: boolean;
    readonly live: boolean;
    /** The item the reader keeps in front; `null` follows the newest. */
    readonly pinned: string | null;
  };
  readonly actions: {
    /** The reader turned `value` to the front: pins it and calls `onValueChange`. */
    readonly turn: (value: string, reason: DrumTurnReason) => void;
    /** Reports a roll-in to `onValueChange`. */
    readonly rolled: (value: string) => void;
    /** Keeps `value` in front without reporting it, or follows the newest again with `null`. */
    readonly pin: (value: string | null) => void;
  };
  readonly meta: {
    /** Whether the Root has committed: a Detail mounting later fades in. */
    readonly firstCommit: RefObject<boolean>;
    /** Whether someone reached for an inactive ticker: all its items render from then on. */
    readonly reached: boolean;
    readonly setReached: () => void;
    readonly line: RefObject<HTMLDivElement | null>;
  };
}

export const TickerContext = /* @__PURE__ */ createContext<TickerContextValue | null>(null);

export function useTickerContext(part: string): TickerContextValue {
  const value = use(TickerContext);
  if (value === null) throw new Error(`${part} must be inside Ticker.Root.`);
  return value;
}

/** Items compare their `value` with these. */
export interface TickerItemsValue {
  /** The newest item's value. */
  readonly current: string;
  /** The value of the item in front. */
  readonly front: string;
}

export const TickerItemsContext = /* @__PURE__ */ createContext<TickerItemsValue | null>(null);

export function useTickerItemsContext(): TickerItemsValue {
  const value = use(TickerItemsContext);
  if (value === null) throw new Error('Ticker.Item must be inside Ticker.Viewport.');
  return value;
}
