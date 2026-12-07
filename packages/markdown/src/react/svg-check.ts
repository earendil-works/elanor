// A check of the SVG a diagram engine gives, before the page parses it: the engine draws what a
// text says, and the text may come from anyone. It accepts only plain markup: start and end tags of
// still SVG elements, double-quoted attributes and text, so that it reads the markup as the page's
// parser does. It parses nothing else: anything else rejects the drawing, which shows its source.
//
// A drawing it accepts it writes again with each id prefixed, and each reference to one, so that the
// drawing's ids are its own: two drawings on a page keep their own labels and gradients, and a
// drawing can't name the page's elements. Its links get `rel="noopener noreferrer"`.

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

/** Attributes whose value is a list of ids in the drawing. */
const idReferences = new Set([
  'aria-activedescendant',
  'aria-controls',
  'aria-describedby',
  'aria-details',
  'aria-errormessage',
  'aria-flowto',
  'aria-labelledby',
  'aria-owns',
]);

const fragment = /^[\0-\x20]*#/;
const localUrl = /url\(\s*(['"]?)\s*#/gi;

/** The ids in `list`, each with `prefix` before it. */
function prefixedIds(list: string, prefix: string): string {
  return list
    .split(/[ \t\n\r\f]+/)
    .filter((id) => id !== '')
    .map((id) => prefix + id)
    .join(' ');
}

/** `value` as a double-quoted attribute's value. */
function escaped(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

/**
 * The attribute as the drawing writes it again, with `prefix` before each id it names; or `null`
 * to drop it. `value` is as written, which `attributeRisk` accepted.
 */
function rewritten(element: string, name: string, value: string, prefix: string): string | null {
  const lower = name.toLowerCase();
  if (lower === 'id') return `${name}="${prefix}${value}"`;
  // Its own replaces it.
  if (element === 'a' && lower === 'rel') return null;
  const read = decoded(value) ?? '';
  if (idReferences.has(lower)) return `${name}="${escaped(prefixedIds(read, prefix))}"`;
  if (lower.slice(lower.lastIndexOf(':') + 1) === 'href') {
    return fragment.test(read)
      ? `${name}="${escaped(read.replace(fragment, `#${prefix}`))}"`
      : `${name}="${value}"`;
  }
  localUrl.lastIndex = 0;
  if (!localUrl.test(read)) return `${name}="${value}"`;
  return `${name}="${escaped(read.replaceAll(localUrl, (_, quote: string) => `url(${quote}#${prefix}`))}"`;
}

/**
 * A drawing that passed the check, written again, with the ids that name and describe it: its
 * root's `aria-labelledby` and `aria-describedby`, prefixed. Or why it failed.
 */
export type CheckedSvg =
  | {
      readonly svg: string;
      readonly labelledBy: string | null;
      readonly describedBy: string | null;
      readonly risk: null;
    }
  | {readonly svg: null; readonly risk: string};

/**
 * `svg` written again with `prefix` before each id and each reference to one, its links with
 * `rel="noopener noreferrer"`; or what in it could run or load something. It passes when it's still
 * markup alone: SVG elements from a list, no event handlers, links only to web and mail addresses,
 * references only within the drawing, and no CSS that loads anything. `prefix`: letters, digits,
 * `_` and `-`, its own for each drawing on the page.
 */
export function checkedSvg(svg: string, prefix: string): CheckedSvg {
  const fail = (risk: string) => ({svg: null, risk}) as const;
  const written: string[] = [];
  let labelledBy: string | null = null;
  let describedBy: string | null = null;
  // Whether the root's start tag has passed.
  let started = false;
  let at = 0;
  const matchAt = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const match = pattern.exec(svg);
    if (match !== null) at = pattern.lastIndex;
    return match;
  };
  while (at < svg.length) {
    const run = matchAt(text) ?? matchAt(endTag);
    if (run !== null) {
      const element = run[1];
      if (element !== undefined && !elements.has(element.toLowerCase())) {
        return fail(`the element ${element}`);
      }
      written.push(run[0]);
      continue;
    }
    const start = matchAt(startTag);
    const element = start?.[1]?.toLowerCase();
    if (element === undefined) return fail(`the markup at ${at}`);
    if (!elements.has(element)) return fail(`the element ${start?.[1]}`);
    const root = !started && element === 'svg';
    started = true;
    written.push(start?.[0] ?? '');
    for (let found = matchAt(attribute); found !== null; found = matchAt(attribute)) {
      const [, name = '', value = ''] = found;
      const risk = attributeRisk(element, name, value);
      if (risk !== null) return fail(risk);
      const kept = rewritten(element, name, value, prefix);
      if (kept !== null) written.push(` ${kept}`);
      const lower = name.toLowerCase();
      if (root && lower === 'aria-labelledby')
        labelledBy = prefixedIds(decoded(value) ?? '', prefix);
      if (root && lower === 'aria-describedby')
        describedBy = prefixedIds(decoded(value) ?? '', prefix);
    }
    if (element === 'a') written.push(' rel="noopener noreferrer"');
    const end = matchAt(tagEnd);
    if (end === null) return fail(`the markup at ${at}`);
    written.push(end[0]);
  }
  return {svg: written.join(''), labelledBy, describedBy, risk: null};
}

/** What in `svg` could run or load something, or `null` when `checkedSvg` passes it. */
export function svgRisk(svg: string): string | null {
  return checkedSvg(svg, '').risk;
}
