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

// What HTML reads from a `<`, in turn: a comment; an element whose content is text, whole; or a start
// tag, its attributes to its `>`, outside quotes. Anything else is text, which keeps its characters.
const rawText = 'script|style|textarea|title|xmp|iframe|noembed|noframes|noscript|plaintext';
const markup = new RegExp(
  [
    '<!--[\\s\\S]*?(?:-->|$)',
    `<(${rawText})\\b[^>]*>[\\s\\S]*?(?:</\\1\\s*>|$)`,
    '<([A-Za-z][^\\s/>]*)((?:[^>"\']|"[^"]*"|\'[^\']*\')*)>',
  ].join('|'),
  'gi',
);
// An attribute as HTML reads one: after spaces or slashes, or none after a quoted value, a name to
// a space, a slash, `=` or the tag's end, and its value, quoted or to a space.
const attribute = /[\s/]*([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y;

/**
 * `html` with each start tag's `style` attribute in its own place as a mark, and the styles, as the
 * page would read them. Reads start tags as HTML does, and leaves text, comments and the content of
 * elements such as `textarea` as they are. Refuses, with a `TypeError`, HTML with a mark of its own,
 * which could name a style for another element: only these name a style.
 */
export function stylesAside(html: string): StylesAside {
  if (html.toLowerCase().includes(styleMark)) {
    throw new TypeError(`A formula's HTML has its own ${styleMark}, so it shows as its TeX.`);
  }
  const styles: string[] = [];
  const marked = html.replaceAll(
    markup,
    (whole: string, _raw?: string, name?: string, attributes = '') => {
      if (name === undefined) return whole;
      let style: string | undefined;
      let kept = '';
      attribute.lastIndex = 0;
      let end = 0;
      for (
        let found = attribute.exec(attributes);
        found !== null;
        found = attribute.exec(attributes)
      ) {
        if (found[0] === '') break;
        end = attribute.lastIndex;
        const [written, attributeName = '', double, single, bare] = found;
        if (attributeName.toLowerCase() === 'style') {
          // The first, as the page keeps the first of an attribute.
          style ??= decodeReferences(double ?? single ?? bare ?? '');
        } else kept += written;
      }
      // What's left: spaces and a slash before the `>`, which stays its last.
      const rest = attributes.slice(end);
      if (style === undefined) return `<${name}${kept}${rest}>`;
      styles.push(style);
      return `<${name}${kept} ${styleMark}="${styles.length - 1}"${rest}>`;
    },
  );
  return {markup: marked, styles};
}
