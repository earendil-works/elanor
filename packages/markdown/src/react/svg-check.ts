// A check of the SVG a diagram engine gives, before the page parses it: the engine draws what a
// text says, and the text may come from anyone. It accepts only plain markup: start and end tags of
// still SVG elements, double-quoted attributes and text, so that it reads the markup as the page's
// parser does. It parses nothing else: anything else rejects the drawing, which shows its source.

/** Still SVG: no scripts, `foreignObject`, styles, pictures, filters or animations. */
const elements = new Set([
  'svg',
  'g',
  'defs',
  'symbol',
  'use',
  'title',
  'desc',
  'a',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'textpath',
  'marker',
  'clippath',
  'mask',
  'pattern',
  'lineargradient',
  'radialgradient',
  'stop',
]);

/** Attributes that load or send something from an address, in SVG or, in a `title`, in HTML. */
const addressAttributes = new Set([
  'src',
  'srcset',
  'srcdoc',
  'action',
  'formaction',
  'ping',
  'background',
  'poster',
  'data',
  'codebase',
]);

const text = /[^<]+/y;
const endTag = /<\/([A-Za-z][\w:-]*)[ \t\n\r]*>/y;
const startTag = /<([A-Za-z][\w:-]*)/y;
const attribute = /[ \t\n\r]+([A-Za-z_:][\w:.-]*)="([^"]*)"/y;
const tagEnd = /[ \t\n\r]*\/?>/y;

/** The character references a drawing's attributes may use; any other `&` rejects it. */
const reference = /&(?:(amp|lt|gt|quot|apos)|#(\d{1,7})|#[xX]([\da-fA-F]{1,6}));/g;
const named = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"} as const;

/** The attribute's value as the page reads it, or `undefined` for a reference it may not use. */
function decoded(value: string): string | undefined {
  if (value.replaceAll(reference, '').includes('&')) return undefined;
  let valid = true;
  const result = value.replaceAll(
    reference,
    (_, name: keyof typeof named | undefined, decimal?: string, hex?: string) => {
      if (name !== undefined) return named[name];
      const code = decimal === undefined ? Number.parseInt(hex ?? '', 16) : Number(decimal);
      if (code > 0x10ffff) valid = false;
      return valid ? String.fromCodePoint(code) : '';
    },
  );
  return valid ? result : undefined;
}

/** Whether a link or reference goes only to a web or mail address, or within the drawing. */
function allowedAddress(element: string, value: string): boolean {
  // As a browser reads an address: without tabs and line breaks, and from its first character
  // past a space or a control character.
  const address = value.replaceAll(/[\t\n\r]/g, '');
  let first = 0;
  while (first < address.length && address.charCodeAt(first) <= 0x20) first += 1;
  if (address.startsWith('#', first)) return true;
  return element === 'a' && /^(?:https?|mailto):/i.test(address.slice(first));
}

/** CSS that loads something: any `url()` but one within the drawing, `image()` and the like. */
const loadingCss =
  /\b(?:image-set|image|cross-fade|element|src|expression)\s*\(|url\s*\(\s*(?!['"]?\s*#)/i;

/** Why `element`'s attribute could run or load something, or `null`. */
function attributeRisk(element: string, name: string, value: string): string | null {
  const lower = name.toLowerCase();
  const local = lower.slice(lower.lastIndexOf(':') + 1);
  if (local.startsWith('on')) return `the event handler ${name}`;
  if (addressAttributes.has(local)) return `the attribute ${name}`;
  const read = decoded(value);
  if (read === undefined) return `a character reference in ${name}`;
  if (local === 'href')
    return allowedAddress(element, read) ? null : `the address ${name}="${value}"`;
  // Other attributes may be CSS, such as `style` and `fill`. A backslash could hide a function's name.
  if (
    !lower.startsWith('aria-') &&
    !lower.startsWith('data-') &&
    (read.includes('\\') || loadingCss.test(read))
  ) {
    return `CSS that loads something in ${name}`;
  }
  return null;
}

/**
 * What in `svg` could run or load something, or `null` when it's still markup alone: SVG elements
 * from a list, no event handlers, links only to web and mail addresses, references only within the
 * drawing, and no CSS that loads anything.
 */
export function svgRisk(svg: string): string | null {
  let at = 0;
  const matchAt = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const match = pattern.exec(svg);
    if (match !== null) at = pattern.lastIndex;
    return match;
  };
  while (at < svg.length) {
    if (matchAt(text) !== null) continue;
    const end = matchAt(endTag);
    if (end !== null) {
      if (!elements.has(end[1]?.toLowerCase() ?? '')) return `the element ${end[1]}`;
      continue;
    }
    const start = matchAt(startTag);
    const element = start?.[1]?.toLowerCase();
    if (element === undefined) return `the markup at ${at}`;
    if (!elements.has(element)) return `the element ${start?.[1]}`;
    for (let found = matchAt(attribute); found !== null; found = matchAt(attribute)) {
      const risk = attributeRisk(element, found[1] ?? '', found[2] ?? '');
      if (risk !== null) return risk;
    }
    if (matchAt(tagEnd) === null) return `the markup at ${at}`;
  }
  return null;
}
