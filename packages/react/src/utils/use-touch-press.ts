import {useEffect, useRef, useState, type PointerEvent} from 'react';

const BUTTON = 'button, [role="button"]';

/** The box that draws the visible fill: the element itself, or its `::before`. */
export type TouchPressFill = 'root' | '::before';

export interface TouchPressOptions {
  readonly fill: TouchPressFill;
}

function pressDuration(style: CSSStyleDeclaration): number {
  // Minified CSS may write the token in seconds.
  const token = style.getPropertyValue('--semantic-duration-press').trim();
  return Number.parseFloat(token) * (token.endsWith('ms') ? 1 : 1000);
}

/** Read from the element, so a subtree can set it to 0. Other units and `calc()` count as 0. */
function travelPixels(style: CSSStyleDeclaration): number {
  const token = style.getPropertyValue('--semantic-dimension-travel-press').trim();
  const [, value, unit] = /^(-?\d*\.?\d+)(px|rem|em)$/.exec(token) ?? [];
  if (value === undefined) return 0;
  if (unit === 'px') return Number(value);
  const font =
    unit === 'rem' ? getComputedStyle(document.documentElement).fontSize : style.fontSize;
  return Number(value) * Number.parseFloat(font);
}

/**
 * The computed width: the border box (the fills set `box-sizing: border-box`), unlike
 * `offsetWidth` not rounded, and unlike `getBoundingClientRect` not scaled, so a press during the
 * release doesn't compound.
 */
function pressScale(element: Element, style: CSSStyleDeclaration, fill: TouchPressFill): number {
  const width = Number.parseFloat(
    (fill === 'root' ? style : getComputedStyle(element, fill)).width,
  );
  const scale = (width + 2 * travelPixels(style)) / width;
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

/** iOS doesn't scroll content whose style changes as the touch starts. */
function scrollsWithin(target: Element, element: Element): boolean {
  for (let at: Element | null = target; at && at !== element; at = at.parentElement) {
    // One pixel of rounding between the two heights isn't scrolling.
    if (at.scrollHeight > at.clientHeight + 1 && getComputedStyle(at).overflowY !== 'visible') {
      return true;
    }
  }
  return false;
}

/**
 * Whether a finger is on the element, for at least `semantic.duration.press` so a quick tap shows.
 * Spread `onPointerDown` on it. Ignores mouse and pen, presses React bubbles in from a portal,
 * presses on a nested button or on content that scrolls, and presses while text in the element
 * has the focus. Only the pressing finger ends a press; a new press replaces it.
 *
 * Each press sets `--touch-press-scale` on the element: the scale that widens `fill` by
 * `semantic.dimension.travel.press` at each side. Under `@media (pointer: coarse)`, give the root
 * `scale: var(--semantic-number-scale-rest)` with `movement.release`, and, inside `:where()`, the
 * pressed, enabled root `scale: var(--touch-press-scale)` with `movement.press`. Use `scale`, not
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
    if (
      event.pointerType !== 'touch' ||
      !element.contains(target) ||
      target.closest(BUTTON) !== element.closest(BUTTON) ||
      holdsFocusedText(element) ||
      scrollsWithin(target, element)
    ) {
      return;
    }
    stop.current?.();
    const pointer = event.pointerId;
    const down = performance.now();
    const style = getComputedStyle(element);
    const duration = pressDuration(style);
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
    element.style.setProperty('--touch-press-scale', String(pressScale(element, style, fill)));
    setTouchPressed(true);
  }

  return {touchPressed, onPointerDown};
}
