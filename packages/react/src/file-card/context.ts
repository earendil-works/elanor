import {createContext, use} from 'react';

/** Whether the content of a card's media is loading, loaded or failed. */
export type FileCardStatus = 'loading' | 'loaded' | 'error';

export interface FileCardRootState {
  readonly status: FileCardStatus;
  /** The loaded content is taller than the media's maximum height. */
  readonly overflowing: boolean;
  /** The media shows its whole content: only while it's overflowing. */
  readonly expanded: boolean;
}

export interface FileCardContextValue {
  readonly state: FileCardRootState;
  readonly actions: {
    readonly setExpanded: (expanded: boolean) => void;
    /** Stable: Root's `useState` setter. */
    readonly setOverflowing: (overflowing: boolean) => void;
    /** Stable: Root's `useState` setter. A Title's own `id` names the card. */
    readonly setTitleId: (id: string | undefined) => void;
  };
  readonly meta: {
    /** The generated `id` of a Title without its own. */
    readonly titleId: string;
  };
}

export const FileCardContext = /* @__PURE__ */ createContext<FileCardContextValue | null>(null);

export function useFileCardContext(part: string): FileCardContextValue {
  const value = use(FileCardContext);
  if (value === null) throw new Error(`${part} must be inside FileCard.Root.`);
  return value;
}
