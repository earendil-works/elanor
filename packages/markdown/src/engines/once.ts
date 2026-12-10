/** A library or renderer loaded once: on first use, again after a failure. */
export interface LoadedOnce<Value> {
  /** The value, loading it on the first call. A failed load rejects, and the next call tries again. */
  readonly get: () => Promise<Value>;
  /** The value, once loaded. */
  readonly now: () => Value | undefined;
}

export function loadedOnce<Value>(load: () => Promise<Value>): LoadedOnce<Value> {
  let value: Value | undefined;
  let loading: Promise<Value> | undefined;
  const get = () => {
    if (value !== undefined) return Promise.resolve(value);
    if (loading !== undefined) return loading;
    // Also a `load` that throws at once gives a rejected promise.
    const loadingNow = Promise.resolve().then(load);
    loading = loadingNow;
    loadingNow.then(
      (loadedNow) => {
        value = loadedNow;
      },
      () => {
        // Whoever asked gets the failure; the next call loads again.
        loading = undefined;
      },
    );
    return loadingNow;
  };
  return {get, now: () => value};
}
