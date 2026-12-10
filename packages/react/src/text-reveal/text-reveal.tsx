import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore} from 'react';

import {createHandle, stateOf, type TextRevealHandle} from './handle.ts';
import {Revealer, type TextRevealFrom} from './revealer.ts';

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
  const [own] = useState(createHandle);
  const kept = handle ?? own;
  const root = useRef<HTMLDivElement>(null);
  const revealer = useRef<Revealer>(undefined);
  // Reads `from` and `complete` as they are when a reveal starts, without restarting it.
  const reveal = useEffectEvent(
    (element: HTMLElement) => new Revealer(element, kept, from, complete),
  );

  // Before the browser paints: text that arrives is hidden in the frame React adds it.
  useLayoutEffect(() => {
    if (!root.current || stateOf(kept).done) return undefined;
    const running = reveal(root.current);
    revealer.current = running;
    return () => {
      running.stop();
      revealer.current = undefined;
    };
  }, [kept]);

  useLayoutEffect(() => revealer.current?.complete(complete), [complete]);

  return useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, root],
    props: mergeProps<'div'>({className: styles.root}, props),
  });
}

/**
 * Whether `handle`'s text is still coming in, for what follows the text, such as an answer's
 * footer that waits for its last letter. `false` before its Root mounts and once all of the text
 * shows; with reduced motion, until the text is complete.
 */
export function useRevealing(handle: TextRevealHandle): boolean {
  const state = stateOf(handle);
  return useSyncExternalStore(state.subscribe, state.isRevealing, notRevealing);
}

const notRevealing = () => false;
