import {
  ScrollAreaDrivenRoot,
  ScrollAreaStaticContent,
  ScrollAreaStaticCorner,
  ScrollAreaStaticScrollbar,
  ScrollAreaStaticThumb,
  ScrollAreaStaticViewport,
} from './scroll-area-static.tsx';

/**
 * The scroll area parts for a component that renders on the server and in the browser, such as a
 * code snippet or a table: the static parts, which scroll natively, and in the browser a Root that
 * draws their scrollbars itself, as `createScrollArea` does. Hydrating keeps them: nothing
 * remounts. They share one resize observer and one frame of writes with every such scroll area, so
 * many on a page, such as in a conversation, don't each lay the page out again.
 */
export const scrollAreaParts = {
  Root: ScrollAreaDrivenRoot,
  Viewport: ScrollAreaStaticViewport,
  Content: ScrollAreaStaticContent,
  Scrollbar: ScrollAreaStaticScrollbar,
  Thumb: ScrollAreaStaticThumb,
  /** Where the two scrollbars meet; render it with both. */
  Corner: ScrollAreaStaticCorner,
};
