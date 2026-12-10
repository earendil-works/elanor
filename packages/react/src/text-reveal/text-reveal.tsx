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
   * Whether all of the text arrived. Once it has, the reveal ends when the last letter shows,
   * and `TextReveal.useRevealing` turns `false`.
   */
  readonly complete: boolean;
  /**
   * Where the reveal starts. With `now`, the text there when the Root mounts shows at once and
   * only what arrives after it comes in, so a conversation opened again shows as it was. With
   * `start`, all of it comes in. Read once, when the reveal starts: a handle whose reveal started
   * goes on where it was.
   * @default 'now'
   */
  readonly from?: TextRevealFrom | undefined;
  /**
   * Keeps the reveal's state outside the Root, from `TextReveal.createHandle()`, so a Root
   * mounted again, such as a row scrolled back into view, goes on where it was. Without one, the
   * reveal starts again with each mount.
   */
  readonly handle?: TextRevealHandle | undefined;
}

/**
 * Brings in text as it arrives, such as an agent's answer as it streams: letter by letter at an
 * even pace, each letter fading in, however the stream delivers it. Renders a `div` with
 * `data-revealing` while it reveals.
 *
 * Render the text inside it as it arrives. React renders it only when text arrives: the reveal
 * paints over what React rendered, with the CSS Custom Highlight API, and never renders. It reads
 * the reveal contract from the markup: `data-reveal="whole"`, `"with-next"` and `"hold"`, and
 * `data-state` on drawings.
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
 * Whether `handle`'s text is still coming in, for what follows the text, such as an answer's
 * footer that waits for its last letter: `true` until its reveal ends, also while no Root shows
 * it, and in HTML rendered on the server.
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
