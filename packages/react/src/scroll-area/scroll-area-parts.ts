import {ScrollArea as BaseScrollArea} from '@base-ui/react/scroll-area';
import type {ComponentType} from 'react';

import {useHydrating} from '../utils/use-hydrating.ts';
import {
  ScrollAreaStaticContent,
  ScrollAreaStaticCorner,
  ScrollAreaStaticRoot,
  ScrollAreaStaticScrollbar,
  ScrollAreaStaticThumb,
  ScrollAreaStaticViewport,
  type ScrollAreaStaticPartProps,
  type ScrollAreaStaticScrollbarProps,
  type ScrollAreaStaticViewportProps,
} from './scroll-area-static.tsx';
import {
  ScrollAreaContent,
  ScrollAreaRoot,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from './scroll-area.tsx';

/** One set of scroll area parts, taking the props both sets share. */
export interface ScrollAreaParts {
  readonly Root: ComponentType<ScrollAreaStaticPartProps>;
  readonly Viewport: ComponentType<ScrollAreaStaticViewportProps>;
  readonly Content: ComponentType<ScrollAreaStaticPartProps>;
  readonly Scrollbar: ComponentType<ScrollAreaStaticScrollbarProps>;
  readonly Thumb: ComponentType<ScrollAreaStaticPartProps>;
  /** Where the two scrollbars meet; render it with both. */
  readonly Corner: ComponentType<ScrollAreaStaticPartProps>;
}

const staticParts: ScrollAreaParts = {
  Root: ScrollAreaStaticRoot,
  Viewport: ScrollAreaStaticViewport,
  Content: ScrollAreaStaticContent,
  Scrollbar: ScrollAreaStaticScrollbar,
  Thumb: ScrollAreaStaticThumb,
  Corner: ScrollAreaStaticCorner,
};

const reactParts: ScrollAreaParts = {
  Root: ScrollAreaRoot,
  Viewport: ScrollAreaViewport,
  Content: ScrollAreaContent,
  Scrollbar: ScrollAreaScrollbar,
  Thumb: ScrollAreaThumb,
  Corner: BaseScrollArea.Corner,
};

/**
 * The scroll area parts for a component that renders on the server and in the browser.
 *
 * On the server and while hydrating, the static parts: they scroll natively until
 * `createScrollArea` draws their scrollbars. Base UI's server markup would hide the native
 * scrollbar and couldn't take focus. Once hydrated, the React parts.
 *
 * Switching remounts everything the Root holds, once, right after hydration: state inside it, such
 * as a child's `useState`, starts over, and focus or a scroll position inside it is lost. Keep such
 * state and focusable controls outside the Root. A render only in the browser, with `createRoot`,
 * gets the React parts at once and never remounts.
 */
export function useScrollAreaParts(): ScrollAreaParts {
  return useHydrating() ? staticParts : reactParts;
}
