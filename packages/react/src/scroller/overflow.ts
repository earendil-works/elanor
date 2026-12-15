import {observeSize} from '../utils/observe-size.ts';

/** The role, name and tab index the markup or your props give a scroller. */
export interface ScrollerAttributes {
  readonly role: string | null;
  readonly 'aria-label': string | null;
  readonly 'aria-labelledby': string | null;
  readonly tabindex: string | null;
}

interface State {
  attributes: ScrollerAttributes;
  /** Whether it overflows on each axis; `null` until the observer first reports it. */
  overflow: {readonly x: boolean; readonly y: boolean} | null;
}

// The authored attributes and the overflow of each bound scroller.
const states = new WeakMap<HTMLElement, State>();
const bindings = new WeakMap<HTMLElement, {count: number; readonly stop: () => void}>();

function attributesOf(element: HTMLElement): ScrollerAttributes {
  return {
    role: element.getAttribute('role'),
    'aria-label': element.getAttribute('aria-label'),
    'aria-labelledby': element.getAttribute('aria-labelledby'),
    tabindex: element.getAttribute('tabindex'),
  };
}

function write(element: HTMLElement, {attributes, overflow}: State): void {
  const overflowing = overflow === null ? null : overflow.x || overflow.y;
  const named = Boolean(attributes['aria-label'] || attributes['aria-labelledby']);
  const unnamed = overflowing === false && named && attributes.role === 'region';
  const tabindex = attributes.tabindex ?? (overflowing === null ? null : overflowing ? '0' : '-1');
  const values = {
    role: unnamed ? null : attributes.role,
    'aria-label': unnamed ? null : attributes['aria-label'],
    'aria-labelledby': unnamed ? null : attributes['aria-labelledby'],
    tabindex,
    'data-has-overflow-x': overflow?.x ? '' : null,
    'data-has-overflow-y': overflow?.y ? '' : null,
  } satisfies Record<string, string | null>;
  for (const [name, value] of Object.entries(values)) {
    if (element.getAttribute(name) === value) continue;
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }
}

// Every scroller reads its range in the shared observer's callback, after layout. The writes wait
// for a microtask after it, so no read follows a write.
const pending = new Set<HTMLElement>();

function flush(): void {
  const elements = [...pending];
  pending.clear();
  for (const element of elements) {
    const state = states.get(element);
    if (state && bindings.has(element)) write(element, state);
  }
}

function queueWrite(element: HTMLElement): void {
  if (pending.size === 0) queueMicrotask(flush);
  pending.add(element);
}

/**
 * Keeps a scroller a tab stop and, named, a `region` only while its content overflows, and marks
 * `data-has-overflow-x` and `data-has-overflow-y`. It reads no layout itself: it measures the
 * scroller once the shared resize observer reports it or one of its children, after layout, and
 * writes the changes in a microtask. A second binding of the same element shares the first. The
 * last one released puts the authored attributes back. Without `ResizeObserver`, it does nothing.
 * Returns the function that releases this binding.
 */
export function watchOverflow(element: HTMLElement): () => void {
  // Such as jsdom: the markup's attributes stay.
  if (!('ResizeObserver' in globalThis)) return () => {};
  const bound = bindings.get(element);
  let released = false;
  const release = (): void => {
    if (released) return;
    released = true;
    const binding = bindings.get(element);
    if (!binding || --binding.count > 0) return;
    binding.stop();
    bindings.delete(element);
    pending.delete(element);
    // The markup as authored, so a binding again reads what the page sets from then on.
    const state = states.get(element);
    if (state) write(element, {attributes: state.attributes, overflow: null});
    states.delete(element);
  };
  if (bound) {
    bound.count++;
    return release;
  }
  const state: State = {attributes: attributesOf(element), overflow: null};
  states.set(element, state);
  const measure = (): void => {
    const x = element.scrollWidth > element.clientWidth;
    const y = element.scrollHeight > element.clientHeight;
    if (state.overflow?.x === x && state.overflow.y === y) return;
    state.overflow = {x, y};
    queueWrite(element);
  };
  // The content too, so content that grows in a scroller of a fixed size counts.
  const stop = observeSize([element, ...element.children], measure);
  bindings.set(element, {count: 1, stop});
  return release;
}

/** Takes new attributes for a bound scroller, such as a name your props changed, and writes them. */
export function setScrollerAttributes(element: HTMLElement, attributes: ScrollerAttributes): void {
  const state = states.get(element);
  if (!state) return;
  state.attributes = attributes;
  write(element, state);
}
