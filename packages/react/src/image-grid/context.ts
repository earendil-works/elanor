import {createContext, use} from 'react';

/** Whether an Item's picture is loading, loaded or failed. */
export type ImageGridStatus = 'loading' | 'loaded' | 'error';

/** The Item's `useState` setter, which never changes. The Image passes `undefined` when it unmounts. */
export type ImageGridSetStatus = (status: ImageGridStatus | undefined) => void;

export const ImageGridItemContext = /* @__PURE__ */ createContext<ImageGridSetStatus | null>(null);

export function useImageGridItemContext(part: string): ImageGridSetStatus {
  const value = use(ImageGridItemContext);
  if (value === null) throw new Error(`${part} must be inside ImageGrid.Item.`);
  return value;
}
