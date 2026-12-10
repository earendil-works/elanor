export interface EngineOptions {
  /**
   * How many results the engine keeps, the least recently used dropped first: by default 256 for a
   * diagram engine, and 64 for a highlighter engine, whose results weigh more. `0` keeps none.
   */
  readonly size?: number | undefined;
}

/** Results by key: the ones made, the least recently used dropped first, and the ones on the way. */
export interface Kept<Result> {
  /** The result made for `key`, `null` for one that can't be made, or `undefined` if none yet. */
  readonly peek: (key: string) => Result | null | undefined;
  /** The result for `key`: the one kept, the one on the way, or the one `make` makes, kept. */
  readonly get: (key: string, make: () => Promise<Result | null>) => Promise<Result | null>;
}

/** Results by key, as many as `options` say, else `defaultSize`. */
export function kept<Result>(
  options: EngineOptions | undefined,
  defaultSize: number,
): Kept<Result> {
  const size = options?.size ?? defaultSize;
  if (!Number.isInteger(size) || size < 0) {
    throw new RangeError(`An engine keeps a whole number of results, not ${size}.`);
  }
  const made = new Map<string, Result | null>();
  const coming = new Map<string, Promise<Result | null>>();

  const keep = (key: string, result: Result | null) => {
    made.delete(key);
    made.set(key, result);
    for (const oldest of made.keys()) {
      if (made.size <= size) break;
      made.delete(oldest);
    }
  };

  // A part peeks as it renders, also in a render React repeats or discards: a peek only moves a
  // result it has to the most recent, never adds or drops one, and nothing renders by the order.
  const peek = (key: string) => {
    const result = made.get(key);
    // Using a result makes it the most recent.
    if (result !== undefined) keep(key, result);
    return result;
  };

  const get = (key: string, make: () => Promise<Result | null>) => {
    const result = peek(key);
    if (result !== undefined) return Promise.resolve(result);
    const already = coming.get(key);
    if (already !== undefined) return already;
    // Also a `make` that throws at once gives a rejected promise.
    const making = Promise.resolve().then(make);
    coming.set(key, making);
    making.then(
      (madeNow) => {
        coming.delete(key);
        keep(key, madeNow);
      },
      () => {
        // A failure isn't kept: whoever asked gets it, and the next request tries again.
        coming.delete(key);
      },
    );
    return making;
  };

  return {peek, get};
}
