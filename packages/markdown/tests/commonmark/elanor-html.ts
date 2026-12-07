// The specs' expected HTML as Elanor shows it, and Elanor's local links as the specs write them, so
// that examples with links to anything but web and mail addresses compare too. Elanor makes no link
// to anything else: a local one keeps its address for the app (`<span data-local>`, written here as
// the specs' `<a href>`, its title dropped), and any other shows its label alone. A picture from
// anything but a web address shows its description.
import {linkTarget, safeHref} from '../../src/core/safety.ts';

const escapeHtml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const unescapeHtml = (html: string): string =>
  html
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');

const webLink = /^(?:https?|mailto):/i;
const webPicture = /^https?:/i;

/** The expected HTML, with links and pictures Elanor doesn't make as Elanor shows them. */
export function asElanorShows(expected: string): string {
  return expected
    .replaceAll(/<img src="([^"]*)" alt="([^"]*)"(?: title="[^"]*")? \/>/g, (picture, src, alt) =>
      webPicture.test(unescapeHtml(src)) ? picture : alt,
    )
    .replaceAll(/<a href="([^"]*)"(?: title="[^"]*")?>(.*?)<\/a>/gs, (link, href, label) => {
      const address = unescapeHtml(href);
      if (webLink.test(address)) return link;
      return linkTarget(address)?.kind === 'local' ? `<a href="${href}">${label}</a>` : label;
    });
}

/** The address as the specs write it: percent-encoded as Elanor encodes a web address. */
function encoded(raw: string): string {
  // `safeHref` encodes only an address with a web scheme, and changes no character of it.
  return safeHref(`http:${raw}`)?.slice('http:'.length) ?? raw;
}

/** Elanor's HTML, with each local link as the specs write a link. */
export function asSpecWrites(actual: string): string {
  const closing: string[] = [];
  return actual.replaceAll(/<span( data-local="([^"]*)")?[^>]*>|<\/span>/g, (tag, local, raw) => {
    if (tag === '</span>') return closing.pop() ?? tag;
    closing.push(local === undefined ? '</span>' : '</a>');
    return local === undefined ? tag : `<a href="${escapeHtml(encoded(unescapeHtml(raw)))}">`;
  });
}
