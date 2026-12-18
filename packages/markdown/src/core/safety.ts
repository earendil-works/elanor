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
// scheme. An app's `urlTransform` may also give a path on the page's own site (`/…`): it starts
// with one `/`, so a browser reads it as a path, never as a scheme or another host.

import type {LinkTarget} from './nodes.ts';

declare const safeHrefBrand: unique symbol;

/**
 * A web or mail address (`http:`, `https:`, `mailto:`), or a path on the page's own site (`/…`)
 * that an app's `urlTransform` gave. Only this module makes one.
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

const driveLetter = /^[A-Za-z]:[\\/]/;
const anotherHost = /^[\\/]{2}/;
/** A `.` or `..` segment, its dots percent-encoded or not: `/..//host` resolves to `//host`. */
const dotSegment = /(?:^|[\\/])(?:\.|%2e){1,2}(?:[\\/]|$)/i;

const percentEncoded = (address: string) =>
  address.replace(encoded, (character) =>
    loneSurrogate.test(character) ? '%EF%BF%BD' : encodeURIComponent(character),
  );

/** `href` percent-encoded, or `null` when its scheme, read as a browser reads it, isn't in `schemes`. */
function checked(href: string, schemes: ReadonlySet<string>): SafeHref | null {
  const address = browserAddress(href);
  const name = scheme.exec(address)?.[1]?.toLowerCase();
  if (name === undefined || !schemes.has(name)) return null;
  // SAFETY: the address's scheme is http, https or mailto, read as a browser reads it; encoding
  // changes no character of a scheme, so the address it gives starts with the same one.
  return percentEncoded(address) as SafeHref;
}

/**
 * What a `urlTransform` gave, percent-encoded: an address `checked` allows for `schemes`, or a path
 * on the page's own site. `null` for anything else.
 */
function transformed(url: string | null, schemes: ReadonlySet<string>): SafeHref | null {
  if (url === null) return null;
  const address = browserAddress(url);
  const path = address.split(/[?#]/, 1)[0] ?? '';
  if (!path.startsWith('/') || anotherHost.test(path) || dotSegment.test(path))
    return checked(url, schemes);
  // SAFETY: the address starts with one `/`, not `//` nor `/\`, which a browser reads as another
  // host, and has no `.` or `..` segment, which could resolve to them: a path on the page's own
  // site. Encoding leaves a `/`.
  return percentEncoded(address) as SafeHref;
}

/**
 * An app's say in each address of a text: a link's (written, from a reference definition, or an
 * autolink) or a picture's. In raw HTML an allowlist draws, any other address too: one a page
 * loads, such as a `<source>`'s, as an `image`, and one it opens, such as a `cite`, as a `link`.
 * `url`: the address as the text has it, its character references decoded; a bare `www.…` as
 * `http://www.…`, an email address as `mailto:…`. `defaultUrl`: what Elanor would make of it, or
 * `null` when it would make no link or picture of it. Return `defaultUrl` to keep it, another
 * address in its place, or `null` for none: a link then shows its label, a picture its description,
 * and a local link stays local.
 *
 * Elanor checks what it returns as it checks the text's addresses: a link goes only to a web or mail
 * address, a picture loads only from a web address, and either may go to a path on the page's own
 * site (`/files/chart.png`, never `//host`, nor with a `.` or `..` segment). Anything else counts as
 * `null`. A diagram's links don't go through it.
 *
 * It runs as each block parses, again with each update while a text streams in: keep it pure and
 * cheap. What it throws, `parse` throws; `MarkdownRoot` reports it and makes no address.
 */
export type UrlTransform = (
  url: string,
  kind: 'link' | 'image',
  defaultUrl: SafeHref | null,
) => string | null;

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
 * a mail address. With `urlTransform`, the address it gives, checked.
 */
export function safeSrc(src: string, urlTransform?: UrlTransform): SafeHref | null {
  return safeAddress(src, 'image', urlTransform);
}

/**
 * `url`, an address in raw HTML other than a link's, percent-encoded; or `null` when it isn't a web
 * address. With `urlTransform`, the address it gives for `kind`, checked.
 */
export function safeAddress(
  url: string,
  kind: 'link' | 'image',
  urlTransform?: UrlTransform,
): SafeHref | null {
  const address = checked(url, webSchemes);
  if (urlTransform === undefined) return address;
  return transformed(urlTransform(url, kind, address), webSchemes);
}

/**
 * Where a link goes, `destination` being its address with character references decoded. A web or
 * mail address; a local one: a relative or absolute path, a `#fragment`, a `?query`, a Windows path
 * (`C:\\…`); or `null`, and the link stays text: any other scheme (`javascript:`, `data:`, `file:`,
 * unknown ones), another host without a scheme (`//host`), or nothing. A colon before the first `/`,
 * `?` or `#` reads as a scheme's (as RFC 3986 has it for relative references), so a scheme disguised
 * (`%6Aavascript:`, `ｊavascript:`) is never local either.
 *
 * With `urlTransform`, a link to the address it returns, once checked. Should it return none, or one
 * that fails the check, a local link stays local and any other link stays text.
 */
export function linkTarget(destination: string, urlTransform?: UrlTransform): LinkTarget | null {
  const target = defaultLinkTarget(destination);
  if (urlTransform === undefined) return target;
  const defaultUrl = target?.kind === 'web' ? target.href : null;
  const href = transformed(urlTransform(destination, 'link', defaultUrl), allowedSchemes);
  if (href !== null) return {kind: 'web', href};
  return target?.kind === 'local' ? target : null;
}

function defaultLinkTarget(destination: string): LinkTarget | null {
  const href = safeHref(destination);
  if (href !== null) return {kind: 'web', href};
  const address = browserAddress(destination);
  if (address === '' || anotherHost.test(address)) return null;
  const firstSegment = address.split(/[/?#]/, 1)[0] ?? '';
  if (firstSegment.includes(':') && !driveLetter.test(address)) return null;
  return {kind: 'local', raw: address};
}
