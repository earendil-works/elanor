declare const safeHrefBrand: unique symbol;

/** A web or mail address (`http:`, `https:`, `mailto:`). Only `safeHref` makes one. */
export type SafeHref = string & {readonly [safeHrefBrand]: true};

const webOrMail = /^(?:https?:|mailto:)/i;

// What CommonMark's reference implementation leaves as it is in an address; anything else is
// percent-encoded, a `%` too unless it starts an escape.
const encoded = /%(?![0-9A-Fa-f]{2})|[^A-Za-z0-9;/?:@&=+$,\-_.!~*'()#%]/gu;
const loneSurrogate = /^[\uD800-\uDFFF]$/u;

/**
 * `href` as a link's or a picture's address, percent-encoded, or `null` when it isn't a web or mail
 * address: then the link stays text.
 */
export function safeHref(href: string): SafeHref | null {
  const address = href.trim();
  if (!webOrMail.test(address)) return null;
  const normalized = address.replace(encoded, (character) =>
    loneSurrogate.test(character) ? '%EF%BF%BD' : encodeURIComponent(character),
  );
  // SAFETY: a web or mail address, checked above; encoding keeps its scheme.
  return normalized as SafeHref;
}
