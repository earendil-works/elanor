// The drum: where Ticker's track rests, and the reader's turns of it, after iOS's picker and p3's
// drum.ts. Positions are in items; 0 is the oldest rendered item.
//
// - New items roll in by a CSS transition on the track, not by frames here.
// - Drag, flick, rubber band, wheel glide and ↑/↓ write the track's `transform` each frame,
//   outside React; the host hears only when the item in front changes.
// - While the reader turns it, and for HOLD after, new items wait.

/** Movement (px) before a press is a drag, not a tap. */
const SLOP = 6;
/** After the reader last turned the drum, new items wait this long (ms). */
const HOLD = 4000;
/** iOS's deceleration: each ms a flick's velocity shrinks to this. */
const DECELERATION = 0.998;
/** Settling after a slow release or a short move: each ms the distance left shrinks to this. */
const SNAP = 0.986;
/** Release velocity (items/ms) above which the drum carries on. */
const FLING = 0.0015;
/** Samples within this window (ms) give the release velocity. */
const VELOCITY_WINDOW = 80;
/** Distance (items) within which a motion counts as ended. */
const REST = 0.004;
/** More items than this ahead are a catch-up: a cut, not a roll. */
const CATCH_UP = 2;
/** A wheel turn ends this long (ms) after its last event. */
const WHEEL_SETTLE = 90;
/** The drum follows the wheel: each ms the distance left shrinks to this. */
const WHEEL_FOLLOW = 0.98;
/** A wheel turn that moved at least this far (items) goes on to the next item, however short. */
const WHEEL_NUDGE = 0.05;
/** Pixels per item from a pixel-reporting wheel or trackpad: an input unit, not item height. */
const WHEEL_ITEM = 48;
/** The fewest pixels a mouse wheel's notch gives: macOS's notch is 40px. */
const NOTCH_MIN = 40;
/** Wheel events closer than this (ms) are one turn. */
const WHEEL_GESTURE = 200;
/** iOS's rubber band constant. */
const RUBBER_BAND = 0.55;
/** Cubic-bezier fits of the spec's decays: one item SNAP's, two DECELERATION's. */
const ROLLS = {
  1: {duration: 400, curve: [0.16, 0.88, 0.34, 1]},
  2: {duration: 2280, curve: [0.16, 0.75, 0.38, 1]},
} as const;

type Curve = readonly [number, number, number, number];

/** The output of `cubic-bezier(curve)` at `time` (0 to 1). */
function progress([x1, y1, x2, y2]: Curve, time: number): number {
  const at = (a: number, b: number, s: number) =>
    3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  let low = 0;
  let high = 1;
  let s = time;
  for (let i = 0; i < 20; i++) {
    s = (low + high) / 2;
    if (at(x1, x2, s) < time) low = s;
    else high = s;
  }
  return at(y1, y2, s);
}

export type DrumTurnReason = 'drag' | 'wheel' | 'keyboard';

/** The track's transform for `position` (items); an item is `semantic.dimension.size.small`. */
export function trackTransform(position: number): string {
  return `translateY(calc(${-Number(position.toFixed(4))} * var(--semantic-dimension-size-small)))`;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** Where iOS's deceleration stops a release at `velocity` (items/ms). */
const project = (velocity: number) => (velocity * DECELERATION) / (1 - DECELERATION);

/** Past the ends, the drum gives less and less, never a whole item. */
function band(position: number, last: number): number {
  const rubber = (over: number) => 1 - 1 / (over * RUBBER_BAND + 1);
  if (position < 0) return -rubber(-position);
  return position > last ? last + rubber(position - last) : position;
}

/**
 * Items a wheel event turns: a mouse wheel's notch is one, pixels go by WHEEL_ITEM. `mode` is the
 * event's `deltaMode`, read before any delta: Firefox reports lines only to a listener that does.
 */
function wheelMove(event: WheelEvent, mode: number): number {
  const {deltaY} = event;
  if (mode === WheelEvent.DOM_DELTA_PAGE) return Math.sign(deltaY);
  // Firefox: three lines a notch.
  if (mode === WheelEvent.DOM_DELTA_LINE) {
    return Math.sign(deltaY) * Math.max(1, Math.round(Math.abs(deltaY) / 3));
  }
  // Browsers give a notch as a multiple of 120 beside the pixels.
  // SAFETY: `wheelDeltaY` is non-standard: a number where it exists, else undefined.
  const notches = (event as WheelEvent & {readonly wheelDeltaY?: number}).wheelDeltaY;
  if (notches && Math.abs(deltaY) >= NOTCH_MIN) {
    let ticks = notches / 120;
    // Chromium divides a notch by devicePixelRatio (60 at 2×); 120 or more is a trackpad's pixels.
    if (notches % 120 !== 0)
      ticks = Math.abs(notches) < 120 ? ticks * devicePixelRatio : Number.NaN;
    const whole = Math.round(ticks);
    if (whole !== 0 && Math.abs(ticks - whole) < 0.02) return Math.sign(deltaY) * Math.abs(whole);
  }
  return deltaY / WHEEL_ITEM;
}

// Where the page's current wheel gesture began, dropped when it ends so no removed node is kept.
// A gesture begun outside a drum stays the page's when a drum comes under the pointer (Chromium
// and WebKit make its later events uncancelable).
let wheelStart: EventTarget | null = null;
let wheelGestureEnd: ReturnType<typeof setTimeout> | undefined;
let watchers = 0;
function watchWheel(event: WheelEvent): void {
  if (wheelGestureEnd === undefined) wheelStart = event.target;
  clearTimeout(wheelGestureEnd);
  wheelGestureEnd = setTimeout(() => {
    wheelStart = null;
    wheelGestureEnd = undefined;
  }, WHEEL_GESTURE);
}
function startWatchingWheel(): () => void {
  if (watchers++ === 0) {
    window.addEventListener('wheel', watchWheel, {capture: true, passive: true});
  }
  return () => {
    if (--watchers > 0) return;
    window.removeEventListener('wheel', watchWheel, {capture: true});
    clearTimeout(wheelGestureEnd);
    wheelGestureEnd = undefined;
    wheelStart = null;
  };
}

interface WheelTurn {
  readonly from: number;
  /** Where the wheel has turned to; the drum glides after it. */
  target: number;
  /** The wheel's total movement (items), unclamped at the ends. */
  moved: number;
  /** False once WHEEL_SETTLE passed without an event. */
  turning: boolean;
  time: number;
}

interface Drag {
  /** The pointer dragging: other pointers neither move the drum nor end the drag. */
  readonly pointer: number;
  readonly y: number;
  start: number;
  moved: boolean;
  /** Whether the press caught the drum while it moved. */
  readonly caught: boolean;
  /** An item's height on screen (px) at the press, for the pointer's movement. */
  readonly item: number;
  readonly samples: {readonly time: number; readonly position: number}[];
}

export interface DrumHost {
  readonly track: () => HTMLElement | null;
  /** The reader moved the drum to rest nearest item `index`. */
  readonly turned: (index: number, reason: DrumTurnReason) => void;
  /** Keep item `index` in front: new items came while the reader holds the drum. */
  readonly pin: (index: number) => void;
  /** The reader's hold is over: follow the newest item again. */
  readonly release: () => void;
  /** No roll is under way any more (it ended, was caught or cut): a replaced item may leave. */
  readonly settled: () => void;
}

export interface DrumUpdate {
  readonly front: number;
  readonly last: number;
  /** Whether items were only appended; otherwise positions shifted. */
  readonly grew: boolean;
  /** The Root's `live`; the drum also checks visibility and reduced motion. */
  readonly live: boolean;
}

export interface Drum {
  /** After each commit: rolls, cuts or holds still. Returns whether it rolled. */
  readonly update: (next: DrumUpdate) => boolean;
  /** Listens to the line; returns the detach function. */
  readonly attach: (line: HTMLElement) => () => void;
}

export function createDrum(host: DrumHost): Drum {
  let at = 0;
  let last = 0;
  /** The item last reported in front. */
  let front = 0;
  let mounted = false;
  let roll:
    | {
        readonly from: number;
        readonly start: number;
        readonly duration: number;
        readonly curve: Curve;
      }
    | undefined;
  /** New items came while the reader held the drum. */
  let pending = false;
  /** The reader turned the drum less than HOLD ago. */
  let held = false;
  /** The target of the settle under way. */
  let settling: number | undefined;
  let reason: DrumTurnReason = 'drag';
  let frame = 0;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  let unheldTimer: ReturnType<typeof setTimeout> | undefined;
  let turn: WheelTurn | undefined;
  let drag: Drag | undefined;
  let dragged = false;
  let line: HTMLElement | null = null;
  let attachment: AbortController | null = null;
  let rollEndHeard = false;

  const write = (position: number, transition = '') => {
    const track = host.track();
    if (!track) return;
    track.style.transition = transition;
    track.style.transform = trackTransform(position);
  };
  // Item height, measured as the token is in rem: on screen for pointer movement; in layout px,
  // which scaled ancestors don't change, for the track's transform.
  const screenItem = () => host.track()?.firstElementChild?.getBoundingClientRect().height || 1;
  const layoutItem = () => {
    const item = host.track()?.firstElementChild;
    return (item && Number.parseFloat(getComputedStyle(item).blockSize)) || 1;
  };
  const report = () => {
    const index = clamp(Math.round(at), 0, last);
    if (index === front) return;
    front = index;
    host.turned(index, reason);
  };
  const place = (position: number) => {
    at = position;
    write(position);
    report();
  };
  const holding = () => drag !== undefined || turn !== undefined || held;
  const moving = () => frame !== 0 || roll !== undefined;

  /** Stops any motion in place; a CSS roll is read back from the computed transform. */
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    settling = undefined;
    const track = host.track();
    if (track) track.style.willChange = 'transform';
    if (!roll || !track) return;
    roll = undefined;
    const transform = getComputedStyle(track).transform;
    if (transform !== 'none') at = -new DOMMatrixReadOnly(transform).m42 / layoutItem();
    write(at);
    host.settled();
  };
  const rest = () => {
    frame = 0;
    settling = undefined;
    const track = host.track();
    if (track) track.style.willChange = '';
  };
  const endTurn = () => {
    clearTimeout(wheelTimer);
    turn = undefined;
    syncWheel();
  };
  const animate = (tick: (now: number) => boolean) => {
    const step = (now: number) => {
      frame = tick(now) ? requestAnimationFrame(step) : 0;
      if (!frame) rest();
    };
    frame = requestAnimationFrame(step);
  };

  /** Eases toward the wheel's target each frame, as wheel events arrive in bursts. */
  const glide = () => {
    stop();
    animate((now) => {
      if (!turn) return false;
      const left = (turn.target - at) * WHEEL_FOLLOW ** Math.max(0, now - turn.time);
      turn.time = now;
      if (!turn.turning && Math.abs(left) < REST) {
        const {target} = turn;
        endTurn();
        place(target);
        return false;
      }
      place(turn.target - left);
      return true;
    });
  };

  /** Decays to item `target`: each ms the distance left shrinks to `rate`. */
  const settle = (target: number, rate: number) => {
    endTurn();
    stop();
    settling = target;
    const from = at;
    let start = 0;
    animate((now) => {
      start ||= now;
      const left = (target - from) * rate ** (now - start);
      if (Math.abs(left) < REST) {
        place(target);
        return false;
      }
      place(target - left);
      return true;
    });
  };

  const letGo = (velocity: number) => {
    const fling = Math.abs(velocity) > FLING;
    const target = clamp(Math.round(at + (fling ? project(velocity) : 0)), 0, last);
    settle(target, fling && Math.abs(target - at) > 1 ? DECELERATION : SNAP);
  };

  /** The hold is over: items that came meanwhile roll in. */
  const endHold = () => {
    held = false;
    // Turned back, it stays there unless new items came; on the newest, releasing moves nothing.
    if (pending || front === last) host.release();
    pending = false;
  };
  /** New items wait until HOLD after the reader's last turn. */
  const interacted = (by: DrumTurnReason) => {
    reason = by;
    held = true;
    clearTimeout(holdTimer);
    const check = () => {
      if (drag || turn) holdTimer = setTimeout(check, HOLD);
      else endHold();
    };
    holdTimer = setTimeout(check, HOLD);
  };

  const update = ({front: next, last: nextLast, grew, live}: DrumUpdate): boolean => {
    const added = nextLast - last;
    last = nextLast;
    // A line under the mouse may become turnable, such as "Working…" gaining its first step.
    syncWheel();
    if (!mounted) {
      // The render's inline style already placed the track.
      mounted = true;
      at = next;
      front = next;
      return false;
    }
    if (!grew) {
      // Items above were removed, or all of them render now: the item in front stays in place.
      const shift = next - front;
      at += shift;
      front = next;
      if (drag) drag.start += shift;
      if (turn) turn.target += shift;
      if (roll) {
        roll = undefined;
        at = next;
      }
      write(at);
      host.settled();
      if (frame && !drag && !turn) settle(clamp(Math.round(at), 0, last), SNAP);
      return false;
    }
    if (holding()) {
      if (added > 0 && last > front) pending = true;
      if (next !== front) host.pin(front);
      return false;
    }
    if (next === front) {
      // Still turned back after the hold: a new item makes it follow the newest again.
      if (added > 0 && last > front) host.release();
      return false;
    }
    // Computed, not read back: reading the transform forces a style recalc.
    const now = performance.now();
    const from = roll
      ? roll.from +
        (at - roll.from) * progress(roll.curve, Math.min(1, (now - roll.start) / roll.duration))
      : at;
    const ahead = Math.round(next - from);
    at = next;
    front = next;
    // Not attached, such as while hidden by React's <Activity>: a transition could not run.
    const motion =
      attachment !== null &&
      live &&
      ahead >= 1 &&
      ahead <= CATCH_UP &&
      document.visibilityState === 'visible' &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!motion) {
      roll = undefined;
      write(next);
      host.settled();
      return false;
    }
    // A new transition starts from where the track is, so a roll under way retargets smoothly.
    const {duration, curve} = ROLLS[ahead === 1 ? 1 : 2];
    roll = {from, start: now, duration, curve};
    listenForRollEnd();
    write(next, `transform ${duration}ms cubic-bezier(${curve.join(', ')})`);
    return true;
  };

  // Non-passive, so it blocks page scrolling: attached only while the mouse is over a turnable
  // line, and kept until a turn under way ends.
  let wheelAttached = false;
  let hovered = false;
  const syncWheel = () => {
    if (!line || !attachment) return;
    if (hovered && last > 0 && !wheelAttached) {
      wheelAttached = true;
      line.addEventListener('wheel', onWheel, {passive: false, signal: attachment.signal});
    } else if (wheelAttached && !turn && (!hovered || last === 0)) {
      wheelAttached = false;
      line.removeEventListener('wheel', onWheel);
    }
  };

  // Like a scroll area nested in the page: a turn begun on the drum is the drum's, also at its
  // ends; one begun elsewhere, or on a drum of one item, is the page's.
  const onWheel = (event: WheelEvent) => {
    const mode = event.deltaMode;
    // A sideways swipe is the page's: trackpads add a little vertical noise to it.
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const begunElsewhere = !(wheelStart instanceof Node && line?.contains(wheelStart));
    if ((!turn?.turning && (!event.cancelable || begunElsewhere)) || event.ctrlKey) return;
    const move = wheelMove(event, mode);
    if (move === 0) return;
    if (!turn?.turning) {
      const start = turn?.target ?? at;
      if ((move < 0 && start <= 0) || (move > 0 && start >= last)) {
        if (last > 0) event.preventDefault();
        return;
      }
      turn = {
        from: Math.round(start),
        target: start,
        moved: 0,
        turning: true,
        time: performance.now(),
      };
      glide();
    }
    event.preventDefault();
    interacted('wheel');
    // Held for the whole wheel gesture, so the fill doesn't fade out and in between notches.
    line?.setAttribute('data-held', '');
    clearTimeout(unheldTimer);
    unheldTimer = setTimeout(() => {
      if (!drag) line?.removeAttribute('data-held');
    }, WHEEL_GESTURE);
    turn.target = clamp(turn.target + move, 0, last);
    turn.moved += move;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      if (!turn) return;
      let target = Math.round(turn.target);
      if (target === turn.from && Math.abs(turn.moved) >= WHEEL_NUDGE)
        target += Math.sign(turn.moved);
      turn.target = clamp(target, 0, last);
      turn.turning = false;
    }, WHEEL_SETTLE);
  };

  // Hover is any non-touch pointer: some browsers send a mouse with an empty `pointerType`.
  let touchedLast = false;
  const onPointerEnter = (event: PointerEvent) => {
    touchedLast = event.pointerType === 'touch';
    if (touchedLast) return;
    hovered = true;
    syncWheel();
  };
  // Firefox sends no `pointerenter` when the line moves under a still cursor, only `mouseover`.
  // After a touch, a `mouseover` is the touch's compatibility event.
  const onMouseOver = () => {
    if (touchedLast || hovered) return;
    hovered = true;
    syncWheel();
  };
  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    hovered = false;
    syncWheel();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || !line || !attachment) return;
    // A finger on a one-item line scrolls the page (`touch-action: manipulation`). Read the
    // attribute, not `last`: an inactive ticker renders its other items only after this press.
    if (event.pointerType !== 'mouse' && !line.hasAttribute('data-turnable')) return;
    try {
      line.setPointerCapture(event.pointerId);
    } catch {
      // Not an active pointer, such as a synthetic event: the drag works without capture.
    }
    // Catching the drum stops it where it is, and holds it; a tap on a still drum is only a press.
    const caught = moving() || turn !== undefined;
    if (caught) {
      endTurn();
      stop();
    }
    line.setAttribute('data-held', '');
    window.addEventListener('blur', endDrag, {signal: attachment.signal});
    dragged = false;
    drag = {
      pointer: event.pointerId,
      y: event.clientY,
      start: at,
      moved: false,
      caught,
      item: screenItem(),
      samples: [],
    };
    if (caught) interacted('drag');
  };
  const follow = (event: PointerEvent, current: Drag, sample = true) => {
    const dy = event.clientY - current.y;
    if (!current.moved && Math.abs(dy) < SLOP) return;
    if (!current.moved) stop();
    current.moved = true;
    interacted('drag');
    const raw = current.start - dy / current.item;
    if (sample) current.samples.push({time: event.timeStamp, position: raw});
    while (
      current.samples.length > 2 &&
      event.timeStamp - (current.samples[0]?.time ?? 0) > VELOCITY_WINDOW
    ) {
      current.samples.shift();
    }
    place(band(raw, last));
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    // A mouse released outside the window sends no pointerup here: its last move places the drum
    // but isn't a velocity sample, as it may come long after the mouse stopped.
    const released = event.pointerType === 'mouse' && event.buttons === 0;
    follow(event, drag, !released);
    if (released) onPointerUp(event);
  };
  const onPointerUp = (event: PointerEvent) => {
    const done = drag;
    if (!done || event.pointerId !== done.pointer) return;
    drag = undefined;
    window.removeEventListener('blur', endDrag);
    line?.removeAttribute('data-held');
    if (!done.moved) {
      if (done.caught) letGo(0);
      // A press holds new items too; a tap that turned nothing lets them roll in now.
      else if (!held) endHold();
      return;
    }
    dragged = true;
    const first = done.samples[0];
    const latest = done.samples.at(-1);
    // No move within the window before release: held still, no fling.
    const velocity =
      first && latest && latest.time > first.time && event.timeStamp - latest.time < VELOCITY_WINDOW
        ? (latest.position - first.position) / (latest.time - first.time)
        : 0;
    letGo(velocity);
  };
  /** The drag ends where it is: its pointer was cancelled, or the window lost focus. */
  const endDrag = () => {
    window.removeEventListener('blur', endDrag);
    line?.removeAttribute('data-held');
    if (!drag) return;
    dragged = drag.moved;
    drag = undefined;
    letGo(0);
  };
  /** Capture ended without a pointerup (Firefox, Safari), or the pointer was cancelled. */
  const onLostCapture = (event: PointerEvent) => {
    if (drag && event.pointerId === drag.pointer) endDrag();
  };
  // Capture phase, so the app's click handler doesn't get the click that ends a drag.
  const onClick = (event: MouseEvent) => {
    if (!dragged) return;
    dragged = false;
    event.preventDefault();
    event.stopPropagation();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    dragged = false;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    interacted('keyboard');
    const from = settling ?? Math.round(at);
    settle(clamp(from + (event.key === 'ArrowUp' ? -1 : 1), 0, last), SNAP);
  };
  // A native drag of text or an image inside would take the pointer from the drum.
  const onDragStart = (event: DragEvent) => event.preventDefault();
  // A cancelled transition (such as an ancestor hidden mid-roll) ends the roll too, unless a
  // retarget replaced it with another transform transition.
  const onTransitionEnd = (event: TransitionEvent) => {
    const track = host.track();
    if (!track || event.target !== track || event.propertyName !== 'transform' || !roll) return;
    if (
      event.type === 'transitioncancel' &&
      track
        .getAnimations()
        .some(
          (animation) =>
            animation instanceof CSSTransition && animation.transitionProperty === 'transform',
        )
    ) {
      return;
    }
    roll = undefined;
    write(at);
    rest();
    host.settled();
  };

  const listenForRollEnd = () => {
    if (rollEndHeard || !line || !attachment) return;
    rollEndHeard = true;
    const {signal} = attachment;
    line.addEventListener('transitionend', onTransitionEnd, {signal});
    line.addEventListener('transitioncancel', onTransitionEnd, {signal});
  };

  // Gesture listeners wait for first contact: `pointerenter` (a touch fires it before its
  // `pointerdown`), `mouseover` (Firefox's only event when the line moves under a still cursor),
  // `pointerdown` without an enter (dispatched, as in tests), or focus.
  const wake = (event: Event) => {
    if (!line || !attachment) return;
    const {signal} = attachment;
    line.removeEventListener('pointerenter', wake);
    line.removeEventListener('mouseover', wake);
    line.removeEventListener('pointerdown', wake);
    line.removeEventListener('focusin', wake);
    line.addEventListener('pointerenter', onPointerEnter, {signal});
    line.addEventListener('mouseover', onMouseOver, {signal});
    line.addEventListener('pointerleave', onPointerLeave, {signal});
    line.addEventListener('pointerdown', onPointerDown, {signal});
    line.addEventListener('pointermove', onPointerMove, {signal});
    line.addEventListener('pointerup', onPointerUp, {signal});
    line.addEventListener('pointercancel', onLostCapture, {signal});
    line.addEventListener('lostpointercapture', onLostCapture, {signal});
    line.addEventListener('click', onClick, {capture: true, signal});
    line.addEventListener('keydown', onKeyDown, {signal});
    line.addEventListener('dragstart', onDragStart, {signal});
    listenForRollEnd();
    // Replay the waking event.
    if (event instanceof PointerEvent) onPointerEnter(event);
    else if (event.type === 'mouseover') onMouseOver();
    if (event instanceof PointerEvent && event.type === 'pointerdown') onPointerDown(event);
  };

  const attach = (element: HTMLElement) => {
    line = element;
    // Kept: React clears the track's ref before this cleanup runs, such as when <Activity> hides.
    const track = host.track();
    attachment = new AbortController();
    const {signal} = attachment;
    const stopWatching = startWatchingWheel();
    element.addEventListener('pointerenter', wake, {signal});
    element.addEventListener('mouseover', wake, {signal});
    element.addEventListener('pointerdown', wake, {signal});
    element.addEventListener('focusin', wake, {signal});
    return () => {
      stopWatching();
      attachment?.abort();
      attachment = null;
      rollEndHeard = false;
      wheelAttached = false;
      hovered = false;
      turn = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      clearTimeout(holdTimer);
      clearTimeout(wheelTimer);
      clearTimeout(unheldTimer);
      // Its end event would no longer be heard: finish the roll so a replaced item leaves.
      roll = undefined;
      if (track) {
        track.style.transition = '';
        track.style.transform = trackTransform(at);
      }
      host.settled();
      // Shown again (such as by <Activity>), it starts unheld.
      held = false;
      pending = false;
      drag = undefined;
      element.removeAttribute('data-held');
      line = null;
    };
  };

  return {update, attach};
}
