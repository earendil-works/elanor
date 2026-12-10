// The picture's gestures, after PhotoSwipe and iOS Photos. Pointer events with `touch-action:
// none`, so the page never scrolls or zooms under the viewer.
//
// - One finger at 1× locks to an axis past SLOP. Sideways it moves the track; down or up it drags
//   the picture away to close.
// - Two fingers pinch; one finger pans a zoomed picture and never steps.
// - A double tap zooms; its second press must be short, so tap + long press opens the menu.
// - The menu opening (Base UI's ContextMenu, on the Picture) ends the gesture, so sliding to the
//   menu or lifting the finger does nothing to the picture.
// - A tap or click beside the picture closes. A mouse does nothing else, unless zoom is on:
//   then Ctrl or ⌘ with the wheel, and a trackpad's pinch, zoom at the pointer; the wheel and a
//   drag pan a zoomed picture; a double click zooms.
//
// No React state per move: transforms are written once per frame, and `data-settling` turns on
// the stylesheet's transition for a settle. Sizes are read once per gesture or wheel turn. Only a
// settled zoom is reported, for the zoom buttons and the readout.

import {
  isFit,
  stepZoom,
  wheelDelta,
  wheelFactor,
  zoomLimits,
  type ImageViewerZoomOption,
  type Point,
  type ZoomLimits,
} from './zoom.ts';

/** Movement (px) before a press becomes a drag; the axis then stays locked. */
const SLOP = 8;
/** Flicks faster than this (px/ms) step or close. */
const FLICK = 0.5;
/** Velocity samples are at least this far apart (ms), and none older than SAMPLE_AGE. */
const SAMPLE_GAP = 16;
const SAMPLE_AGE = 80;
/** A sideways drag steps past this share of the width; a vertical one closes past this share of the height. */
const STEP_DISTANCE = 1 / 2;
const CLOSE_DISTANCE = 1 / 6;
/** The track's give with one picture. */
const FRICTION = 0.35;
/** A press held this long (ms) is a long press: never a tap. */
const LONG_PRESS = 300;
/** A double tap's second press is shorter than this (ms). */
const DOUBLE_TAP_PRESS = 250;
/** Two taps this close in time (ms) and space (px) are a double tap. */
const DOUBLE_TAP_TIME = 300;
const DOUBLE_TAP_DISTANCE = 30;
/** The wheel has settled after this long (ms) without a turn. */
const WHEEL_SETTLE = 150;
/** An arrow key pans a zoomed picture by this share of the stage. */
const KEY_PAN = 1 / 8;

interface Sample extends Point {
  readonly time: number;
}

/** The picture's zoom: its scale, and its offset (px) from its place at rest. */
interface View {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

type Gesture =
  | {readonly kind: 'idle'}
  | {readonly kind: 'press'; readonly start: Sample; readonly onPicture: boolean}
  | {readonly kind: 'swipe'; readonly start: Point; readonly from: number}
  | {readonly kind: 'dismiss'; readonly start: Point}
  | {readonly kind: 'pan'; readonly start: Point; readonly from: View}
  | {
      readonly kind: 'pinch';
      readonly distance: number;
      readonly mid: Point;
      readonly from: View;
    };

export type ImageViewerCloseReason = 'swipe' | 'outside-press';

export interface GestureHost {
  readonly track: () => HTMLElement | null;
  readonly zoom: () => HTMLElement | null;
  /** The current picture's box; its layout size is the 1× size. */
  readonly box: () => HTMLElement | null;
  readonly backdrop: () => HTMLElement | null;
  /** Gets `data-dragging` while a swipe down moves the picture. */
  readonly popup: () => HTMLElement | null;
  readonly count: () => number;
  /**
   * Must commit synchronously, so the track can be reset in the same frame. Returns false when
   * `onIndexChange` cancelled the step.
   */
  readonly step: (direction: 1 | -1, event: PointerEvent) => boolean;
  readonly close: (reason: ImageViewerCloseReason, event: PointerEvent) => void;
  readonly zoomOption: () => ImageViewerZoomOption;
  /** The current picture's own width, in px. */
  readonly ownWidth: () => number;
  /** A zoom has settled. Called only while zoom is on. */
  readonly settled: (level: ZoomLevel) => void;
  /** The zoom of a frame drawn. */
  readonly drew: (scale: number) => void;
}

/** A settled zoom and its limits, as multiples of the fitted size. */
export interface ZoomLevel {
  readonly scale: number;
  readonly min: number;
  readonly max: number;
}

export interface Gestures {
  /** Call when another picture became current: track at rest, unzoomed. */
  readonly reset: () => void;
  /** One step of the zoom ladder in or out, or back to fit, around the picture's center at rest. */
  readonly zoom: (to: 'in' | 'out' | 'fit') => void;
  /** Pans a zoomed picture an arrow key's distance; false, doing nothing, when not zoomed. */
  readonly pan: (x: -1 | 0 | 1, y: -1 | 0 | 1) => boolean;
  readonly detach: () => void;
}

const IDENTITY: View = {scale: 1, x: 0, y: 0};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point): Point => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});

export function attachGestures(picture: HTMLElement, host: GestureHost): Gestures {
  const pointers = new Map<number, Point>();
  let gesture: Gesture = {kind: 'idle'};
  let view = IDENTITY;
  /** The swipe's offset (px) on the track, and the swipe down's on the picture. */
  let swipe = 0;
  let dismiss = 0;
  let samples: Sample[] = [];
  /** The last move, even when it's closer than SAMPLE_GAP to the previous sample. */
  let latest: Sample = {x: 0, y: 0, time: 0};
  let lastTap: Sample | undefined;
  /** The stage's rect and the picture's rest size, read as a gesture starts. */
  let stage = new DOMRect();
  let box: Size = {width: 0, height: 0};
  /** The picture's center at rest, which the zoom scales around: off the stage's center where the
   * room kept for the controls above differs from the room below. */
  let origin: Point = {x: 0, y: 0};
  let limits: ZoomLimits = zoomLimits('off', 1);
  /** Mouse, trackpad and keyboard zoom: on with a zoom option other than `"off"`. */
  const desktop = () => host.zoomOption() !== 'off';
  /** Whether the last press was a mouse's: a double click after a double tap isn't a zoom. */
  let pressedByMouse = false;
  /** Safari's trackpad pinch: its scale at the last change. */
  let trackpadScale = 1;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  /** The zoom layer last drawn, so a new picture can clear it. */
  let drawn: HTMLElement | null = null;
  /** The step whose settle is running; the host steps when it ends. */
  let stepping:
    | {readonly direction: 1 | -1; readonly target: number; readonly event: PointerEvent}
    | undefined;
  let attached = true;
  let frame = 0;
  const generations = new WeakMap<Element, number>();

  const draw = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    const track = host.track();
    if (track) {
      if (swipe) track.style.transform = `translateX(${swipe}px)`;
      else track.style.removeProperty('transform');
    }
    const zoom = host.zoom();
    if (zoom) {
      drawn = zoom;
      const shrink = dismiss ? 1 - Math.min(0.25, Math.abs(dismiss) / stage.height / 2) : 1;
      const scale = view.scale * shrink;
      if (scale === 1 && !view.x && !view.y && !dismiss) {
        zoom.style.removeProperty('--image-viewer-zoom');
      } else {
        zoom.style.setProperty(
          '--image-viewer-zoom',
          `translate(${view.x}px, ${view.y + dismiss}px) scale(${scale})`,
        );
      }
    }
    picture.toggleAttribute('data-zoomed', view.scale > 1);
    host.drew(view.scale);
    const backdrop = host.backdrop();
    if (backdrop) {
      if (dismiss) {
        backdrop.style.opacity = String(1 - Math.min(1, Math.abs(dismiss) / (stage.height / 2)));
      } else backdrop.style.removeProperty('opacity');
    }
  };
  const schedule = () => {
    frame ||= requestAnimationFrame(draw);
  };

  /** Cancels a running settle on `element`: it won't report back. */
  const stop = (element: HTMLElement) => {
    generations.set(element, (generations.get(element) ?? 0) + 1);
    delete element.dataset.settling;
  };
  /** Moves `element` with the stylesheet's settling transition; false if another move took over. */
  const settle = async (element: HTMLElement, apply: () => void): Promise<boolean> => {
    stop(element);
    const generation = generations.get(element);
    element.dataset.settling = '';
    apply();
    draw();
    await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
    if (generations.get(element) !== generation) return false;
    delete element.dataset.settling;
    element.style.removeProperty('will-change');
    return true;
  };
  const hold = (element: HTMLElement | null) => {
    if (!element) return;
    stop(element);
    element.style.willChange = 'transform';
  };
  const settleZoom = (apply: () => void) => {
    const zoom = host.zoom();
    if (!zoom) return;
    void settle(zoom, apply).then((settled) => {
      if (settled && attached) report();
    });
  };
  /** Zooms to `scale` around `at`, or back to fit. */
  const zoomTo = (scale: number, at: Point) =>
    settleZoom(() => {
      view = isFit(scale) ? IDENTITY : clamp(zoomAround(view, scale, at));
    });
  /** A double tap or double click: zoomed in, back to fit; else in to `at`. */
  const toggle = (at: Point) => {
    zoomTo(view.scale > 1 ? 1 : limits.double, at);
  };

  const measure = () => {
    stage = picture.getBoundingClientRect();
    const current = host.box();
    box = {width: current?.offsetWidth ?? 0, height: current?.offsetHeight ?? 0};
    // The zoom layer's center by its layout, which its transform doesn't change: its origin.
    const layer = host.zoom();
    const slot = layer?.offsetParent?.getBoundingClientRect() ?? stage;
    origin = {
      x: slot.left + (layer?.offsetLeft ?? 0) + (layer?.offsetWidth ?? 0) / 2,
      y: slot.top + (layer?.offsetTop ?? 0) + (layer?.offsetHeight ?? 0) / 2,
    };
    limits = zoomLimits(host.zoomOption(), box.width / host.ownWidth() || 1);
  };
  const report = () => {
    if (desktop()) host.settled({scale: view.scale, min: limits.min, max: limits.max});
  };
  const within = (scale: number) => Math.min(limits.max, Math.max(limits.min, scale));

  /**
   * Keeps a zoomed picture's edges outside the stage's where it's larger than the stage, and where
   * it isn't, at its place at rest as far as the stage holds it all.
   */
  const clamp = (next: View): View => {
    const edges = (offset: number, size: number, start: number, end: number, center: number) => {
      const half = (size * next.scale) / 2;
      // The offsets that put the picture's start at the stage's start, and its end at the end.
      const atStart = start - center + half;
      const atEnd = end - center - half;
      if (half * 2 <= end - start) return Math.min(atEnd, Math.max(atStart, 0));
      return Math.min(atStart, Math.max(atEnd, offset));
    };
    return {
      scale: next.scale,
      x: edges(next.x, box.width, stage.left, stage.right, origin.x),
      y: edges(next.y, box.height, stage.top, stage.bottom, origin.y),
    };
  };
  /** Zooms to `scale` keeping `at` (from the picture's center at rest) where it is on screen. */
  const zoomAround = (from: View, scale: number, at: Point): View => {
    const ratio = scale / from.scale;
    return {scale, x: at.x - (at.x - from.x) * ratio, y: at.y - (at.y - from.y) * ratio};
  };
  const centred = (point: Point): Point => ({x: point.x - origin.x, y: point.y - origin.y});
  /**
   * Speed (px/ms) from the oldest sample within SAMPLE_AGE of the release to the last move: 0 if
   * the finger had stopped. Measured to the last move, not the release, so a late release
   * doesn't slow a flick.
   */
  const velocity = (release: number): Point => {
    const first = samples.find((sample) => release - sample.time <= SAMPLE_AGE);
    const elapsed = first ? latest.time - first.time : 0;
    if (!first || elapsed <= 0) return {x: 0, y: 0};
    return {x: (latest.x - first.x) / elapsed, y: (latest.y - first.y) / elapsed};
  };
  const slotDistance = () => {
    const [first, second] = host.track()?.children ?? [];
    return first instanceof HTMLElement && second instanceof HTMLElement
      ? Math.abs(second.offsetLeft - first.offsetLeft)
      : stage.width;
  };
  const dragging = (on: boolean) => {
    host.popup()?.toggleAttribute('data-dragging', on);
    host.backdrop()?.toggleAttribute('data-dragging', on);
  };

  const springBack = () => {
    const track = host.track();
    if (swipe && track) void settle(track, () => (swipe = 0));
    if (dismiss || view.scale < limits.min || view.scale > limits.max) {
      dragging(false);
      settleZoom(() => {
        dismiss = 0;
        view = clamp({...view, scale: within(view.scale)});
        if (isFit(view.scale)) view = IDENTITY;
      });
    }
  };

  /** The track keeps its place on screen across the step; a cancelled step springs back. */
  const commitStep = (
    step: {readonly direction: 1 | -1; readonly target: number; readonly event: PointerEvent},
    at: number,
  ) => {
    stepping = undefined;
    if (!host.step(step.direction, step.event)) {
      swipe = at;
      springBack();
      return;
    }
    reset();
    swipe = at - step.target;
    draw();
  };

  /** A finger caught the settling track: step now, from where the track is. */
  const catchStep = () => {
    const track = host.track();
    if (!stepping || !track) return;
    const at = new DOMMatrixReadOnly(getComputedStyle(track).transform).m41;
    stop(track);
    track.style.willChange = 'transform';
    commitStep(stepping, at);
  };

  const down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const point = {x: event.clientX, y: event.clientY};
    pointers.set(event.pointerId, point);
    pressedByMouse = event.pointerType === 'mouse';
    if (pointers.size === 1) measure();
    if (pointers.size === 2) {
      if (gesture.kind === 'swipe' || gesture.kind === 'dismiss') springBack();
      const [a, b] = [...pointers.values()];
      if (!a || !b) return;
      hold(host.zoom());
      gesture = {
        kind: 'pinch',
        distance: distance(a, b) || 1,
        mid: centred(midpoint(a, b)),
        from: view,
      };
      return;
    }
    if (pointers.size > 2) return;
    catchStep();
    const target = event.target instanceof Element ? event.target : null;
    const start = {...point, time: event.timeStamp};
    samples = [start];
    latest = start;
    gesture = {
      kind: 'press',
      start,
      onPicture: Boolean(target?.closest('[data-image-viewer-picture]')),
    };
  };

  const move = (event: PointerEvent) => {
    const point = {x: event.clientX, y: event.clientY};
    const byMouse = event.pointerType === 'mouse';
    if (!pointers.has(event.pointerId) || (byMouse && !desktop())) return;
    pointers.set(event.pointerId, point);
    latest = {...point, time: event.timeStamp};
    const last = samples.at(-1);
    if (!last || latest.time - last.time >= SAMPLE_GAP) samples.push(latest);

    if (gesture.kind === 'pinch') {
      const [a, b] = [...pointers.values()];
      if (!a || !b) return;
      const raw = gesture.from.scale * (distance(a, b) / gesture.distance);
      const {min, max} = limits;
      const scale = raw > max ? max + (raw - max) * 0.3 : raw < min ? min - (min - raw) * 0.4 : raw;
      const mid = centred(midpoint(a, b));
      const zoomed = zoomAround(gesture.from, scale, gesture.mid);
      view = {scale, x: zoomed.x + mid.x - gesture.mid.x, y: zoomed.y + mid.y - gesture.mid.y};
      schedule();
      return;
    }
    if (gesture.kind === 'press') {
      const dx = point.x - gesture.start.x;
      const dy = point.y - gesture.start.y;
      if (Math.hypot(dx, dy) < SLOP) return;
      if (swipe) {
        // Caught while settling.
        hold(host.track());
        gesture = {kind: 'swipe', start: gesture.start, from: swipe};
      } else if (view.scale > 1) {
        hold(host.zoom());
        // A mouse keeps panning outside the window, and pans from the press: a pointer that's
        // precise doesn't lose the slop. A finger pans from here, as before.
        if (byMouse) picture.setPointerCapture(event.pointerId);
        gesture = {kind: 'pan', start: byMouse ? gesture.start : point, from: view};
      } else if (byMouse) {
        // A mouse drags only a zoomed picture.
        return;
      } else if (Math.abs(dx) > Math.abs(dy)) {
        hold(host.track());
        gesture = {kind: 'swipe', start: gesture.start, from: 0};
      } else {
        hold(host.zoom());
        dragging(true);
        gesture = {kind: 'dismiss', start: gesture.start};
      }
    }
    if (gesture.kind === 'swipe') {
      const dx = point.x - gesture.start.x;
      swipe = gesture.from + (host.count() > 1 ? dx : dx * FRICTION);
    } else if (gesture.kind === 'dismiss') {
      dismiss = point.y - gesture.start.y;
    } else if (gesture.kind === 'pan') {
      // After a pinch the zoom may still be settling.
      const zoom = host.zoom();
      if (zoom?.dataset.settling !== undefined) hold(zoom);
      view = clamp({
        scale: view.scale,
        x: gesture.from.x + point.x - gesture.start.x,
        y: gesture.from.y + point.y - gesture.start.y,
      });
    }
    schedule();
  };

  const up = (event: PointerEvent) => {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    pointers.delete(event.pointerId);
    const done = gesture;
    if (done.kind === 'pinch') {
      view = clamp({...view, scale: within(view.scale)});
      if (isFit(view.scale)) view = IDENTITY;
      // One finger left: it pans from the settled view.
      const [left] = [...pointers.values()];
      gesture = left ? {kind: 'pan', start: left, from: view} : {kind: 'idle'};
      settleZoom(() => undefined);
      return;
    }
    if (pointers.size) return;
    gesture = {kind: 'idle'};
    const end = {...point, time: event.timeStamp};
    switch (done.kind) {
      case 'press':
        return tap(done, end, event);
      case 'swipe':
        return release(velocity(end.time).x, event, done.from !== 0);
      case 'dismiss': {
        const speed = velocity(end.time).y;
        const flick = Math.abs(speed) > FLICK && Math.sign(speed) === Math.sign(dismiss);
        if (flick || Math.abs(dismiss) > stage.height * CLOSE_DISTANCE) {
          host.close('swipe', event);
        } else springBack();
        return;
      }
      case 'pan':
        host.zoom()?.style.removeProperty('will-change');
        return;
      case 'idle':
        return;
    }
  };

  const tap = (press: Extract<Gesture, {kind: 'press'}>, end: Sample, event: PointerEvent) => {
    // A press that caught the settling track, then lifted.
    if (swipe) {
      release(0, event, true);
      return;
    }
    const held = end.time - press.start.time;
    if (event.pointerType === 'mouse') {
      // Both down and up beside the picture: a drag off the picture isn't a click beside it.
      const upOnPicture =
        event.target instanceof Element && event.target.closest('[data-image-viewer-picture]');
      if (!press.onPicture && !upOnPicture) host.close('outside-press', event);
      return;
    }
    if (held > LONG_PRESS) {
      lastTap = undefined;
      return;
    }
    if (!press.onPicture) {
      lastTap = undefined;
      // Zoomed, a tap beside the picture is likely a missed pan.
      if (view.scale === 1) host.close('outside-press', event);
      return;
    }
    const double =
      lastTap &&
      press.start.time - lastTap.time < DOUBLE_TAP_TIME &&
      distance(lastTap, end) < DOUBLE_TAP_DISTANCE &&
      held < DOUBLE_TAP_PRESS;
    if (!double) {
      lastTap = end;
      return;
    }
    lastTap = undefined;
    toggle(centred(end));
  };

  /**
   * A flick steps its way if it goes with the drag, or from a track caught while settling; a
   * flick against the drag springs back. Otherwise past half the width steps.
   */
  const release = (speed: number, event: PointerEvent, caught: boolean) => {
    const track = host.track();
    if (!track) return;
    const width = slotDistance();
    const flick = Math.sign(speed);
    const toward =
      Math.abs(speed) > FLICK
        ? caught || flick === Math.sign(swipe)
          ? flick
          : 0
        : Math.abs(swipe) > width * STEP_DISTANCE
          ? Math.sign(swipe)
          : 0;
    if (host.count() < 2 || toward === 0) {
      springBack();
      return;
    }
    // Moving left brings in the right neighbour: next in LTR, previous in RTL.
    const rtl = getComputedStyle(picture).direction === 'rtl';
    const direction = toward < 0 === !rtl ? 1 : -1;
    const step = {direction, target: toward * width, event} as const;
    stepping = step;
    void settle(track, () => (swipe = step.target)).then((settled) => {
      if (settled && attached && stepping === step) commitStep(step, step.target);
    });
  };

  const cancel = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (pointers.size) return;
    gesture = {kind: 'idle'};
    lastTap = undefined;
    springBack();
  };
  /**
   * Ctrl or ⌘ with the wheel, and a trackpad's pinch in Chrome and Firefox, zoom at the pointer;
   * the wheel alone pans a zoomed picture.
   */
  const wheel = (event: WheelEvent) => {
    if (!desktop()) return;
    // Else the page would zoom, or scroll under the dialog.
    event.preventDefault();
    if (pointers.size) return;
    measure();
    const delta = wheelDelta(event);
    if (event.ctrlKey || event.metaKey) {
      const at = centred({x: event.clientX, y: event.clientY});
      view = clamp(zoomAround(view, within(view.scale * wheelFactor(delta.y)), at));
    } else if (view.scale > 1) {
      // Shift turns a mouse wheel sideways.
      const sideways = event.shiftKey && !delta.x;
      const dx = sideways ? delta.y : delta.x;
      const dy = sideways ? 0 : delta.y;
      view = clamp({...view, x: view.x - dx, y: view.y - dy});
    } else return;
    hold(host.zoom());
    schedule();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      host.zoom()?.style.removeProperty('will-change');
      report();
    }, WHEEL_SETTLE);
  };
  const doubleClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!desktop() || !pressedByMouse || !target?.closest('[data-image-viewer-picture]')) return;
    measure();
    toggle(centred({x: event.clientX, y: event.clientY}));
  };
  // Safari's own pinch (gesture events) would zoom the page. With zoom on, a trackpad's pinch in
  // Safari zooms the picture; a touch screen's pinch is the pointers'.
  type SafariGesture = Event & {
    readonly scale?: number;
    readonly clientX?: number;
    readonly clientY?: number;
  };
  const trackpadStart = (event: SafariGesture) => {
    event.preventDefault();
    trackpadScale = event.scale ?? 1;
    if (desktop() && !pointers.size) measure();
  };
  const trackpadChange = (event: SafariGesture) => {
    event.preventDefault();
    if (!desktop() || pointers.size || !event.scale) return;
    const factor = event.scale / trackpadScale;
    trackpadScale = event.scale;
    const at = centred({
      x: event.clientX ?? origin.x,
      y: event.clientY ?? origin.y,
    });
    hold(host.zoom());
    view = clamp(zoomAround(view, within(view.scale * factor), at));
    schedule();
  };
  const trackpadEnd = (event: Event) => {
    event.preventDefault();
    if (!desktop() || pointers.size) return;
    host.zoom()?.style.removeProperty('will-change');
    report();
  };

  // The menu opened: the press that opened it belongs to the menu now.
  const menu = new MutationObserver(() => {
    if (!picture.hasAttribute('data-popup-open')) return;
    lastTap = undefined;
    if (gesture.kind !== 'idle' && gesture.kind !== 'press') springBack();
    gesture = {kind: 'idle'};
  });
  menu.observe(picture, {attributeFilter: ['data-popup-open']});

  picture.addEventListener('pointerdown', down);
  picture.addEventListener('pointermove', move);
  picture.addEventListener('pointerup', up);
  picture.addEventListener('pointercancel', cancel);
  picture.addEventListener('wheel', wheel, {passive: false});
  picture.addEventListener('dblclick', doubleClick);
  picture.addEventListener('gesturestart', trackpadStart);
  picture.addEventListener('gesturechange', trackpadChange);
  picture.addEventListener('gestureend', trackpadEnd);

  const reset = () => {
    for (const element of [host.track(), drawn]) {
      if (!element) continue;
      stop(element);
      element.style.removeProperty('will-change');
      element.style.removeProperty('--image-viewer-zoom');
    }
    view = IDENTITY;
    swipe = 0;
    dismiss = 0;
    stepping = undefined;
    lastTap = undefined;
    draw();
    measure();
    report();
  };

  return {
    reset,
    zoom: (to) => {
      measure();
      const center = {x: 0, y: 0};
      zoomTo(to === 'fit' ? 1 : stepZoom(view.scale, limits, to === 'in' ? 1 : -1), center);
    },
    pan: (x, y) => {
      if (view.scale <= 1) return false;
      measure();
      // An arrow moves the view, so the picture moves the other way.
      const by = {x: -x * stage.width * KEY_PAN, y: -y * stage.height * KEY_PAN};
      settleZoom(() => {
        view = clamp({...view, x: view.x + by.x, y: view.y + by.y});
      });
      return true;
    },
    detach: () => {
      attached = false;
      cancelAnimationFrame(frame);
      clearTimeout(wheelTimer);
      menu.disconnect();
      picture.removeEventListener('pointerdown', down);
      picture.removeEventListener('pointermove', move);
      picture.removeEventListener('pointerup', up);
      picture.removeEventListener('pointercancel', cancel);
      picture.removeEventListener('wheel', wheel);
      picture.removeEventListener('dblclick', doubleClick);
      picture.removeEventListener('gesturestart', trackpadStart);
      picture.removeEventListener('gesturechange', trackpadChange);
      picture.removeEventListener('gestureend', trackpadEnd);
    },
  };
}
