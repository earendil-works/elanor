import {useEffect, useEffectEvent, useState} from 'react';

/** How many drawings each engine keeps: enough for the formulas and diagrams of a conversation. */
const kept = 256;

/** Drawn markup by engine, and by what was drawn, the least recently used dropped first. */
const drawings = new WeakMap<WeakKey, Map<string, string | null>>();

function drawingsOf(engine: WeakKey): Map<string, string | null> {
  let cache = drawings.get(engine);
  if (cache === undefined) {
    cache = new Map();
    drawings.set(engine, cache);
  }
  return cache;
}

function cached(engine: WeakKey, key: string): string | null | undefined {
  const cache = drawingsOf(engine);
  const markup = cache.get(key);
  if (markup !== undefined) {
    cache.delete(key);
    cache.set(key, markup);
  }
  return markup;
}

function keep(engine: WeakKey, key: string, markup: string | null): void {
  const cache = drawingsOf(engine);
  cache.delete(key);
  cache.set(key, markup);
  for (const oldest of cache.keys()) {
    if (cache.size <= kept) break;
    cache.delete(oldest);
  }
}

/**
 * Where a drawing is: `loading` until the engine answers, `drawn` with its markup, or `source`
 * when there's no engine, it can't draw this, or it failed.
 */
export type Drawing =
  | {readonly state: 'loading'}
  | {readonly state: 'drawn'; readonly markup: string}
  | {readonly state: 'source'};

const loading: Drawing = {state: 'loading'};
const source: Drawing = {state: 'source'};

const toDrawing = (markup: string | null): Drawing =>
  markup === null ? source : {state: 'drawn', markup};

interface Drawn {
  readonly engine: WeakKey;
  readonly key: string;
  readonly markup: string | null;
}

/**
 * What `draw` makes of `key` with `engine`. A drawing the engine made before shows at once, also
 * on mount; else the source shows until the engine answers. A failure is reported and keeps the
 * source. `draw` must give the same drawing for the same engine and key.
 */
export function useDrawing<Engine extends WeakKey>(
  engine: Engine | undefined,
  key: string,
  draw: (engine: Engine) => Promise<string | null>,
): Drawing {
  const [drawn, setDrawn] = useState<Drawn>();
  const drawNow = useEffectEvent(draw);

  useEffect(() => {
    if (engine === undefined || cached(engine, key) !== undefined) return undefined;
    // A drawing that resolves after the key changed must not replace the current one.
    let current = true;
    drawNow(engine).then(
      (markup) => {
        keep(engine, key, markup);
        if (current) setDrawn({engine, key, markup});
      },
      (error) => {
        reportError(error);
        if (current) setDrawn({engine, key, markup: null});
      },
    );
    return () => {
      current = false;
    };
  }, [engine, key]);

  if (engine === undefined) return source;
  if (drawn?.engine === engine && drawn.key === key) return toDrawing(drawn.markup);
  const markup = cached(engine, key);
  return markup === undefined ? loading : toDrawing(markup);
}
