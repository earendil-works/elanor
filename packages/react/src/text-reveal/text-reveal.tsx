import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {useEffectEvent, useLayoutEffect, useRef, useState} from 'react';

import {useHydrating} from '../utils/use-hydrating.ts';
import {createHandle, stateOf, type TextRevealHandle} from './handle.ts';
import {highlightRegistry, Revealer, type TextRevealFrom} from './revealer.ts';

import styles from './text-reveal.module.css';

export type {TextRevealFrom} from './revealer.ts';

export interface TextRevealRootProps extends useRender.ComponentProps<'div'> {
  /**
   * Set to `true` when the stream ends. The reveal finishes after the last letter appears.
   */
  readonly complete: boolean;
  /**
   * `now` animates only text that arrives after mount. `start` animates all the text.
   * A handle with saved progress resumes at that position regardless of `from`.
   * @default 'now'
   */
  readonly from?: TextRevealFrom | undefined;
  /**
   * Pass a handle from `TextReveal.createHandle()` to resume after a remount.
   * Without one, each mount starts a new reveal.
   */
  readonly handle?: TextRevealHandle | undefined;
}

/**
 * Fades in streaming text letter by letter with the CSS Custom Highlight API. Append text as
 * it arrives. Renders a `div` with `data-revealing` during the reveal. For custom markup, use
 * `data-reveal="whole"`, `"with-next"`, or `"hold"` and `data-state` for loading content.
 */
export function TextRevealRoot({
  ref = null,
  render,
  complete,
  from = 'now',
  handle,
  ...props
}: TextRevealRootProps) {
  const own = useRef<TextRevealHandle>(undefined);
  const kept = handle ?? (own.current ??= createHandle());
  const root = useRef<HTMLDivElement>(null);
  const revealer = useRef<Revealer>(undefined);
  // Reads `from` and `complete` as they are when a reveal starts, without restarting it.
  const reveal = useEffectEvent(
    (element: HTMLElement, highlights: HighlightRegistry) =>
      new Revealer(element, highlights, kept, from, complete),
  );

  // Before the browser paints: text that arrives is hidden in the frame React adds it.
  useLayoutEffect(() => {
    const highlights = highlightRegistry();
    if (!root.current || !highlights || stateOf(kept).done) return undefined;
    const running = reveal(root.current, highlights);
    revealer.current = running;
    return () => {
      running.stop();
      revealer.current = undefined;
    };
  }, [kept]);

  useLayoutEffect(() => {
    if (revealer.current) revealer.current.complete(complete);
    // Without highlights, the text shows as it arrives: its reveal ends once it's complete.
    else if (complete && !highlightRegistry()) stateOf(kept).finish();
  }, [complete, kept]);

  return useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, root],
    props: mergeProps<'div'>({className: styles.root}, props),
  });
}

/**
 * Returns `true` until the stream ends and the last letter appears, even across unmounts.
 * With `revealed: true`, returns `false` from the first render, including on the server.
 */
export function useRevealing(handle: TextRevealHandle): boolean {
  const state = stateOf(handle);
  // While hydrating, as the server rendered: the handle may have changed since, such as a Root
  // that ended its reveal before this boundary hydrated. The layout effect catches up.
  const hydrating = useHydrating();
  const [revealing, setRevealing] = useState(() =>
    hydrating ? state.revealingAtFirst : state.revealing,
  );
  // In a layout effect, so a reveal that ends as its Root mounts, such as a text there before,
  // renders what follows it before the page paints. `useSyncExternalStore` subscribes after the
  // paint, and would show such a footer a frame late.
  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- The Root's layout effect may have ended the reveal before this one subscribed.
    setRevealing(state.revealing);
    return state.subscribe(() => setRevealing(state.revealing));
  }, [state]);
  return revealing;
}
