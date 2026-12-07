// Which addresses become links and pictures: web and mail addresses only (the Markdown spec). This
// module is the only one that makes a `SafeHref`. A link to something local, a path or a fragment,
// keeps its destination for the app to draw, but never as an address.
//
// The check reads an address as a browser does (the URL Standard's basic URL parser): it drops the
// spaces and C0 control characters around it and every tab and line break in it, then takes the
// scheme, case-insensitively, up to the first `:`. A browser doesn't decode character references or
// percent-encoding in a scheme: `parse` decodes the references Markdown has (`&#106;avascript:`) before
// it asks, and an address whose scheme is percent-encoded has no scheme.
//
// What it returns starts with the scheme it checked, so whatever reads the address later finds that
// scheme.

import type {LinkTarget} from './nodes.ts';

declare const safeHrefBrand: unique symbol;

/**
 * A web or mail address (`http:`, `https:`, `mailto:`). Only `safeHref` and `safeSrc`, which allows
 * web addresses only, make one.
 */
export type SafeHref = string & {readonly [safeHrefBrand]: true};

const webSchemes: ReadonlySet<string> = new Set(['http', 'https']);
const allowedSchemes: ReadonlySet<string> = new Set([...webSchemes, 'mailto']);

const tabsAndLineBreaks = /[\t\n\r]/g;
const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/;

// What CommonMark's reference implementation leaves as it is in an address; anything else is
// percent-encoded, a `%` too unless it starts an escape.
const encoded = /%(?![0-9A-Fa-f]{2})|[^A-Za-z0-9;/?:@&=+$,\-_.!~*'()#%]/gu;
const loneSurrogate = /^[\uD800-\uDFFF]$/u;

/** `href` as a browser reads it: without spaces and C0 controls around it, or tabs and line breaks. */
function browserAddress(href: string): string {
  const spaceOrControl = (index: number) => href.charCodeAt(index) <= 0x20;
  let start = 0;
  let end = href.length;
  while (start < end && spaceOrControl(start)) start++;
  while (end > start && spaceOrControl(end - 1)) end--;
  return href.slice(start, end).replace(tabsAndLineBreaks, '');
}

/** `href` percent-encoded, or `null` when its scheme, read as a browser reads it, isn't in `schemes`. */
function checked(href: string, schemes: ReadonlySet<string>): SafeHref | null {
  const address = browserAddress(href);
  const name = scheme.exec(address)?.[1]?.toLowerCase();
  if (name === undefined || !schemes.has(name)) return null;
  const normalized = address.replace(encoded, (character) =>
    loneSurrogate.test(character) ? '%EF%BF%BD' : encodeURIComponent(character),
  );
  // SAFETY: the address's scheme is http, https or mailto, read as a browser reads it; encoding
  // changes no character of a scheme, so `normalized` starts with the same one.
  return normalized as SafeHref;
}

/**
 * `href`, with its character references decoded, as a link's address, percent-encoded; or `null`
 * when it isn't a web or mail address: then the link stays text.
 */
export function safeHref(href: string): SafeHref | null {
  return checked(href, allowedSchemes);
}

/**
 * `src`, with its character references decoded, as a picture's address, percent-encoded; or `null`
 * when it isn't a web address: then the picture stays its description. A picture never loads from
 * a mail address.
 */
export function safeSrc(src: string): SafeHref | null {
  return checked(src, webSchemes);
}

const driveLetter = /^[A-Za-z]:[\\/]/;
const anotherHost = /^[\\/]{2}/;

/**
 * Where a link goes, `destination` being its address with character references decoded. A web or
 * mail address; a local one: a relative or absolute path, a `#fragment`, a `?query`, a Windows path
 * (`C:\\…`); or `null`, and the link stays text: any other scheme (`javascript:`, `data:`, `file:`,
 * unknown ones), another host without a scheme (`//host`), or nothing. A colon before the first `/`,
 * `?` or `#` reads as a scheme's (as RFC 3986 has it for relative references), so a scheme disguised
 * (`%6Aavascript:`, `ｊavascript:`) is never local either.
 */
export function linkTarget(destination: string): LinkTarget | null {
  const href = safeHref(destination);
  if (href !== null) return {kind: 'web', href};
  const address = browserAddress(destination);
  if (address === '' || anotherHost.test(address)) return null;
  const firstSegment = address.split(/[/?#]/, 1)[0] ?? '';
  if (firstSegment.includes(':') && !driveLetter.test(address)) return null;
  return {kind: 'local', raw: address};
}
