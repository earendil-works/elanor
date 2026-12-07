// What `mermaidDiagrams` changes in Mermaid's SVG so that `Diagram`'s check passes it: Mermaid
// writes markup the check rejects, and the check rejects a whole drawing for any of it. `Diagram`
// gives the drawing's ids a prefix of their own. Mermaid writes its markup as a browser serializes
// it, with double-quoted attributes.

/** A link's start tag, and an address in it. */
const linkTag = /<a\b(?:\s+[^\s"'>/=]+="[^"]*")*\s*\/?>/g;
const address = /\s(?:xlink:)?href="([^"]*)"/g;

/** Addresses a link may go to, as in the text around the diagram. */
const linkable = /^(?:https?|mailto):/i;

/**
 * Mermaid's `svg` without what the check rejects:
 *
 * - Links go only to web and mail addresses; a link elsewhere is text.
 * - Its style has no animations, whose names would be the page's.
 * - Filters, which classic diagrams don't use, are gone; so is text that falls back from HTML to
 *   SVG, which shows its SVG.
 */
export function withoutRejected(svg: string): string {
  return svg
    .replaceAll(/<filter\b[^>]*>[\s\S]*?<\/filter>/g, '')
    .replaceAll(
      /<switch>[\s\S]*?<\/switch>/g,
      (fallback) => /<text\b[\s\S]*<\/text>/.exec(fallback)?.[0] ?? '',
    )
    .replace(/<style>[^<]*<\/style>/, (style) =>
      style.replaceAll(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, ''),
    )
    .replaceAll(linkTag, (tag) =>
      tag.replaceAll(address, (attribute, value: string) =>
        linkable.test(value) ? attribute : '',
      ),
    );
}
