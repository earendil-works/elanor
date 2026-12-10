// Markup's `style` attributes, kept aside until the markup is in the page: a page whose CSP allows no
// `'unsafe-inline'` styles refuses each one in markup, and reports it, but applies a style set
// through the CSSOM. The markup keeps a mark in each one's place, which names its style.
import {decodeReferences} from '../core/references.ts';

/** The attribute that marks an element whose style is kept aside: the style's index. */
export const styleMark = 'data-markdown-style';

/** Markup with its `style` attributes marked, and the styles, by their marks. */
export interface StylesAside {
  readonly markup: string;
  readonly styles: readonly string[];
}

// HTML's white space: a no-break space or a vertical tab is none.
const space = '[\\t\\n\\f\\r ]';
// What follows a tag's name to its `>`: a quote opens a value only right after `=` (and spaces), and
// a value so opened ends only at its closing quote.
const tagRest = `(?:=${space}*"[^"]*"|=${space}*'[^']*'|=(?!${space}*["'])|[^>=])*`;
// What HTML reads from a `<`, in turn: a comment, to `-->` or `--!>` (`<!-->` is one); a comment of
// `<!` or `<?` to its `>`; an end tag; an element whose content is text, whole; a start tag, with
// what follows its name; or a tag that never ends, as with a quote never closed, which takes the
// rest of the markup and makes nothing. Anything else is text, which keeps its characters.
const rawText = 'script|style|textarea|title|xmp|iframe|noembed|noframes|noscript|plaintext';
const markup = new RegExp(
  [
    '<!--(?:-?>|[\\s\\S]*?--!?>|[\\s\\S]*$)',
    '<[!?][^>]*(?:>|$)',
    `</[A-Za-z][^\\t\\n\\f\\r />]*${tagRest}>`,
    `<(${rawText})(?=[\\t\\n\\f\\r />])(${tagRest})>([\\s\\S]*?(?:</\\1(?=[\\t\\n\\f\\r />])${tagRest}>|$))`,
    `<([A-Za-z][^\\t\\n\\f\\r />]*)(${tagRest})>`,
    '</?[A-Za-z][\\s\\S]*$',
  ].join('|'),
  'gi',
);
// An attribute as HTML reads one: after spaces or slashes, or none after a quoted value, a name to
// a space, a slash, `=` or the tag's end, and its value, quoted or to a space.
const attribute = new RegExp(
  `[\\t\\n\\f\\r /]*([^\\t\\n\\f\\r />][^\\t\\n\\f\\r />=]*)(?:${space}*=${space}*(?:"([^"]*)"|'([^']*)'|([^\\t\\n\\f\\r >]*)))?`,
  'y',
);

/**
 * `html` with each start tag's `style` attribute in its own place as a mark, and the styles, as the
 * page would read them. Reads start tags as HTML does, and leaves text, comments and the content of
 * elements such as `textarea` as they are. Refuses, with a `TypeError`, HTML with an attribute that
 * is a mark, which could name a style for another element: only these name a style.
 */
export function stylesAside(html: string): StylesAside {
  const styles: string[] = [];
  let refused = false;
  /** A start tag, its style aside: `null` for one with a mark of its own. */
  const tagAside = (name: string, attributes: string): string | null => {
    let style: string | undefined;
    let kept = '';
    attribute.lastIndex = 0;
    let end = 0;
    for (
      let found = attribute.exec(attributes);
      found !== null && found[0] !== '';
      found = attribute.exec(attributes)
    ) {
      end = attribute.lastIndex;
      const [written, attributeName = '', double, single, bare] = found;
      // As HTML reads a name: its ASCII letters in lower case, and only those.
      const read = attributeName.replaceAll(/[A-Z]+/g, (letters) => letters.toLowerCase());
      if (read === styleMark) return null;
      if (read === 'style') {
        // The first, as the page keeps the first of an attribute.
        style ??= decodeReferences(double ?? single ?? bare ?? '');
      } else {
        // Its own separator, also where it followed a quoted value that's gone.
        kept += /^[\t\n\f\r /]/.test(written) ? written : ` ${written}`;
      }
    }
    // What's left: spaces and a slash before the `>`, which stays its last.
    const rest = attributes.slice(end);
    if (style === undefined) return `<${name}${kept}${rest}>`;
    styles.push(style);
    return `<${name}${kept} ${styleMark}="${styles.length - 1}"${rest}>`;
  };
  const marked = html.replaceAll(
    markup,
    (
      whole: string,
      rawName?: string,
      rawAttributes = '',
      rawContent = '',
      name?: string,
      attributes = '',
    ) => {
      const tagName = rawName ?? name;
      if (tagName === undefined) return whole;
      const tag = tagAside(tagName, rawName === undefined ? attributes : rawAttributes);
      if (tag === null) refused = true;
      return tag === null ? whole : tag + (rawName === undefined ? '' : rawContent);
    },
  );
  if (refused) {
    throw new TypeError(`A formula's HTML has its own ${styleMark}, so it shows as its TeX.`);
  }
  return {markup: marked, styles};
}
