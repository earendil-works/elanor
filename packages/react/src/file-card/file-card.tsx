import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {useId, useLayoutEffect, useRef, useState, type PointerEvent} from 'react';

import * as Tooltip from '../tooltip/index.ts';
import {
  FileCardContext,
  useFileCardContext,
  type FileCardContextValue,
  type FileCardRootState,
  type FileCardStatus,
} from './context.ts';

import styles from './file-card.module.css';

/** Base UI's hover delay for a tooltip, as on FileTree's cut-off names. */
const TOOLTIP_DELAY_MS = 600;

let tooltipTimer = 0;

/** One pointer rests on one title at a time, so every title shares the timer. */
function scheduleTooltip(open: () => void): void {
  window.clearTimeout(tooltipTimer);
  tooltipTimer = window.setTimeout(open, TOOLTIP_DELAY_MS);
}

function cancelTooltip(): void {
  window.clearTimeout(tooltipTimer);
}

export interface FileCardRootProps extends useRender.ComponentProps<'article', FileCardRootState> {
  /**
   * `loading` shows a placeholder. `loaded` shows the content. `error` shows `Media`'s `errorLabel`.
   */
  readonly status?: FileCardStatus | undefined;
  /** Controls whether the preview shows all content that exceeds the height limit. */
  readonly expanded?: boolean | undefined;
  /** Starts the preview at full height. */
  readonly defaultExpanded?: boolean | undefined;
  /** Receives the next state after a button press or focus beyond the visible preview. */
  readonly onExpandedChange?: ((expanded: boolean) => void) | undefined;
}

/**
 * An `article` named by `FileCard.Title`. Renders `data-status`, `data-overflowing`, and
 * `data-expanded`, plus `aria-busy` while loading. Without `FileCard.Media`, the width stops
 * at `semantic.dimension.size.maxWidth.content.small`. With it, the card fills its container.
 */
export function FileCardRoot({
  ref,
  render,
  status = 'loaded',
  expanded: expandedProp,
  defaultExpanded = false,
  onExpandedChange,
  ...props
}: FileCardRootProps) {
  const titleId = useId();
  const [ownTitleId, setTitleId] = useState<string>();
  const [ownExpanded, setOwnExpanded] = useState(defaultExpanded);
  const [overflows, setOverflowing] = useState(false);
  // Only loaded content overflows, and the media expands only while it overflows.
  const overflowing = overflows && status === 'loaded';
  const expanded = overflowing && (expandedProp ?? ownExpanded);
  const state = {status, overflowing, expanded};
  const context: FileCardContextValue = {
    state,
    actions: {
      setExpanded: (next) => {
        setOwnExpanded(next);
        onExpandedChange?.(next);
      },
      setOverflowing,
      setTitleId,
    },
    meta: {titleId},
  };

  const element = useRender({
    defaultTagName: 'article',
    render,
    ref,
    state,
    props: mergeProps<'article'>(
      {
        className: styles.root,
        'aria-labelledby': ownTitleId ?? titleId,
        'aria-busy': status === 'loading' || undefined,
      },
      props,
    ),
  });
  return <FileCardContext value={context}>{element}</FileCardContext>;
}

export interface FileCardIconProps extends useRender.ComponentProps<'span'> {}

/**
 * The icon of the file type, such as a page for an HTML file, `semantic.dimension.size.icon` in
 * `semantic.color.icon.secondary`. Hidden from assistive technology. Renders a `span`.
 */
export function FileCardIcon({ref, render, ...props}: FileCardIconProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>({className: styles.icon, 'aria-hidden': true}, props),
  });
}

export interface FileCardTitleProps extends useRender.ComponentProps<'span'> {}

/**
 * Names the card. Renders a single-line `span` with a hover tooltip for truncated names.
 * To open the file, render a link or a `button` with `type="button"`. Its target covers the
 * header, or the whole card on touch screens, except for other links and buttons.
 */
export function FileCardTitle({ref = null, render, id, ...props}: FileCardTitleProps) {
  const {actions, meta} = useFileCardContext('FileCard.Title');
  const {setTitleId} = actions;
  const title = useRef<HTMLElement>(null);
  // Undefined until a pointer first rests on a truncated title; the Tooltip mounts then.
  const [tooltip, setTooltip] = useState<{readonly open: boolean; readonly text: string}>();

  // Root's `aria-labelledby` follows a Title's own `id`.
  useLayoutEffect(() => {
    if (id === undefined) return undefined;
    setTitleId(id);
    return () => setTitleId(undefined);
  }, [id, setTitleId]);

  const close = () => setTooltip((shown) => (shown?.open ? {...shown, open: false} : shown));
  const show = (event: PointerEvent<HTMLElement>) => {
    const element = event.currentTarget;
    // Measured now rather than observed, so a card costs nothing until a pointer arrives.
    if (event.pointerType === 'touch' || element.scrollWidth <= element.clientWidth) return;
    const text = element.textContent;
    scheduleTooltip(() => setTooltip({open: true, text}));
  };
  const hide = () => {
    cancelTooltip();
    close();
  };

  const element = useRender({
    defaultTagName: 'span',
    render,
    ref: [ref, title],
    props: mergeProps<'span'>(
      {
        className: styles.title,
        id: id ?? meta.titleId,
        onPointerEnter: show,
        onPointerLeave: hide,
        onPointerDown: hide,
      },
      props,
    ),
  });
  return (
    <>
      {element}
      {tooltip === undefined ? null : (
        <Tooltip.Root
          open={tooltip.open}
          onOpenChange={(open) => {
            if (!open) close();
          }}
        >
          <Tooltip.Portal>
            <Tooltip.Positioner anchor={title} side="top" align="start">
              {/* Visual only: the title holds the whole name for assistive technology. */}
              <Tooltip.Popup aria-hidden>{tooltip.text}</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      )}
    </>
  );
}

export interface FileCardDescriptionProps extends useRender.ComponentProps<'span'> {}

/**
 * The file type with its size or its version, such as "PDF · 1.2 MB", beside the Title in
 * `semantic.color.text.secondary`. It keeps its width while the Title truncates. Renders a
 * `span`.
 */
export function FileCardDescription({ref, render, ...props}: FileCardDescriptionProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>({className: styles.description}, props),
  });
}

export interface FileCardActionsProps extends useRender.ComponentProps<'div'> {}

/**
 * A `div` for buttons at the end of the header, outside the title's press target.
 * Use `IconButton` with `density="default"` and `hierarchy="tertiary"`.
 */
export function FileCardActions({ref, render, ...props}: FileCardActionsProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.actions}, props),
  });
}
