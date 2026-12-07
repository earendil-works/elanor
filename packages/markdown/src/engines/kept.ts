/** How many results an engine keeps by default: enough for the diagrams or code of a conversation. */
const defaultSize = 256;

export interface EngineOptions {
  /**
   * How many results the engine keeps, the least recently used dropped first. Defaults to 256; `0`
   * keeps none.
   */
  readonly size?: number | undefined;
}

/** Results by key: the ones made, the least recently used dropped first, and the ones on the way. */
export interface Kept<Result> {
  /** The result made for `key`, `null` for one that can't be made, or `undefined` if none yet. */
  readonly peek: (key: string) => Result | null | undefined;
  /** The result for `key`: the one kept, the one on the way, or the one `make` makes. */
  /**
   * The result for `key`: the one kept, the one on the way, or the one `make` makes, kept unless
   * `keeps` says otherwise.
   */
  readonly get: (
    key: string,
    make: () => Promise<Result | null>,
    keeps?: () => boolean,
  ) => Promise<Result | null>;
}

export function kept<Result>({size = defaultSize}: EngineOptions = {}): Kept<Result> {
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

  const peek = (key: string) => {
    const result = made.get(key);
    // Using a result makes it the most recent.
    if (result !== undefined) keep(key, result);
    return result;
  };

  const get = (key: string, make: () => Promise<Result | null>, keeps = () => true) => {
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
        if (keeps()) keep(key, madeNow);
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
