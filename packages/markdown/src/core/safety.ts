declare const safeHrefBrand: unique symbol;

/** A web or mail address (`http:`, `https:`, `mailto:`). Only `safeHref` makes one. */
export type SafeHref = string & {readonly [safeHrefBrand]: true};

/**
 * `href` as a link's or a picture's address, or `null` when it isn't a web or mail address: then the
 * link stays text.
 */
export function safeHref(href: string): SafeHref | null {
  throw new Error(`not implemented: safeHref(${JSON.stringify(href)})`);
}
