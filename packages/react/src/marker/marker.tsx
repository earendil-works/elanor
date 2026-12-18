import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {useEffect, useRef} from 'react';

import {announce, announcedWords} from '../announce/announce.ts';
import {useHydrating} from '../utils/use-hydrating.ts';

import styles from './marker.module.css';

export type MarkerPlacement = 'center' | 'start' | 'end';

export interface MarkerRootState {
  readonly placement: MarkerPlacement;
  readonly active: boolean;
}

export interface MarkerRootProps extends useRender.ComponentProps<'div', MarkerRootState> {
  /** Defaults to `center` between two lines. `start` and `end` align to an edge without lines. */
  readonly placement?: MarkerPlacement | undefined;
  /**
   * Pulses the label while an operation runs. Defaults to `false`. Keep the same `key` when
   * the operation ends so the marker announces completion.
   */
  readonly active?: boolean | undefined;
}

function labelWords(root: Element): string {
  return announcedWords(root.querySelector(`.${styles.label}`)?.textContent ?? '');
}

/**
 * A conversation event that needs no response. Renders a `div` without a role, with
 * `data-placement` and `data-active`. Announces the label on active mount and when `active`
 * changes, but not during hydration. Keep markers outside live regions.
 */
export function MarkerRoot({
  ref = null,
  render,
  placement = 'center',
  active = false,
  ...props
}: MarkerRootProps) {
  const root = useRef<HTMLDivElement>(null);
  const hydrating = useHydrating();
  const wasActive = useRef<boolean>(undefined);

  useEffect(() => {
    const previous = wasActive.current;
    wasActive.current = active;
    // Announce only a marker that mounts active after hydration, or a change of `active`.
    const news = previous === undefined ? active && !hydrating : active !== previous;
    if (news && root.current) announce(labelWords(root.current), root.current, 'polite');
  }, [active, hydrating]);

  return useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, root],
    state: {placement, active},
    props: mergeProps<'div'>({className: styles.root}, props),
  });
}

export interface MarkerLabelProps extends useRender.ComponentProps<'span'> {}

/**
 * One line of text with an optional leading icon. Long labels end in an ellipsis. Use a direct
 * `Link` child with `variant="inherit"` to truncate only the link. Renders a `span`.
 */
export function MarkerLabel({ref, render, ...props}: MarkerLabelProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>({className: styles.label}, props),
  });
}

export interface MarkerActionProps extends useRender.ComponentProps<'button'> {}

/**
 * Optional button after the label. Name the action with `aria-label`, such as "Cancel compaction".
 * If it removes the marker, move focus yourself. Renders a `button` with `type="button"`.
 * If you supply a button through `render`, set its `type` yourself.
 */
export function MarkerAction({ref, render, ...props}: MarkerActionProps) {
  return useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: mergeProps<'button'>(
      {
        // Only on the default element: even `type: undefined` overrides a `render` element's.
        ...(render === undefined && {type: 'button' as const}),
        className: styles.action,
      },
      props,
    ),
  });
}
