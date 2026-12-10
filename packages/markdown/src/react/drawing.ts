import {useEffect, useEffectEvent, useState} from 'react';

/**
 * Where a drawing is: `loading` until the engine answers, `drawn` with what it made, or `source`
 * when there's no engine, it can't draw this, or it failed.
 */
export type Drawing<Result> =
  | {readonly state: 'loading'}
  | {readonly state: 'drawn'; readonly result: Result}
  | {readonly state: 'source'};

const loading = {state: 'loading'} as const;
const source = {state: 'source'} as const;

interface Drawn<Result> {
  readonly engine: WeakKey;
  readonly key: string;
  readonly result: Result | null;
}

/** What the engine has for this drawing at once; `undefined` also when it fails to tell. */
function peekNow<Engine, Result>(
  engine: Engine,
  peek: (engine: Engine) => Result | null | undefined,
): Result | null | undefined {
  try {
    return peek(engine);
  } catch {
    // The effect draws instead, and reports what fails.
    return undefined;
  }
}

export interface DrawingOptions {
  /**
   * The drawings of one thing, such as a diagram at each width: while the drawing for `key` is on
   * its way, the last one of the group shown shows on, never the source.
   */
  readonly group?: string | undefined;
  /** Whether `draw` may draw yet, such as once a diagram knows its width: until then, `peek` only. */
  readonly ready?: boolean | undefined;
}

/** The last drawing shown, of its group. */
interface Shown<Result> {
  readonly engine: WeakKey;
  readonly group: string;
  readonly result: Result;
}

/**
 * What `engine` draws for `key`. What `peek` gives at once shows at once, also on mount; else the
 * source shows until `draw` answers, or the last drawing of its `group`. A failure is reported and
 * keeps the source. `peek` and `draw` must give the same drawing for the same engine and key.
 */
export function useDrawing<Engine extends WeakKey, Result>(
  engine: Engine | undefined,
  key: string,
  peek: (engine: Engine) => Result | null | undefined,
  draw: (engine: Engine) => Promise<Result | null>,
  {group, ready = true}: DrawingOptions = {},
): Drawing<Result> {
  const [drawn, setDrawn] = useState<Drawn<Result>>();
  const [shown, setShown] = useState<Shown<Result>>();
  const drawNow = useEffectEvent(draw);

  let result: Result | null | undefined = null;
  if (engine !== undefined) {
    result = drawn?.engine === engine && drawn.key === key ? drawn.result : peekNow(engine, peek);
  }
  const answered = result !== undefined;
  // React's way to keep what the last render showed: it renders again at once, before children.
  if (
    engine !== undefined &&
    group !== undefined &&
    result !== undefined &&
    result !== null &&
    (shown?.result !== result || shown.group !== group || shown.engine !== engine)
  ) {
    setShown({engine, group, result});
  }

  useEffect(() => {
    if (engine === undefined || answered || !ready) return undefined;
    // A drawing that resolves after the key changed must not replace the current one.
    let current = true;
    const settle = (made: Result | null) => {
      if (current) setDrawn({engine, key, result: made});
    };
    Promise.resolve()
      .then(() => drawNow(engine))
      .then(settle, (error) => {
        reportError(error);
        settle(null);
      });
    return () => {
      current = false;
    };
  }, [engine, key, answered, ready]);

  if (result === undefined) {
    if (shown === undefined || group === undefined) return loading;
    return shown.engine === engine && shown.group === group
      ? {state: 'drawn', result: shown.result}
      : loading;
  }
  return result === null ? source : {state: 'drawn', result};
}
