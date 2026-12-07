/** The new border-box block sizes of a caller's elements that resized in one frame. */
export type SizeCallback = (blockSizes: ReadonlyMap<Element, number>) => void;

// A plain Map: the function observeSize() returns removes every entry it adds.
const callbacks = new Map<Element, SizeCallback>();
let observer: ResizeObserver | undefined;

// Module level on purpose: created inside observeSize(), it would share that call's closure context
// with the returned cleanup, which holds `elements`, and keep the first caller's elements alive.
function onResize(entries: readonly ResizeObserverEntry[]): void {
  const batches = new Map<SizeCallback, Map<Element, number>>();
  for (const entry of entries) {
    const callback = callbacks.get(entry.target);
    const size = entry.borderBoxSize[0]?.blockSize;
    if (!callback || size === undefined) continue;
    const batch = batches.get(callback) ?? new Map<Element, number>();
    batch.set(entry.target, size);
    batches.set(callback, batch);
  }
  for (const [callback, batch] of batches) callback(batch);
}

/**
 * Calls `callback` when `elements` resize, once a frame with the sizes of those that did, through
 * one `ResizeObserver` for every caller on the page. Like any `ResizeObserver`, it also reports
 * each element once after it starts observing. Returns the function that stops it.
 */
export function observeSize(elements: readonly Element[], callback: SizeCallback): () => void {
  observer ??= new ResizeObserver(onResize);
  for (const element of elements) {
    callbacks.set(element, callback);
    observer.observe(element);
  }
  return () => {
    for (const element of elements) {
      observer?.unobserve(element);
      callbacks.delete(element);
    }
  };
}
