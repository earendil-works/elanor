import type {Behavior} from '../utils/enhance.ts';

// How long `data-scrolling` stays after the last scroll, when a scroll counts as ended, and the
// smallest thumb, as in the React scroll area.
const scrollingDuration = 500;
const scrollEndDelay = 100;
const minimumThumbSize = 16;
// Within this many pixels of an end, the viewport counts as at it, as in the React scroll area.
const edgeTolerance = 1;

type Orientation = 'vertical' | 'horizontal';

const orientations: readonly Orientation[] = ['vertical', 'horizontal'];

// Base UI's distances (px) from the viewport to each end of its content, which `fade` reads.
const overflowVariables = {
  vertical: ['--scroll-area-overflow-y-start', '--scroll-area-overflow-y-end'],
  horizontal: ['--scroll-area-overflow-x-start', '--scroll-area-overflow-x-end'],
} as const;

let overflowVariablesRegistered = false;

/**
 * Registers the overflow distances as Base UI's viewport does, so they don't inherit: writing them
 * on every scroll then restyles the viewport, not all of its content. WebKit is left out, as in
 * Base UI, because `inherit` doesn't work there on a property that doesn't inherit.
 */
function registerOverflowVariables(): void {
  if (overflowVariablesRegistered) return;
  overflowVariablesRegistered = true;
  if (CSS.supports('-webkit-backdrop-filter: none') || !('registerProperty' in CSS)) return;
  for (const name of Object.values(overflowVariables).flat()) {
    try {
      CSS.registerProperty({name, syntax: '<length>', inherits: false, initialValue: '0px'});
    } catch {
      // Already registered, by Base UI's viewport or another copy of Elanor.
    }
  }
}

interface Axis {
  readonly orientation: Orientation;
  readonly scrollbar: HTMLElement;
  readonly thumb: HTMLElement;
  thumbSize: number;
  trackSize: number;
}

function partsOf(root: HTMLElement) {
  const viewport = root.firstElementChild;
  if (!(viewport instanceof HTMLElement)) {
    throw new Error('ScrollArea.StaticRoot needs a StaticViewport.');
  }
  const axes = (['vertical', 'horizontal'] as const).flatMap((orientation): Axis[] => {
    const scrollbar = root.querySelector(`:scope > [data-orientation="${orientation}"]`);
    const thumb = scrollbar?.firstElementChild;
    if (!(scrollbar instanceof HTMLElement) || !(thumb instanceof HTMLElement)) return [];
    return [{orientation, scrollbar, thumb, thumbSize: 0, trackSize: 0}];
  });
  const corner = root.querySelector<HTMLElement>(':scope > [data-elanor-scroll-area-corner]');
  return {viewport, axes, corner};
}

/**
 * Drives a server-rendered `ScrollArea.StaticRoot`'s scrollbars without React. Sets the React
 * parts' overflow attributes and, on the viewport, their `--scroll-area-overflow-*` distances, for
 * both axes whether or not they have a scrollbar, so `fade` works the same. Makes the viewport a
 * tab stop while it overflows, unless the markup sets its `tabindex`, which it keeps.
 */
export function createScrollArea(root: HTMLElement): Behavior {
  const {viewport, axes, corner} = partsOf(root);
  registerOverflowVariables();
  let scrollingTimer: ReturnType<typeof setTimeout> | undefined;
  let scrollEndTimer: ReturnType<typeof setTimeout> | undefined;
  // Only a person's scrolling shows `data-scrolling`, not scrolls the page makes itself.
  let readerScrolling = false;
  let drag: {axis: Axis; pointer: number; scroll: number} | null = null;

  const vertical = (orientation: Orientation): boolean => orientation === 'vertical';
  const rtl = (): boolean => getComputedStyle(viewport).direction === 'rtl';

  function maxScroll(orientation: Orientation): number {
    return vertical(orientation)
      ? viewport.scrollHeight - viewport.clientHeight
      : viewport.scrollWidth - viewport.clientWidth;
  }

  // How far the viewport has scrolled from its start; in right-to-left, `scrollLeft` is negative,
  // and Safari's elastic scrolling can go past either end.
  function scrolled(orientation: Orientation, max: number): number {
    const offset = vertical(orientation) ? viewport.scrollTop : Math.abs(viewport.scrollLeft);
    const clamped = Math.min(Math.max(offset, 0), max);
    if (clamped <= edgeTolerance) return 0;
    if (max - clamped <= edgeTolerance) return max;
    return clamped;
  }

  function toggle(name: string, on: boolean, elements: HTMLElement[]): void {
    for (const element of elements) element.toggleAttribute(name, on);
  }

  function overflowAttributes(orientation: Orientation): [string, string, string] {
    const letter = vertical(orientation) ? 'y' : 'x';
    return [
      `data-has-overflow-${letter}`,
      `data-overflow-${letter}-start`,
      `data-overflow-${letter}-end`,
    ];
  }

  // The parts that show an axis's overflow attributes: its scrollbar only if it has one.
  function overflowParts(orientation: Orientation): HTMLElement[] {
    const scrollbar = axes.find((axis) => axis.orientation === orientation)?.scrollbar;
    return scrollbar ? [root, viewport, scrollbar] : [root, viewport];
  }

  function updateOverflow(orientation: Orientation, max: number, fromStart: number): void {
    const [hasOverflow, overflowStart, overflowEnd] = overflowAttributes(orientation);
    const parts = overflowParts(orientation);
    toggle(hasOverflow, max > 0, parts);
    toggle(overflowStart, fromStart > 0, parts);
    toggle(overflowEnd, fromStart < max, parts);
    const [startVariable, endVariable] = overflowVariables[orientation];
    viewport.style.setProperty(startVariable, `${fromStart}px`);
    viewport.style.setProperty(endVariable, `${max - fromStart}px`);
  }

  // Expects the scrollbar shown and the corner sized, so it measures the track the thumb moves in.
  function measureThumb(axis: Axis): void {
    const style = getComputedStyle(axis.scrollbar);
    const size = vertical(axis.orientation) ? viewport.clientHeight : viewport.clientWidth;
    const scrollSize = vertical(axis.orientation) ? viewport.scrollHeight : viewport.scrollWidth;
    axis.trackSize = vertical(axis.orientation)
      ? axis.scrollbar.clientHeight -
        Number.parseFloat(style.paddingTop) -
        Number.parseFloat(style.paddingBottom)
      : axis.scrollbar.clientWidth -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight);
    axis.thumbSize = Math.max(minimumThumbSize, (axis.trackSize * size) / scrollSize);
  }

  function updateThumb(axis: Axis, max: number, fromStart: number, rightToLeft: boolean): void {
    const room = axis.trackSize - axis.thumbSize;
    const progress = fromStart / max;
    if (vertical(axis.orientation)) {
      axis.scrollbar.style.setProperty('--scroll-area-thumb-height', `${axis.thumbSize}px`);
      axis.thumb.style.transform = `translate3d(0, ${room * progress}px, 0)`;
    } else {
      axis.scrollbar.style.setProperty('--scroll-area-thumb-width', `${axis.thumbSize}px`);
      // In right-to-left, the thumb already starts at the right and moves left.
      const offset = rightToLeft ? -room * progress : room * progress;
      axis.thumb.style.transform = `translate3d(${offset}px, 0, 0)`;
    }
  }

  // Reads before it writes where it can, so a scroll lays out and restyles the page once. Only the
  // scrollbars' display and the corner's size come before measuring the tracks.
  function update(): void {
    const max = {vertical: maxScroll('vertical'), horizontal: maxScroll('horizontal')};
    const fromStart = {
      vertical: scrolled('vertical', max.vertical),
      horizontal: scrolled('horizontal', max.horizontal),
    };
    const rightToLeft = rtl();
    const shownAxes = axes.filter((axis) => max[axis.orientation] > 0);
    for (const axis of axes) {
      axis.scrollbar.style.display = shownAxes.includes(axis) ? '' : 'none';
    }
    const both = axes.length === 2 && shownAxes.length === 2;
    const verticalBar = axes.find((axis) => vertical(axis.orientation))?.scrollbar;
    const horizontalBar = axes.find((axis) => !vertical(axis.orientation))?.scrollbar;
    root.style.setProperty(
      '--scroll-area-corner-width',
      `${both ? verticalBar?.offsetWidth : 0}px`,
    );
    root.style.setProperty(
      '--scroll-area-corner-height',
      `${both ? horizontalBar?.offsetHeight : 0}px`,
    );
    for (const axis of shownAxes) measureThumb(axis);
    if (corner) corner.style.display = both ? '' : 'none';
    for (const orientation of orientations) {
      updateOverflow(orientation, max[orientation], fromStart[orientation]);
    }
    for (const axis of shownAxes) {
      updateThumb(axis, max[axis.orientation], fromStart[axis.orientation], rightToLeft);
    }
    const overflowing = max.vertical > 0 || max.horizontal > 0;
    // A tabindex you set stays; otherwise the viewport is a tab stop only while it overflows.
    if (staticTabIndex === null && overflowing !== viewport.hasAttribute('tabindex')) {
      if (overflowing) viewport.setAttribute('tabindex', '0');
      else viewport.removeAttribute('tabindex');
    }
    if (region && overflowing !== isRegion) setRegion(region, overflowing);
  }

  // A named region is one only while its content overflows, as the React viewport.
  function setRegion(attributes: Record<string, string | null>, on: boolean): void {
    isRegion = on;
    for (const [name, value] of Object.entries(attributes)) {
      if (on && value !== null) viewport.setAttribute(name, value);
      else viewport.removeAttribute(name);
    }
  }

  function onReaderInput(): void {
    readerScrolling = true;
  }

  function onScroll(): void {
    update();
    clearTimeout(scrollEndTimer);
    scrollEndTimer = setTimeout(() => (readerScrolling = false), scrollEndDelay);
    if (!readerScrolling) return;
    const parts = [root, ...axes.flatMap((axis) => [axis.scrollbar, axis.thumb])];
    toggle('data-scrolling', true, parts);
    clearTimeout(scrollingTimer);
    scrollingTimer = setTimeout(() => toggle('data-scrolling', false, parts), scrollingDuration);
  }

  function scrollPerPixel(axis: Axis): number {
    return maxScroll(axis.orientation) / Math.max(axis.trackSize - axis.thumbSize, 1);
  }

  function axisOf(event: Event): Axis | undefined {
    return axes.find((axis) => axis.scrollbar === event.currentTarget);
  }

  function scrollTo(axis: Axis, value: number): void {
    if (vertical(axis.orientation)) viewport.scrollTop = value;
    else viewport.scrollLeft = value;
  }

  function onPointerDown(event: PointerEvent): void {
    const axis = axisOf(event);
    if (!axis || event.button !== 0) return;
    event.preventDefault();
    readerScrolling = true;
    if (event.target !== axis.thumb) {
      // Pressing the track centers the thumb on the pointer.
      const box = axis.scrollbar.getBoundingClientRect();
      const style = getComputedStyle(axis.scrollbar);
      const start = vertical(axis.orientation)
        ? box.top + Number.parseFloat(style.paddingTop)
        : box.left + Number.parseFloat(style.paddingLeft);
      const offset =
        (vertical(axis.orientation) ? event.clientY : event.clientX) - start - axis.thumbSize / 2;
      const room = axis.trackSize - axis.thumbSize;
      const distance = !vertical(axis.orientation) && rtl() ? -(room - offset) : offset;
      scrollTo(axis, distance * scrollPerPixel(axis));
    }
    drag = {
      axis,
      pointer: vertical(axis.orientation) ? event.clientY : event.clientX,
      scroll: vertical(axis.orientation) ? viewport.scrollTop : viewport.scrollLeft,
    };
    axis.scrollbar.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent): void {
    if (!drag) return;
    // A drag that pauses past the scroll-end delay is still a person's.
    readerScrolling = true;
    const pointer = vertical(drag.axis.orientation) ? event.clientY : event.clientX;
    scrollTo(drag.axis, drag.scroll + (pointer - drag.pointer) * scrollPerPixel(drag.axis));
  }

  function onPointerUp(event: PointerEvent): void {
    drag = null;
    const axis = axisOf(event);
    if (axis?.scrollbar.hasPointerCapture(event.pointerId)) {
      axis.scrollbar.releasePointerCapture(event.pointerId);
    }
  }

  function onPointerEnter(): void {
    for (const axis of axes) axis.scrollbar.toggleAttribute('data-hovering', true);
  }

  function onPointerLeave(): void {
    for (const axis of axes) axis.scrollbar.toggleAttribute('data-hovering', false);
  }

  // A resize updates in the next frame, once however many sizes changed: an update can change the
  // layout, such as a scrollbar's room, which within the observer's callback would make the
  // browser report a loop. Out of the page, nothing has a size to measure; once the root is back,
  // it updates again.
  let resizeFrame = 0;
  const resizeObserver = new ResizeObserver(() => {
    if (!root.isConnected || resizeFrame !== 0) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      if (root.isConnected) update();
    });
  });
  resizeObserver.observe(viewport);
  for (const child of viewport.children) resizeObserver.observe(child);

  const readerInputs = ['wheel', 'touchmove', 'pointermove', 'pointerenter', 'keydown'];
  for (const type of readerInputs) {
    viewport.addEventListener(type, onReaderInput, {passive: true});
  }
  viewport.addEventListener('scroll', onScroll, {passive: true});
  for (const axis of axes) {
    axis.scrollbar.addEventListener('pointerdown', onPointerDown);
    axis.scrollbar.addEventListener('pointermove', onPointerMove);
    axis.scrollbar.addEventListener('pointerup', onPointerUp);
    axis.scrollbar.addEventListener('pointercancel', onPointerUp);
  }
  root.addEventListener('pointerenter', onPointerEnter);
  root.addEventListener('pointerleave', onPointerLeave);
  const staticTabIndex = viewport.getAttribute('tabindex');
  const region =
    viewport.getAttribute('role') === 'region' &&
    (viewport.getAttribute('aria-label') || viewport.getAttribute('aria-labelledby'))
      ? {
          role: 'region',
          'aria-label': viewport.getAttribute('aria-label'),
          'aria-labelledby': viewport.getAttribute('aria-labelledby'),
        }
      : null;
  let isRegion = region !== null;
  viewport.toggleAttribute('data-native-scrollbar-hidden', true);
  update();

  return {
    destroy() {
      clearTimeout(scrollingTimer);
      clearTimeout(scrollEndTimer);
      cancelAnimationFrame(resizeFrame);
      resizeFrame = 0;
      resizeObserver.disconnect();
      for (const type of readerInputs) viewport.removeEventListener(type, onReaderInput);
      viewport.removeEventListener('scroll', onScroll);
      for (const axis of axes) {
        axis.scrollbar.removeEventListener('pointerdown', onPointerDown);
        axis.scrollbar.removeEventListener('pointermove', onPointerMove);
        axis.scrollbar.removeEventListener('pointerup', onPointerUp);
        axis.scrollbar.removeEventListener('pointercancel', onPointerUp);
      }
      root.removeEventListener('pointerenter', onPointerEnter);
      root.removeEventListener('pointerleave', onPointerLeave);
      // Back to the server-rendered markup, so the native scrollbars show alone and the behavior can
      // attach again.
      viewport.removeAttribute('data-native-scrollbar-hidden');
      if (staticTabIndex === null) viewport.removeAttribute('tabindex');
      else viewport.setAttribute('tabindex', staticTabIndex);
      if (region) setRegion(region, true);
      root.style.setProperty('--scroll-area-corner-width', '0px');
      root.style.setProperty('--scroll-area-corner-height', '0px');
      if (corner) corner.style.display = 'none';
      toggle('data-scrolling', false, [root]);
      for (const orientation of orientations) {
        for (const name of overflowAttributes(orientation)) {
          toggle(name, false, overflowParts(orientation));
        }
        for (const name of overflowVariables[orientation]) viewport.style.removeProperty(name);
      }
      for (const axis of axes) {
        toggle('data-hovering', false, [axis.scrollbar]);
        toggle('data-scrolling', false, [axis.scrollbar, axis.thumb]);
        axis.scrollbar.style.display = 'none';
        axis.scrollbar.style.removeProperty('--scroll-area-thumb-height');
        axis.scrollbar.style.removeProperty('--scroll-area-thumb-width');
        axis.thumb.style.removeProperty('transform');
      }
    },
  };
}
