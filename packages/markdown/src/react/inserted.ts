import {useEffect, useLayoutEffect, useMemo, useRef} from 'react';

import type {TrustedMarkup, TrustedTypesPolicy} from '../engines/index.ts';
import {styleMark} from './styles-aside.ts';

/** Markup an engine drew as it goes into the page: what a Trusted Types policy made, or a string. */
export type InsertedMarkup = TrustedMarkup | string;

/** Markup an engine drew, as it goes into the page, or why it doesn't. */
export type Inserted =
  | {readonly html: InsertedMarkup; readonly refusal: null}
  | {readonly html: null; readonly refusal: Error};

/** The page's Trusted Types, as far as this file reads them; TypeScript's DOM types lack them. */
declare const trustedTypes: {readonly defaultPolicy: {readonly name: string} | null};

/**
 * `markup` as React would insert it as a string, or the `TypeError` the page throws at it: a page
 * that enforces Trusted Types takes no string, unless its default policy does. Tried in a
 * template, whose content is inert: nothing in it loads or runs. Without a default policy, an
 * empty string tells as much as the markup; with one, the policy decides on the markup itself.
 * Without Trusted Types, as on a server, there's nothing to try.
 */
function asString(markup: string): string {
  if ('document' in globalThis && 'trustedTypes' in globalThis) {
    document.createElement('template').innerHTML =
      trustedTypes.defaultPolicy === null ? '' : markup;
  }
  return markup;
}

/**
 * What `policy` makes of `markup`, as it goes in: a policy may give a string, which the page takes
 * as it takes any string; without a policy, `markup` as a string.
 */
function insertable(markup: string, policy: TrustedTypesPolicy | undefined) {
  const made = policy?.createHTML(markup);
  if (made === undefined) return asString(markup);
  // A string is its own `toString()`; a `TrustedHTML` isn't.
  return made === made.toString() ? asString(made.toString()) : made;
}

/**
 * `markup` as it goes into the page: what `check` lets through, made insertable by the engine's
 * Trusted Types `policy`, or as a string where the page takes one; or the error any of them threw,
 * for which the part shows its source. The error is reported once, also where StrictMode runs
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
      return {html: insertable(markup, policy), refusal: null};
    } catch (thrown) {
      // Whatever a policy throws, an error that says so.
      const refusal = thrown instanceof Error ? thrown : new Error(refused, {cause: thrown});
      return {html: null, refusal};
    }
  }, [markup, policy, check, refused]);
  useReportedOnce(inserted?.refusal ?? null);
  return inserted;
}

/** Sets `own`'s own `style` attribute again, and each marked element's style, through the CSSOM. */
function applyStyles(own: Element, styles: readonly string[] | undefined) {
  // Set through the CSSOM, the declarations write the attribute again, in its place.
  if (own.hasAttribute('style') && 'style' in own && own.style instanceof CSSStyleDeclaration) {
    own.style.cssText = own.getAttribute('style') ?? '';
  }
  for (const element of own.querySelectorAll(`[${styleMark}]`)) {
    const style = styles?.[Number(element.getAttribute(styleMark))];
    element.removeAttribute(styleMark);
    if (style === undefined || !('style' in element)) continue;
    if (element.style instanceof CSSStyleDeclaration) element.style.cssText = style;
  }
}

/**
 * For the element a part inserts `markup` into, `own`. Once the markup is in, each element marked in
 * it (`stylesAside`) gets its style through the CSSOM, and the part its own `style` attribute
 * again: a page whose CSP allows no `'unsafe-inline'` styles refuses, and reports, styles written
 * in markup, also in server-rendered HTML, and applies those set through the CSSOM. They're the
 * markup's own styles, which whatever checked the markup has checked, and the part's, which keep
 * the markup in its box. Runs again when the markup changes.
 */
export function useStylesApplied(
  own: Element | null,
  markup: InsertedMarkup | null,
  styles: readonly string[] | undefined,
): void {
  useLayoutEffect(() => {
    if (own !== null) applyStyles(own, styles);
  }, [own, markup, styles]);
}

/**
 * Reports `error` once, also where StrictMode runs effects twice as the part mounts: each error
 * object once for each part that shows it.
 */
export function useReportedOnce(error: Error | null): void {
  const reported = useRef<Error | null>(null);
  useEffect(() => {
    if (error === null || reported.current === error) return;
    reported.current = error;
    reportError(error);
  }, [error]);
}
