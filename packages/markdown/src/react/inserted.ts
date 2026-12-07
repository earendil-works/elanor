import {useEffect, useMemo, useRef} from 'react';

import type {TrustedMarkup, TrustedTypesPolicy} from '../engines/index.ts';

/** Markup an engine drew, as it goes into the page, or why it doesn't. */
export type Inserted =
  | {readonly html: TrustedMarkup | string; readonly refusal: null}
  | {readonly html: null; readonly refusal: Error};

/**
 * `markup` as it goes into the page: what `check` lets through, made insertable by the engine's
 * Trusted Types `policy`; or the error either threw, for which the part shows its source. The error is reported once, also where StrictMode runs
 * effects twice as the part mounts. They run once for each markup, not on every render: `check`
 * must be the same function each time.
 */
export function useInserted(
  markup: string | null,
  policy: TrustedTypesPolicy | undefined,
  check: (markup: string) => void,
  refused: string,
): Inserted | null {
  const inserted = useMemo((): Inserted | null => {
    if (markup === null) return null;
    try {
      check(markup);
      return {html: policy?.createHTML(markup) ?? markup, refusal: null};
    } catch (thrown) {
      // Whatever a policy throws, an error that says so.
      const refusal = thrown instanceof Error ? thrown : new Error(refused, {cause: thrown});
      return {html: null, refusal};
    }
  }, [markup, policy, check, refused]);
  const refusal = inserted?.refusal ?? null;
  const reported = useRef<Error | null>(null);
  useEffect(() => {
    if (refusal === null || reported.current === refusal) return;
    reported.current = refusal;
    reportError(refusal);
  }, [refusal]);
  return inserted;
}
