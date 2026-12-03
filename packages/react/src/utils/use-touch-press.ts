import {useEffect, useRef, useState, type PointerEvent} from 'react';

import {durationMs, lengthPx} from './css.ts';

const PRESSABLE = 'button, a[href], [role="button"]';

/** The box that draws the visible fill: the element itself, or its `::before`. */
export type TouchPressFill = 'root' | '::before';

export interface TouchPressOptions {
  readonly fill: TouchPressFill;
}

/**
 * The computed width: the border box (the fills set `box-sizing: border-box`), unlike
 * `offsetWidth` not rounded, and unlike `getBoundingClientRect` not scaled, so a press during the
 * release doesn't compound.
 */
function fillWidth(element: Element, style: CSSStyleDeclaration, fill: TouchPressFill): number {
  return Number.parseFloat((fill === 'root' ? style : getComputedStyle(element, fill)).width);
}

/** The scale that moves the fill's edges by `travel` at each side: out, or in where negative. */
function pressScale(width: number, travel: number): number {
  const scale = (width + 2 * travel) / width;
  return Number.isFinite(scale) && width > 0 ? scale : 1;
}

/**
 * `:read-write` matches editable text only. iOS cancels a long press (caret, selection, Paste menu)
 * on an element that changes under the finger.
 */
function holdsFocusedText(element: Element): boolean {
  const focused = document.activeElement;
  return focused !== null && element.contains(focused) && focused.matches(':read-write');
}

const scrollable = (overflow: string) => overflow === 'auto' || overflow === 'scroll';

/**
 * iOS doesn't scroll content whose style changes as the touch starts. Only `auto` and `scroll`
 * overflow count, down or sideways: `hidden` and `clip` cut content without scrolling it.
 */
function scrollsWithin(target: Element, element: Element): boolean {
  for (let at: Element | null = target; at && at !== element; at = at.parentElement) {
    // One pixel of rounding between the two sizes isn't scrolling.
    const tall = at.scrollHeight > at.clientHeight + 1;
    const wide = at.scrollWidth > at.clientWidth + 1;
    if (!tall && !wide) continue;
    const {overflowX, overflowY} = getComputedStyle(at);
    if ((tall && scrollable(overflowY)) || (wide && scrollable(overflowX))) return true;
  }
  return false;
}

/**
 * Whether a finger is on the element, for at least `semantic.duration.press` so a quick tap shows.
 * Spread `onPointerDown` on it. Ignores mouse and pen, presses React bubbles in from a portal,
 * presses on a nested button or link or on content that scrolls, and presses while text in the
 * element has the focus. A press on a nested button or link also clears the scales below, so the
 * element doesn't grow while that control's menu is open. Only the pressing finger ends a press; a
 * new press replaces it.
 *
 * Each press sets `--touch-press-scale`, which widens `fill` by `semantic.dimension.travel.press`
 * at each side, and `--touch-press-scale-in`, which narrows it by as much. Under
 * `@media (pointer: coarse)`, give the root `scale: var(--semantic-number-scale-rest)` with
 * `movement.release`, and, inside `:where()`, the pressed, enabled root
 * `scale: var(--touch-press-scale)` (or `-in`) with `movement.press`. Use `scale`, not
 * `transform`, so a transform of yours stays.
 */
export function useTouchPress({fill}: TouchPressOptions) {
  const [touchPressed, setTouchPressed] = useState(false);
  /** Removes the press's listeners and clears its timer; leaves `touchPressed` as it is. */
  const stop = useRef<() => void>(undefined);
  // Reset the state too: `<Activity>` keeps it when it hides a subtree mid-press.
  useEffect(
    () => () => {
      stop.current?.();
      stop.current = undefined;
      setTouchPressed(false);
    },
    [],
  );

  function onPointerDown(event: PointerEvent<HTMLElement>): void {
    // SAFETY: pointer events target elements, never text nodes.
    const target = event.target as Element;
    const element = event.currentTarget;
    if (event.pointerType !== 'touch' || !element.contains(target)) return;
    if (target.closest(PRESSABLE) !== element.closest(PRESSABLE)) {
      // A nested control's press: clear the last press's scale, so a menu it opens here, such as a
      // chip's items in the bubble's menu, doesn't grow the element.
      stop.current?.();
      stop.current = undefined;
      setTouchPressed(false);
      element.style.removeProperty('--touch-press-scale');
      element.style.removeProperty('--touch-press-scale-in');
      return;
    }
    if (holdsFocusedText(element) || scrollsWithin(target, element)) return;
    stop.current?.();
    const pointer = event.pointerId;
    const down = performance.now();
    const style = getComputedStyle(element);
    const duration = durationMs(style.getPropertyValue('--semantic-duration-press'));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const release = (up: globalThis.PointerEvent) => {
      if (up.pointerId !== pointer) return;
      unlisten();
      timer = setTimeout(
        () => {
          stop.current = undefined;
          setTouchPressed(false);
        },
        Math.max(0, duration - (performance.now() - down)),
      );
    };
    const unlisten = () => {
      window.removeEventListener('pointerup', release, {capture: true});
      window.removeEventListener('pointercancel', release, {capture: true});
    };
    stop.current = () => {
      unlisten();
      clearTimeout(timer);
    };
    // Captured, so a `stopPropagation()` elsewhere doesn't hide the release.
    window.addEventListener('pointerup', release, {capture: true});
    window.addEventListener('pointercancel', release, {capture: true});
    const width = fillWidth(element, style, fill);
    // Read from the element, so a subtree can set it to 0.
    const travel = lengthPx(style.getPropertyValue('--semantic-dimension-travel-press'), style);
    element.style.setProperty('--touch-press-scale', String(pressScale(width, travel)));
    element.style.setProperty('--touch-press-scale-in', String(pressScale(width, -travel)));
    setTouchPressed(true);
  }

  return {touchPressed, onPointerDown};
}
