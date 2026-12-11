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

// Every scroll area on the page shares one observer and one frame. The observer reports sizes
// after the browser has laid the page out, so nothing reads the layout while it's out of date. The
// frame first reads where every scrolled area is, then writes what every area changed, before the
// browser lays the page out again.
interface FrameWork {
  readonly read: () => void;
  readonly write: () => void;
}

const sizeHandlers = new Map<Element, (entry: ResizeObserverEntry) => void>();
const pendingWork = new Set<FrameWork>();
let frame = 0;
let sizes: ResizeObserver | undefined;

function observeSize(
  element: Element,
  box: ResizeObserverBoxOptions,
  handler: (entry: ResizeObserverEntry) => void,
): void {
  sizes ??= new ResizeObserver((entries) => {
    for (const entry of entries) sizeHandlers.get(entry.target)?.(entry);
  });
  sizeHandlers.set(element, handler);
  sizes.observe(element, {box});
}

function unobserveSize(element: Element): void {
  sizeHandlers.delete(element);
  sizes?.unobserve(element);
}

function scheduleFrame(work: FrameWork): void {
  pendingWork.add(work);
  if (frame !== 0) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const scheduled = [...pendingWork];
    pendingWork.clear();
    for (const {read} of scheduled) read();
    for (const {write} of scheduled) write();
  });
}

/** A length as the page serializes it back, so an unchanged one compares equal. */
const px = (value: number): string => `${Math.round(value * 100) / 100}px`;

/** Sets or removes `name` on each of `elements`, touching only those it changes. */
function toggle(name: string, on: boolean, elements: readonly HTMLElement[]): void {
  for (const element of elements) {
    if (element.hasAttribute(name) !== on) element.toggleAttribute(name, on);
  }
}

/** Sets an inline style property, or removes it for `''`, only when it changes. */
function setStyle(element: HTMLElement, name: string, value: string): void {
  if (element.style.getPropertyValue(name) === value) return;
  if (value === '') element.style.removeProperty(name);
  else element.style.setProperty(name, value);
}

interface Axis {
  readonly orientation: Orientation;
  readonly scrollbar: HTMLElement;
  readonly thumb: HTMLElement;
  /** The scrollbar's thickness, and its track's length with no corner, as last observed. */
  thickness: number;
  trackWithoutCorner: number;
  /** What the last write drew. */
  track: number;
  thumbSize: number;
}

function partsOf(root: HTMLElement) {
  const viewport = root.firstElementChild;
  if (!(viewport instanceof HTMLElement)) {
    throw new Error('ScrollArea.StaticRoot needs a StaticViewport.');
  }
  const content = viewport.firstElementChild;
  const axes = orientations.flatMap((orientation): Axis[] => {
    const scrollbar = root.querySelector(`:scope > [data-orientation="${orientation}"]`);
    const thumb = scrollbar?.firstElementChild;
    if (!(scrollbar instanceof HTMLElement) || !(thumb instanceof HTMLElement)) return [];
    return [
      {orientation, scrollbar, thumb, thickness: 0, trackWithoutCorner: 0, track: 0, thumbSize: 0},
    ];
  });
  const corner = root.querySelector<HTMLElement>(':scope > [data-elanor-scroll-area-corner]');
  return {viewport, content, axes, corner};
}

const vertical = (orientation: Orientation): boolean => orientation === 'vertical';

function overflowAttributes(orientation: Orientation): [string, string, string] {
  const letter = vertical(orientation) ? 'y' : 'x';
  return [
    `data-has-overflow-${letter}`,
    `data-overflow-${letter}-start`,
    `data-overflow-${letter}-end`,
  ];
}

interface ViewportAttributes {
  readonly role: string | null;
  readonly 'aria-label': string | null;
  readonly 'aria-labelledby': string | null;
  readonly tabindex: string | null;
}

/** No measurement yet (or no driver): leave the native viewport's attributes as supplied. */
function writeViewportAttributes(
  viewport: HTMLElement,
  attributes: ViewportAttributes,
  overflowing: boolean | null,
): void {
  const hideRegion =
    overflowing === false &&
    attributes.role === 'region' &&
    Boolean(attributes['aria-label'] || attributes['aria-labelledby']);
  for (const name of ['role', 'aria-label', 'aria-labelledby', 'tabindex'] as const) {
    const value =
      name === 'tabindex'
        ? (attributes.tabindex ?? (overflowing ? '0' : null))
        : hideRegion
          ? null
          : attributes[name];
    if (viewport.getAttribute(name) === value) continue;
    if (value === null) viewport.removeAttribute(name);
    else viewport.setAttribute(name, value);
  }
}

const viewportUpdates = new WeakMap<HTMLElement, (attributes: ViewportAttributes) => void>();

/** Changes the caller's attributes without measuring the viewport or restarting its driver. */
export function updateScrollAreaViewport(
  viewport: HTMLElement,
  attributes: ViewportAttributes,
): void {
  const update = viewportUpdates.get(viewport);
  if (update) update(attributes);
  else writeViewportAttributes(viewport, attributes, null);
}

function drive(root: HTMLElement): Behavior {
  // Without layout, as in a test's DOM, there's nothing to measure: the viewport scrolls natively.
  if (!('ResizeObserver' in globalThis)) return {destroy() {}};
  const {viewport, content, axes, corner} = partsOf(root);
  registerOverflowVariables();
  let scrollingTimer: ReturnType<typeof setTimeout> | undefined;
  let scrollEndTimer: ReturnType<typeof setTimeout> | undefined;
  // Only a person's scrolling shows `data-scrolling`, not scrolls the page makes itself.
  let readerScrolling = false;
  let drag: {axis: Axis; pointer: number; scroll: number} | null = null;
  // What the next frame shows: a person scrolling, the pointer over the area, a scroll to read.
  let showScrolling = false;
  let hovering = false;
  let scrolledSinceRead = false;

  // What the observer last reported, and where the viewport was scrolled to then or since.
  const room = {width: 0, height: 0};
  const reach = {width: 0, height: 0};
  const scrolledTo = {left: 0, top: 0};
  // From the `dir` attributes, which needs no styles, as Base UI takes it from `DirectionProvider`.
  const rightToLeft = (): boolean => viewport.matches(':dir(rtl)');
  // The corner the scrollbars' tracks were last laid out with.
  const cornerSize = {width: 0, height: 0};

  // How far the content reaches past the viewport. The viewport's own padding scrolls with the
  // content, so it counts on both sides. Fractions of a pixel don't scroll.
  function maxScroll(orientation: Orientation): number {
    const past = vertical(orientation) ? reach.height - room.height : reach.width - room.width;
    return past >= 1 ? Math.round(past) : 0;
  }

  // How far the viewport has scrolled from its start; in right-to-left, `scrollLeft` is negative,
  // and Safari's elastic scrolling can go past either end.
  function scrolled(orientation: Orientation, max: number): number {
    const offset = vertical(orientation) ? scrolledTo.top : Math.abs(scrolledTo.left);
    const clamped = Math.min(Math.max(offset, 0), max);
    if (clamped <= edgeTolerance) return 0;
    if (max - clamped <= edgeTolerance) return max;
    return clamped;
  }

  // The parts that show an axis's overflow attributes: its scrollbar only if it has one.
  function overflowParts(orientation: Orientation): HTMLElement[] {
    const scrollbar = axes.find((axis) => axis.orientation === orientation)?.scrollbar;
    return scrollbar ? [root, viewport, scrollbar] : [root, viewport];
  }

  function writeOverflow(orientation: Orientation, max: number, fromStart: number): void {
    const [hasOverflow, overflowStart, overflowEnd] = overflowAttributes(orientation);
    const parts = overflowParts(orientation);
    toggle(hasOverflow, max > 0, parts);
    toggle(overflowStart, fromStart > 0, parts);
    toggle(overflowEnd, fromStart < max, parts);
    const [startVariable, endVariable] = overflowVariables[orientation];
    setStyle(viewport, startVariable, px(fromStart));
    setStyle(viewport, endVariable, px(max - fromStart));
  }

  function writeThumb(axis: Axis, max: number, fromStart: number): void {
    const size = vertical(axis.orientation) ? room.height : room.width;
    // A scrollbar that hasn't shown yet has no size: its track spans the viewport, near enough for
    // the frame before the observer reports it.
    const span = axis.trackWithoutCorner || size;
    axis.track = span - (vertical(axis.orientation) ? cornerSize.height : cornerSize.width);
    axis.thumbSize = Math.max(minimumThumbSize, (axis.track * size) / (size + max));
    const travel = ((axis.track - axis.thumbSize) * fromStart) / max;
    if (vertical(axis.orientation)) {
      setStyle(axis.scrollbar, '--scroll-area-thumb-height', px(axis.thumbSize));
      setStyle(axis.thumb, 'transform', `translate3d(0px, ${px(travel)}, 0px)`);
    } else {
      setStyle(axis.scrollbar, '--scroll-area-thumb-width', px(axis.thumbSize));
      // In right-to-left, the thumb already starts at the right and moves left.
      const offset = rightToLeft() ? -travel : travel;
      setStyle(axis.thumb, 'transform', `translate3d(${px(offset)}, 0px, 0px)`);
    }
  }

  function write(): void {
    if (!root.isConnected) return;
    const max = {vertical: maxScroll('vertical'), horizontal: maxScroll('horizontal')};
    const fromStart = {
      vertical: scrolled('vertical', max.vertical),
      horizontal: scrolled('horizontal', max.horizontal),
    };
    const shownAxes = axes.filter((axis) => max[axis.orientation] > 0);
    for (const axis of axes) {
      setStyle(axis.scrollbar, 'display', shownAxes.includes(axis) ? '' : 'none');
    }
    const both = axes.length === 2 && shownAxes.length === 2;
    const thickness = (orientation: Orientation) =>
      axes.find((axis) => axis.orientation === orientation)?.thickness ?? 0;
    cornerSize.width = both ? thickness('vertical') : 0;
    cornerSize.height = both ? thickness('horizontal') : 0;
    setStyle(root, '--scroll-area-corner-width', px(cornerSize.width));
    setStyle(root, '--scroll-area-corner-height', px(cornerSize.height));
    if (corner) setStyle(corner, 'display', both ? '' : 'none');
    for (const orientation of orientations) {
      writeOverflow(orientation, max[orientation], fromStart[orientation]);
    }
    for (const axis of shownAxes) {
      writeThumb(axis, max[axis.orientation], fromStart[axis.orientation]);
    }
    const overflowing = max.vertical > 0 || max.horizontal > 0;
    if (overflowing !== lastOverflow) {
      lastOverflow = overflowing;
      writeViewportAttributes(viewport, attributes, overflowing);
    }
    toggle('data-scrolling', showScrolling, [
      root,
      ...axes.flatMap((axis) => [axis.scrollbar, axis.thumb]),
    ]);
    toggle(
      'data-hovering',
      hovering,
      axes.map((axis) => axis.scrollbar),
    );
  }

  function read(): void {
    if (!scrolledSinceRead) return;
    scrolledSinceRead = false;
    scrolledTo.left = viewport.scrollLeft;
    scrolledTo.top = viewport.scrollTop;
  }

  const work = {read, write};

  // Called from the observer. The viewport starts where it was scrolled to before; from then on,
  // its scroll events tell, also when shrinking content pulls it back.
  let started = false;
  function measured(): void {
    if (!started && (maxScroll('vertical') > 0 || maxScroll('horizontal') > 0)) {
      started = true;
      scrolledTo.left = viewport.scrollLeft;
      scrolledTo.top = viewport.scrollTop;
    }
    scheduleFrame(work);
  }

  function onReaderInput(): void {
    readerScrolling = true;
  }

  function onScroll(): void {
    scrolledSinceRead = true;
    scheduleFrame(work);
    clearTimeout(scrollEndTimer);
    scrollEndTimer = setTimeout(() => (readerScrolling = false), scrollEndDelay);
    if (!readerScrolling) return;
    showScrolling = true;
    clearTimeout(scrollingTimer);
    scrollingTimer = setTimeout(() => {
      showScrolling = false;
      scheduleFrame(work);
    }, scrollingDuration);
  }

  function scrollPerPixel(axis: Axis): number {
    return maxScroll(axis.orientation) / Math.max(axis.track - axis.thumbSize, 1);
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
      const free = axis.track - axis.thumbSize;
      const distance = !vertical(axis.orientation) && rightToLeft() ? -(free - offset) : offset;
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

  // A wheel over a scrollbar scrolls the viewport along it, as Base UI's scrollbar does; at an edge,
  // or across it, the page scrolls.
  function onWheel(event: WheelEvent): void {
    const axis = axisOf(event);
    if (!axis || event.ctrlKey) return;
    const along = vertical(axis.orientation);
    const delta = along ? event.deltaY : event.deltaX;
    if (delta === 0) return;
    const max = maxScroll(axis.orientation);
    // In right-to-left, `scrollLeft` runs from 0 down to `-max`.
    const [low, high] = !along && rightToLeft() ? [-max, 0] : [0, max];
    const position = along ? viewport.scrollTop : viewport.scrollLeft;
    if ((delta < 0 && position <= low) || (delta > 0 && position >= high)) return;
    event.preventDefault();
    readerScrolling = true;
    scrollTo(axis, Math.min(high, Math.max(low, position + delta)));
  }

  function onPointerUp(event: PointerEvent): void {
    drag = null;
    const axis = axisOf(event);
    if (axis?.scrollbar.hasPointerCapture(event.pointerId)) {
      axis.scrollbar.releasePointerCapture(event.pointerId);
    }
  }

  function onPointerEnter(): void {
    hovering = true;
    scheduleFrame(work);
  }

  function onPointerLeave(): void {
    hovering = false;
    scheduleFrame(work);
  }

  // Out of the page, nothing has a size: the last sizes stay until the root is back.
  observeSize(viewport, 'content-box', (entry) => {
    if (!root.isConnected) return;
    const [box] = entry.contentBoxSize;
    room.width = box?.inlineSize ?? 0;
    room.height = box?.blockSize ?? 0;
    measured();
  });
  if (content) {
    observeSize(content, 'border-box', (entry) => {
      if (!root.isConnected) return;
      const [box] = entry.borderBoxSize;
      reach.width = box?.inlineSize ?? 0;
      reach.height = box?.blockSize ?? 0;
      measured();
    });
  }
  for (const axis of axes) {
    observeSize(axis.scrollbar, 'border-box', (entry) => {
      if (!root.isConnected) return;
      const [border] = entry.borderBoxSize;
      const [track] = entry.contentBoxSize;
      const along = vertical(axis.orientation);
      axis.thickness = (along ? border?.inlineSize : border?.blockSize) ?? 0;
      // The track ends at the corner it was laid out with.
      axis.trackWithoutCorner =
        ((along ? track?.blockSize : track?.inlineSize) ?? 0) +
        (along ? cornerSize.height : cornerSize.width);
      measured();
    });
  }

  const readerInputs = ['wheel', 'touchmove', 'pointermove', 'pointerenter', 'keydown'];
  for (const type of readerInputs) {
    viewport.addEventListener(type, onReaderInput, {passive: true});
  }
  viewport.addEventListener('scroll', onScroll, {passive: true});
  for (const axis of axes) {
    axis.scrollbar.addEventListener('pointerdown', onPointerDown);
    axis.scrollbar.addEventListener('wheel', onWheel, {passive: false});
    axis.scrollbar.addEventListener('pointermove', onPointerMove);
    axis.scrollbar.addEventListener('pointerup', onPointerUp);
    axis.scrollbar.addEventListener('pointercancel', onPointerUp);
  }
  root.addEventListener('pointerenter', onPointerEnter);
  root.addEventListener('pointerleave', onPointerLeave);
  let attributes: ViewportAttributes = {
    role: viewport.getAttribute('role'),
    'aria-label': viewport.getAttribute('aria-label'),
    'aria-labelledby': viewport.getAttribute('aria-labelledby'),
    tabindex: viewport.getAttribute('tabindex'),
  };
  let lastOverflow: boolean | null = null;
  viewportUpdates.set(viewport, (next) => {
    attributes = next;
    writeViewportAttributes(viewport, attributes, lastOverflow);
  });
  viewport.toggleAttribute('data-native-scrollbar-hidden', true);

  return {
    destroy() {
      clearTimeout(scrollingTimer);
      clearTimeout(scrollEndTimer);
      pendingWork.delete(work);
      unobserveSize(viewport);
      if (content) unobserveSize(content);
      for (const type of readerInputs) viewport.removeEventListener(type, onReaderInput);
      viewport.removeEventListener('scroll', onScroll);
      for (const axis of axes) {
        unobserveSize(axis.scrollbar);
        axis.scrollbar.removeEventListener('pointerdown', onPointerDown);
        axis.scrollbar.removeEventListener('wheel', onWheel);
        axis.scrollbar.removeEventListener('pointermove', onPointerMove);
        axis.scrollbar.removeEventListener('pointerup', onPointerUp);
        axis.scrollbar.removeEventListener('pointercancel', onPointerUp);
      }
      root.removeEventListener('pointerenter', onPointerEnter);
      root.removeEventListener('pointerleave', onPointerLeave);
      // Back to the server-rendered markup, so the native scrollbars show alone and the behavior can
      // attach again.
      viewport.removeAttribute('data-native-scrollbar-hidden');
      viewportUpdates.delete(viewport);
      writeViewportAttributes(viewport, attributes, null);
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

const bindings = new WeakMap<HTMLElement, {readonly behavior: Behavior; count: number}>();

/**
 * Drives a server-rendered `ScrollArea.StaticRoot`'s scrollbars without React. Sets the React
 * parts' overflow attributes and, on the viewport, their `--scroll-area-overflow-*` distances, for
 * both axes whether or not they have a scrollbar, so `fade` works the same. Makes the viewport a
 * tab stop while it overflows, unless the markup sets its `tabindex`, which it keeps. It reads no
 * layout: sizes come from a resize observer every scroll area shares, once the browser has laid
 * it out, and every scroll area's changes are written in one frame, only where they changed. Its
 * first drawing comes a frame after it attaches; while the content fits, it draws nothing. A root
 * bound twice, such as by `enhance` before React hydrates it, shares one binding, which stops once
 * each is destroyed.
 */
export function createScrollArea(root: HTMLElement): Behavior {
  const binding = bindings.get(root) ?? {behavior: drive(root), count: 0};
  bindings.set(root, binding);
  binding.count++;
  let bound = true;
  return {
    destroy() {
      if (!bound) return;
      bound = false;
      binding.count--;
      if (binding.count > 0) return;
      bindings.delete(root);
      binding.behavior.destroy();
    },
  };
}
