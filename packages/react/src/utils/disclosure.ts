import {useLayoutEffect, useRef, type FocusEvent, type RefObject} from 'react';
import {flushSync} from 'react-dom';

import {durationMs} from './css.ts';

/** A press in progress: the heights it moves between, and the anchor's place on screen. */
interface Move {
  readonly from: number;
  readonly to: number;
  /** The anchor's top on screen, kept while it closes; `undefined` while it opens. */
  readonly anchorTop: number | undefined;
}

/**
 * Opens or closes `element` between two heights in px: call the returned `start(from, to)`, then
 * change `open`. `max-block-size` moves with `semantic.transition.movement.disclosure`, read from
 * the element's computed style, so it's instant when a person prefers reduced motion. While it
 * closes, the page follows `anchor`, such as the Show less button, so it stays under the pointer.
 * A change of `open` without `start` doesn't move.
 */
export function useDisclosure(
  element: RefObject<HTMLElement | null>,
  anchor: RefObject<HTMLElement | null>,
  open: boolean,
): (from: number, to: number) => void {
  const move = useRef<Move>(undefined);

  useLayoutEffect(() => {
    const target = element.current;
    const button = anchor.current;
    const started = move.current;
    move.current = undefined;
    if (!target || !button || !started) return undefined;
    const style = getComputedStyle(target);
    const animation = target.animate(
      {maxBlockSize: [`${started.from}px`, `${started.to}px`]},
      {
        duration: durationMs(
          style.getPropertyValue('--semantic-transition-movement-disclosure-duration'),
        ),
        easing: style.getPropertyValue('--semantic-transition-movement-disclosure-timing-function'),
      },
    );
    let frame = 0;
    const {anchorTop} = started;
    if (anchorTop !== undefined) {
      const scroller = scrollContainer(button);
      // Every frame of the movement, so the anchor stays under the pointer as it closes.
      const follow = () => {
        // Instant even where the page sets smooth scrolling.
        scroller.scrollBy({
          top: button.getBoundingClientRect().top - anchorTop,
          behavior: 'instant',
        });
        if (animation.playState === 'running') frame = requestAnimationFrame(follow);
      };
      follow();
    }
    return () => {
      cancelAnimationFrame(frame);
      animation.cancel();
    };
  }, [element, anchor, open]);

  return (from, to) => {
    move.current = {
      from,
      to,
      anchorTop: to < from ? anchor.current?.getBoundingClientRect().top : undefined,
    };
  };
}

/**
 * Opens a cut element when the focus moves to something past its cut, which would stay invisible,
 * and scrolls that into view. Call it from the cut element's `onFocus` while it's cut. It opens at
 * once, without the movement.
 */
export function revealFocusPastCut(event: FocusEvent<HTMLElement>, expand: () => void): void {
  const focused = event.target;
  if (
    focused.getBoundingClientRect().bottom <= event.currentTarget.getBoundingClientRect().bottom
  ) {
    return;
  }
  // Synchronously, so the element can scroll into view: the browser didn't scroll to it while it
  // was clipped.
  flushSync(expand);
  focused.scrollIntoView({block: 'nearest'});
}

/** The nearest ancestor a person can scroll, or the page. */
function scrollContainer(element: Element): Element {
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (at.scrollHeight <= at.clientHeight) continue;
    const {overflowY} = getComputedStyle(at);
    if (overflowY === 'auto' || overflowY === 'scroll') return at;
  }
  return document.scrollingElement ?? document.documentElement;
}
