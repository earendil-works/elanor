import {createContext, use} from 'react';

/** Whether an Item's picture is loading, loaded or failed. */
export type ImageGridStatus = 'loading' | 'loaded' | 'error';

export interface ImageGridItemContextValue {
  /** `undefined` until the Image checks its picture after hydration: the server renders no status. */
  readonly state: {readonly status: ImageGridStatus | undefined};
  /** `undefined` when the Image unmounts. */
  readonly actions: {readonly setStatus: (status: ImageGridStatus | undefined) => void};
}

export const ImageGridItemContext = /* @__PURE__ */ createContext<ImageGridItemContextValue | null>(
  null,
);

export function useImageGridItemContext(part: string): ImageGridItemContextValue {
  const value = use(ImageGridItemContext);
  if (value === null) throw new Error(`${part} must be inside ImageGrid.Item.`);
  return value;
}
