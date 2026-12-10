import {createContext, use, type RefObject} from 'react';

import type {Gestures, ImageViewerCloseReason, ZoomLevel} from './gestures.ts';
import type {ImageViewerItem} from './handle.ts';
import type {ImageViewerZoomOption} from './zoom.ts';

export type ImageViewerStepReason = 'swipe' | 'keyboard' | 'increment-press' | 'decrement-press';
export type ImageViewerStepEvent = PointerEvent | MouseEvent | KeyboardEvent;

/** The opener's image, shown in the slot at `position` until its picture loads. */
export interface Placeholder {
  readonly position: number;
  readonly src: string;
}

export interface ImageViewerContextValue {
  readonly state: {
    readonly open: boolean;
    readonly pictures: readonly ImageViewerItem[];
    readonly picture: ImageViewerItem;
    readonly index: number;
    readonly count: number;
    /** Not wrapped to the count: it keys the slots, so a stepped-to picture keeps its `img`. */
    readonly position: number;
    readonly placeholder: Placeholder | undefined;
  };
  readonly actions: {
    /** Returns false when `onIndexChange` cancelled the step. */
    readonly step: (
      direction: 1 | -1,
      reason: ImageViewerStepReason,
      event: ImageViewerStepEvent,
    ) => boolean;
    readonly close: (reason: ImageViewerCloseReason, event: PointerEvent) => void;
  };
  readonly meta: {
    readonly origin: Element | null;
    /** The current picture's thumbnail, else the origin, if a picture can fly into it. */
    readonly landing: () => Element | null;
    /** The current picture's thumbnail, else the origin, else Root's `finalFocus`. */
    readonly focusTarget: () => HTMLElement | null;
    /** The Picture's element: while its menu is open, Escape is the menu's. */
    readonly surface: RefObject<HTMLDivElement | null>;
  };
}

export const ImageViewerContext = /* @__PURE__ */ createContext<ImageViewerContextValue | null>(
  null,
);

export function useImageViewerContext(part: string): ImageViewerContextValue {
  const value = use(ImageViewerContext);
  if (value === null) throw new Error(`${part} must be inside ImageViewer.Root.`);
  return value;
}

/**
 * For the gestures: a swipe down fades the stage and hides the controls; the Popup's keys and zoom
 * buttons reach them, and they report a settled zoom.
 */
export interface ImageViewerPopupContextValue {
  readonly popup: () => HTMLDivElement | null;
  readonly backdrop: () => HTMLDivElement | null;
  /** Popup's `zoom`, as last rendered. */
  readonly zoomOption: () => ImageViewerZoomOption;
  /** Lends the Picture's gestures to the keys and the zoom buttons; returns the undo. */
  readonly connect: (gestures: Gestures) => () => void;
  readonly settled: (level: ZoomLevel) => void;
  /** The zoom of each frame drawn, as it moves. */
  readonly drew: (scale: number) => void;
  /** Close's button, which gets the focus on open. */
  readonly close: RefObject<HTMLButtonElement | null>;
}

export const ImageViewerPopupContext =
  /* @__PURE__ */ createContext<ImageViewerPopupContextValue | null>(null);

export function useImageViewerPopupContext(part: string): ImageViewerPopupContextValue {
  const value = use(ImageViewerPopupContext);
  if (value === null) throw new Error(`${part} must be inside ImageViewer.Popup.`);
  return value;
}

/** The zoom buttons' and readout's: `null` while zoom is `"off"`. */
export interface ImageViewerZoomContextValue {
  readonly state: ZoomLevel;
  readonly actions: {readonly zoom: (to: 'in' | 'out' | 'fit') => void};
  readonly meta: {
    /** Calls `listener` with the zoom of each frame drawn, outside React; returns the undo. */
    readonly subscribe: (listener: (scale: number) => void) => () => void;
  };
}

export const ImageViewerZoomContext =
  /* @__PURE__ */ createContext<ImageViewerZoomContextValue | null>(null);
