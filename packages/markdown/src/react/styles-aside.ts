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
// tag with its attributes. Anything else is text, which keeps its characters.
const rawText = 'script|style|textarea|title|xmp|iframe|noembed|noframes|noscript|plaintext';
const markup = new RegExp(
  [
    '<!--[\\s\\S]*?(?:-->|$)',
    `<(${rawText})\\b[^>]*>[\\s\\S]*?(?:</\\1\\s*>|$)`,
    '<([A-Za-z][^\\s/>]*)((?:\\s+[^\\s"\'>/=]+(?:\\s*=\\s*(?:"[^"]*"|\'[^\']*\'|[^\\s"\'=<>`]+))?)*)(\\s*/?>)',
  ].join('|'),
  'gi',
);
const attribute = /(\s+)([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/**
 * `html` with each start tag's `style` attribute in its own place as a mark, and the styles, as the
 * page would read them. Reads start tags as HTML does, and leaves text, comments and the content of
 * elements such as `textarea` as they are. A mark already in `html` goes: only these name a style.
 */
export function stylesAside(html: string): StylesAside {
  const styles: string[] = [];
  const marked = html.replaceAll(
    markup,
    (whole: string, _raw?: string, name?: string, attributes = '', end = '') => {
      if (name === undefined) return whole;
      let style: string | undefined;
      const kept = attributes.replaceAll(
        attribute,
        (
          written: string,
          _space: string,
          attributeName: string,
          double?: string,
          single?: string,
          bare?: string,
        ) => {
          const lower = attributeName.toLowerCase();
          if (lower === styleMark) return '';
          if (lower !== 'style') return written;
          // The first, as the page keeps the first of an attribute.
          style ??= decodeReferences(double ?? single ?? bare ?? '');
          return '';
        },
      );
      if (style === undefined) return `<${name}${kept}${end}`;
      styles.push(style);
      return `<${name}${kept} ${styleMark}="${styles.length - 1}"${end}`;
    },
  );
  return {markup: marked, styles};
}
