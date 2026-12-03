import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {useEffect, useRef, useSyncExternalStore} from 'react';

import {announce} from '../announce/announce.ts';

import styles from './marker.module.css';

export type MarkerPlacement = 'center' | 'start' | 'end';

export interface MarkerRootState {
  readonly placement: MarkerPlacement;
  readonly active: boolean;
}

export interface MarkerRootProps extends useRender.ComponentProps<'div', MarkerRootState> {
  /**
   * `center` puts the Label between two rules, for a change to the model's context or a branch.
   * `start` and `end` put it at that edge without rules, for a change to a turn's course, such as
   * "Stopped".
   */
  readonly placement?: MarkerPlacement | undefined;
  /**
   * Whether what the Label says is still going on, such as "Compacting context…". The Label
   * breathes while it is. Set it to `false` on the same marker when it's over, with the Label's new
   * words.
   */
  readonly active?: boolean | undefined;
}

function subscribeToNothing(): () => void {
  return () => {};
}

function labelWords(root: Element): string {
  const label = root.querySelector(`.${styles.label}`);
  return (label?.textContent ?? '')
    .trim()
    .replace(/(?:…|\.\.\.)$/u, '')
    .trimEnd();
}

/**
 * A point where something happened to the conversation, not in it, such as "Context compacted".
 * Holds a `Marker.Label` and, while `active`, an optional `Marker.Action`. Renders a `div` without
 * a role, with `data-placement` and `data-active`. Screen readers read its words as text.
 *
 * Marker announces the Label's words politely, without a trailing "…": when it mounts active, and
 * when `active` changes. It says nothing when it mounts inactive or while the page hydrates, when
 * only its words change, or when it unmounts. Keep one element, with the same `key`, from
 * "Compacting context…" to "Context compacted", or the end isn't announced. Don't put markers in a
 * live region, such as a `role="log"`: they would be read twice.
 */
export function MarkerRoot({
  ref = null,
  render,
  placement = 'center',
  active = false,
  ...props
}: MarkerRootProps) {
  const root = useRef<HTMLDivElement>(null);
  // True while hydrating (the server snapshot): a page that opens on a running marker stays silent.
  const hydrating = useSyncExternalStore(
    subscribeToNothing,
    () => false,
    () => true,
  );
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
 * The words, with an icon before them, on one line that ends in an ellipsis when it's too long.
 * Breathes while the Root is `active`. Name another conversation with a
 * [Link](/components/link/) with `variant="inherit"`: only the link is cut short. Wrap other names,
 * such as a model's, in `bdi`. Renders a `span`.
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
 * Something to do about what is still going on, such as "Cancel", after the Label and a dot. Never
 * breathes or shrinks. Name what it does with `aria-label`, such as "Cancel compaction". When it
 * removes the marker, move focus yourself, such as to your composer: Marker can't, as it's gone.
 * Renders a `button` with `type="button"`; with `render`, set `type="button"` on a `button` of
 * yours.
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
