import {fileURLToPath} from 'node:url';

import {createStrictConfig} from '@earendil-works/stylelint-plugin-design-tokens';

const strictConfig = createStrictConfig({
  catalogue: fileURLToPath(
    new URL('../design-tokens/dist/radius/tokens.catalog.json', import.meta.url),
  ),
  // Base UI supplies these values at runtime for popup and indicator geometry.
  allowCustomProperties: [
    '--anchor-width',
    '--available-width',
    '--available-height',
    '--active-tab-left',
    '--active-tab-top',
    '--active-tab-width',
    '--active-tab-height',
    '--transform-origin',
    '--collapsible-panel-height',
    '--positioner-width',
    '--positioner-height',
    '--popup-width',
    '--popup-height',
    '--drawer-snap-point-offset',
    '--drawer-swipe-movement-x',
    '--drawer-swipe-movement-y',
    '--drawer-swipe-progress',
    '--drawer-swipe-strength',
    '--drawer-height',
    '--drawer-frontmost-height',
    '--nested-drawers',
    // TableOfContents.Indicator measures the active entry, like Base UI's Tabs indicator.
    '--active-entry-top',
    '--active-entry-height',
    // TableOfContents.Menu sets how far content has scrolled beneath its sticky bar (0 to 1).
    '--sticky-progress',
    // FileTree.Item sets its depth; FileTree.Root exposes the indentation guide image for overriding.
    '--file-tree-level',
    '--file-tree-guide',
    // Set on SideNavigation.Link when its content handles truncation.
    '--side-navigation-label-clamp',
    // Composer.Panel's distance from the frame's edge to the text, for hanging the panel by it.
    '--composer-text-inset',
    // Set by you on Composer.Panel to hang it out of its container.
    '--composer-hang',
    // Set by you on Composer.Panel or Footer: where the footer's control text sits in the frame.
    '--composer-footer-inset',
    // Internal: Composer.Prompt's `maxRows` prop sets it on the prompt's scroll area.
    '--composer-prompt-max-rows',
    // Internal: Message.Root's `time` as a CSS string and a status's width, for the text's room.
    '--message-time',
    '--message-status-room',
    // Internal: `useTouchPress` sets them on the pressed control.
    '--touch-press-scale',
    '--touch-press-scale-in',
    // Internal: ImageViewer's picture size, slot offset, flight ends (flight.ts) and zoom (gestures.ts).
    '--image-viewer-width',
    '--image-viewer-height',
    '--image-viewer-offset',
    '--image-viewer-from-transform',
    '--image-viewer-from-clip',
    '--image-viewer-zoom',
    // Internal: the controls' distance from the screen edges, outside the safe area.
    '--image-viewer-edge-block',
    '--image-viewer-edge-block-end',
    '--image-viewer-edge-inline',
    // Base UI's ScrollArea.Viewport (and the static behavior): the distance (px) to each end of its
    // content, for the scroll area's and Ticker.Detail's fades.
    '--scroll-area-overflow-x-start',
    '--scroll-area-overflow-x-end',
    '--scroll-area-overflow-y-start',
    '--scroll-area-overflow-y-end',
    // Internal: SearchableDropdown.Popup's kept size while filtering.
    '--searchable-dropdown-popup-block-size',
    '--searchable-dropdown-popup-inline-size',
    // Internal: the icon color and the action fills Notice.Root sets per `semantic`.
    '--notice-icon',
    '--notice-hover',
    '--notice-active',
    // Internal: the glint's direction, -1 in right-to-left.
    '--notice-direction',
    // Internal: Button's fills, set per hierarchy and semantic.
    '--button-fill',
    '--button-fill-hover',
    '--button-fill-active',
    // Internal: the color TextReveal.Root's loop gives text whose letters fade in.
    '--text-reveal-color',
    // Internal: IconButton's fills, set per hierarchy.
    '--icon-button-fill',
    '--icon-button-fill-hover',
    '--icon-button-fill-active',
    '--code-snippet-copy-clearance',
    // Internal: the inline direction of ScrollArea.Viewport's `fade`.
    '--scroll-area-fade-x-direction',
    // Internal: the native scroll fade size on each axis and the fraction at each edge.
    '--scroller-fade-x',
    '--scroller-fade-y',
    '--scroller-fade-x-start',
    '--scroller-fade-x-end',
    '--scroller-fade-y-start',
    '--scroller-fade-y-end',
    '--scroller-fade-left',
    '--scroller-fade-right',
    // Internal: Table.Cell's and Table.HeaderCell's `measure` prop, in `ch`.
    '--table-cell-measure',
  ],
});

export default {
  ...strictConfig,
  rules: {
    ...strictConfig.rules,
    // The build's autoprefixer adds these prefixes for the package's browserslist.
    'property-no-vendor-prefix': true,
  },
};
