// A check of the SVG a diagram engine gives, before the page parses it: the engine draws what a
// text says, and the text may come from anyone. It accepts only plain markup: start and end tags of
// still SVG elements, double-quoted attributes and text, so that it reads the markup as the page's
// parser does. It parses nothing else: anything else rejects the drawing, which shows its source.
//
// The page's parser reads SVG until it meets HTML: in a `title` or a `desc`, and after the root. So
// the check keeps the open elements, as the parser does: each end tag closes the innermost one,
// a `title` and a `desc` hold text alone, and nothing follows the root. It writes every attribute's
// value escaped, so that none reads as markup.
//
// A drawing it accepts it writes again with each id prefixed, and each reference to one, so that the
// drawing's ids are its own: two drawings on a page keep their own labels and gradients, and a
// drawing can't name the page's elements. Its links get `rel="noopener noreferrer"`. A `style`
// passes with plain rules for the drawing alone, each selector starting with its root's id.

/** Still SVG: no scripts, `foreignObject`, pictures, filters or animations. Styles: `checkedStyle`. */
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

/** `value` as a double-quoted attribute's value, every character that could mean markup escaped. */
function escaped(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * The attribute's value as the drawing writes it again, with `prefix` before each id it names, or
 * `null` to drop the attribute. `value` is as written, which `attributeRisk` accepted. Written
 * escaped, so that it never reads as markup, whatever the page's parser does with the element.
 */
function rewritten(element: string, name: string, value: string, prefix: string): string | null {
  const lower = name.toLowerCase();
  // Its own replaces it.
  if (element === 'a' && lower === 'rel') return null;
  // A drawing takes no focus of its own as it shows, and sets no tab order: a link has its tab
  // stop anyway, in the text's order.
  if (lower === 'autofocus' || lower === 'tabindex') return null;
  const read = decoded(value) ?? '';
  if (lower === 'id') return escaped(prefix + read);
  if (idReferences.has(lower)) return escaped(prefixedIds(read, prefix));
  if (lower.slice(lower.lastIndexOf(':') + 1) === 'href') {
    return escaped(fragment.test(read) ? read.replace(fragment, `#${prefix}`) : read);
  }
  localUrl.lastIndex = 0;
  return escaped(read.replaceAll(localUrl, (_, quote: string) => `url(${quote}#${prefix}`));
}

/** Elements whose content is text alone: in a page, the parser reads theirs as HTML. */
const textOnly = new Set(['title', 'desc']);

/** CSS's white space; other white space, such as a no-break space, is a part of a name. */
const space = '[ \\t\\n\\r\\f]';

/**
 * Whether a style's selector selects only in the drawing: the root, its id `scope`, or what's in
 * it.
 */
function withinDrawing(selector: string, scope: string): boolean {
  // Past a descendant or child combinator, every compound selects in the root: a sibling of
  // something in the root is in it too. Siblings of the root itself aren't.
  const inRoot = new RegExp(
    `^${space}*#${scope}(?:${space}*$|${space}*>${space}*(?=[^ \\t\\n\\r\\f~+>|])|${space}+(?=[^ \\t\\n\\r\\f~+>|]))`,
  );
  if (!inRoot.test(selector)) return false;
  // Brackets closed within the selector, so that the page splits the list at the same commas.
  const open: string[] = [];
  for (const character of selector) {
    if (character === '(' || character === '[') open.push(character === '(' ? ')' : ']');
    else if ((character === ')' || character === ']') && open.pop() !== character) return false;
  }
  return open.length === 0;
}

// A string ends at a line break: `\n`, as `checkedStyle` reads every one of CSS's.
const cssString = /"[^"\n]*"|'[^'\n]*'/g;
const cssRule = /([^{}]*)(\{[^{}]*\})/y;
const idSelector = /#(?=[\w-])/g;

/**
 * A `style` element's CSS written again with `prefix` before each id it names, as text in the
 * markup; or why it could load something or reach past the drawing, its root's id `scope`. It reads
 * only plain rules: no at-rules, comments, escapes, nested rules or control characters, strings
 * closed on their line, and each selector within the drawing. Within these, CSS's tokens are
 * unambiguous, so it reads the rules as the page does.
 */
function checkedStyle(
  css: string,
  scope: string | undefined,
  prefix: string,
): {readonly css: string; readonly risk: null} | {readonly css: null; readonly risk: string} {
  const fail = (risk: string) => ({css: null, risk}) as const;
  const references = decoded(css);
  if (references === undefined) return fail('a character reference in a style');
  // CSS reads a carriage return, CR LF and a form feed each as a line break, which ends a string:
  // read and written as one. No other control character reaches the page's CSS.
  const read = references.replaceAll(/\r\n?|\f/g, '\n');
  if (/(?![\t\n])\p{Cc}/u.test(read)) return fail('a control character in a style');
  if (scope === undefined || !/^[A-Za-z][\w-]*$/.test(scope)) {
    return fail('a style in a drawing without an id');
  }
  if (/[@\\]|\/\*/.test(read)) return fail('an at-rule, a comment or an escape in a style');
  if (loadingCss.test(read)) return fail('CSS that loads something in a style');
  // Strings hold no structure: without their characters, every brace, comma and `#` is the page's
  // too. Masked at the same length, so that what the check reads lines up with what it writes.
  const plain = read.replaceAll(cssString, (string) => '-'.repeat(string.length));
  if (/["']/.test(plain)) return fail('an unclosed string in a style');
  const written: string[] = [];
  cssRule.lastIndex = 0;
  let end = 0;
  for (let rule = cssRule.exec(plain); rule !== null; rule = cssRule.exec(plain)) {
    const [, selectors = '', block = ''] = rule;
    if (!selectors.split(',').every((selector) => withinDrawing(selector, scope))) {
      return fail(`a style for more than the drawing: ${selectors}`);
    }
    // Ids in the selectors, outside strings; references in the block, also quoted.
    const selectorsAt = rule.index;
    let selectorsWritten = '';
    let from = selectorsAt;
    for (const id of selectors.matchAll(idSelector)) {
      const at = selectorsAt + id.index + 1;
      selectorsWritten += read.slice(from, at) + prefix;
      from = at;
    }
    selectorsWritten += read.slice(from, selectorsAt + selectors.length);
    localUrl.lastIndex = 0;
    const blockWritten = read
      .slice(cssRule.lastIndex - block.length, cssRule.lastIndex)
      .replaceAll(localUrl, (_, quote: string) => `url(${quote}#${prefix}`);
    written.push(selectorsWritten, blockWritten);
    end = cssRule.lastIndex;
  }
  if (plain.slice(end).trim() !== '') return fail('a style the check can’t read');
  return {css: written.join('').replaceAll('&', '&amp;').replaceAll('<', '&lt;'), risk: null};
}

const styleText = /([^<]*)(<\/style[ \t\n\r]*>)/iy;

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
 * references only within the drawing, no CSS that loads anything, and styles only for the drawing,
 * each selector starting with its root's id. `prefix`: a letter, then letters, digits, `_` and
 * `-`, its own for each drawing on the page; or nothing, to check alone.
 */
export function checkedSvg(svg: string, prefix: string): CheckedSvg {
  // A prefixed id starts as an id does, so that the check reads the drawing it writes as it read
  // this one, and a style's selectors stay CSS's.
  if (!/^(?:[A-Za-z][\w-]*)?$/.test(prefix)) {
    throw new RangeError(
      `A drawing's ids can't take the prefix "${prefix}": start it with a letter.`,
    );
  }
  const fail = (risk: string) => ({svg: null, risk}) as const;
  const written: string[] = [];
  let labelledBy: string | null = null;
  let describedBy: string | null = null;
  // The root's id, which a style's selectors start with: its first, as the page keeps it.
  let scope: string | undefined;
  // The open elements, the innermost last, as the page's parser keeps them; and whether the root
  // has closed, after which nothing may follow.
  const open: string[] = [];
  let closed = false;
  let at = 0;
  const matchAt = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const match = pattern.exec(svg);
    if (match !== null) at = pattern.lastIndex;
    return match;
  };
  while (at < svg.length) {
    const parent = open.at(-1);
    const run = matchAt(text);
    if (run !== null) {
      // Outside the root, text would be the page's: only white space may be there.
      if (parent === undefined && run[0].trim() !== '') return fail('text outside the drawing');
      written.push(run[0]);
      continue;
    }
    const end = matchAt(endTag);
    if (end !== null) {
      // An end tag closes the innermost element alone, as the page's parser reads it in SVG.
      const element = end[1]?.toLowerCase();
      if (element !== parent) return fail(`the end tag ${end[1]} in ${parent ?? 'nothing'}`);
      open.pop();
      closed = open.length === 0;
      written.push(end[0]);
      continue;
    }
    if (closed) return fail('markup after the drawing');
    // In a page, a title's or a description's content is HTML: only text may be there.
    if (parent !== undefined && textOnly.has(parent)) return fail(`markup in a ${parent}`);
    const start = matchAt(startTag);
    const element = start?.[1]?.toLowerCase();
    if (element === undefined) return fail(`the markup at ${at}`);
    if (!elements.has(element) && element !== 'style') return fail(`the element ${start?.[1]}`);
    const root = parent === undefined;
    if (root && element !== 'svg') return fail(`a drawing whose root is ${start?.[1]}`);
    written.push(start?.[0] ?? '');
    for (let found = matchAt(attribute); found !== null; found = matchAt(attribute)) {
      const [, name = '', value = ''] = found;
      const risk = attributeRisk(element, name, value);
      if (risk !== null) return fail(risk);
      const kept = rewritten(element, name, value, prefix);
      if (kept !== null) written.push(` ${name}="${kept}"`);
      const lower = name.toLowerCase();
      if (root && lower === 'id') scope ??= decoded(value);
      if (root && lower === 'aria-labelledby')
        labelledBy ??= prefixedIds(decoded(value) ?? '', prefix);
      if (root && lower === 'aria-describedby')
        describedBy ??= prefixedIds(decoded(value) ?? '', prefix);
    }
    if (element === 'a') written.push(' rel="noopener noreferrer"');
    const tagEnded = matchAt(tagEnd);
    if (tagEnded === null) return fail(`the markup at ${at}`);
    written.push(tagEnded[0]);
    const empty = tagEnded[0].includes('/');
    if (element === 'style') {
      if (empty) continue;
      // A style's text, to its end tag, which closes it.
      const style = matchAt(styleText);
      if (style === null) return fail(`the markup at ${at}`);
      const checked = checkedStyle(style[1] ?? '', scope, prefix);
      if (checked.risk !== null) return fail(checked.risk);
      written.push(checked.css, style[2] ?? '');
    } else if (empty) {
      closed = root;
    } else {
      open.push(element);
    }
  }
  if (open.length > 0) return fail(`the element ${open.at(-1)} left open`);
  if (!closed) return fail('no drawing');
  return {svg: written.join(''), labelledBy, describedBy, risk: null};
}

/** What in `svg` could run or load something, or `null` when `checkedSvg` passes it. */
export function svgRisk(svg: string): string | null {
  return checkedSvg(svg, '').risk;
}
