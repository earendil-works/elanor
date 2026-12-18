// Raw HTML as an app allows it. Without an allowlist, raw HTML shows as written, but for pairs of a
// few formatting tags. With one, it reads as a browser reads it and draws as GitHub does: a tag the
// allowlist names draws with the attributes it keeps, and any other is removed, what it holds still
// showing. The allowlist is the app's and trusted; the text may come from anyone, so the rules here
// hold whatever the allowlist says.
import type {Token} from 'marked';

import {known, lexInline} from './lexer.ts';
import {maxHtmlNesting, maxTagNesting} from './limits.ts';
import type {BlockAlign, HeadingDepth, ImageSource, InlineNode, TableAlign} from './nodes.ts';
import {decodeReferences} from './references.ts';
import {linkTarget, safeAddress, type UrlTransform} from './safety.ts';

type Limited<Name extends string> =
  | Name
  | readonly [name: Name, ...values: readonly (string | RegExp)[]];

/**
 * An attribute an allowlist keeps: its name, or its name and the values it keeps, each written out
 * or a regular expression the value matches (`['class', 'note', /^badge-/]`). A `class` keeps
 * the classes that match, each on its own.
 */
export type AllowedAttribute = Limited<string>;

type MarkdownTag =
  | 'b'
  | 'strong'
  | 'i'
  | 'em'
  | 's'
  | 'strike'
  | 'del'
  | 'kbd'
  | 'sub'
  | 'sup'
  | 'u'
  | 'mark'
  | 'small'
  | 'code'
  | 'br'
  | 'picture';

/**
 * The HTML elements no allowlist draws: they have parser rules Elanor doesn't follow, or run, load
 * or submit. The HTML standard's, and the obsolete ones browsers still know, but GitHub's.
 */
const undrawnElements = [
  'acronym',
  'address',
  'applet',
  'area',
  'article',
  'aside',
  'audio',
  'base',
  'basefont',
  'bdi',
  'bgsound',
  'big',
  'blink',
  'body',
  'button',
  'canvas',
  'center',
  'col',
  'colgroup',
  'data',
  'datalist',
  'dialog',
  'dir',
  'embed',
  'fencedframe',
  'fieldset',
  'font',
  'footer',
  'form',
  'frame',
  'frameset',
  'geolocation',
  'head',
  'header',
  'hgroup',
  'html',
  'iframe',
  'image',
  'input',
  'isindex',
  'keygen',
  'label',
  'legend',
  'link',
  'listing',
  'main',
  'map',
  'marquee',
  'math',
  'menu',
  'menuitem',
  'meta',
  'meter',
  'multicol',
  'nav',
  'nextid',
  'nobr',
  'noembed',
  'noframes',
  'noscript',
  'object',
  'optgroup',
  'option',
  'output',
  'param',
  'permission',
  'plaintext',
  'portal',
  'progress',
  'rb',
  'rtc',
  'script',
  'search',
  'section',
  'select',
  'selectedcontent',
  'slot',
  'spacer',
  'style',
  'svg',
  'template',
  'textarea',
  'title',
  'track',
  'video',
  'xmp',
] as const;

/**
 * The raw HTML drawn: each tag by its name in lower case, with the attributes it keeps; it draws
 * without the others. Any other tag is removed, and what it holds shows. It draws GitHub's tags
 * (`githubTags`'s), `<pre>`, and tags of your own, such as `<citation>`, which hold what a `<span>`
 * holds. Any other HTML element never draws, such as `<section>` or `<video>`: the type has no
 * place for it.
 *
 * A tag that becomes one of Markdown's nodes keeps what its node has: `<a>` its `href` and `title`,
 * or as an anchor without an address its `id` and `name`; `<img>` its `src`, `alt`, `title`,
 * `width` and `height`; a `<source>` in a `<picture>` its `srcset`, `media` and `type`; `<b>`,
 * `<code>` and the other formatting tags nothing.
 */
export type AllowedTags = {readonly [tag: Lowercase<string>]: readonly AllowedAttribute[]} & {
  readonly [Tag in MarkdownTag]?: readonly [];
} & {
  readonly a?: readonly Limited<'href' | 'title' | 'id' | 'name'>[];
  readonly img?: readonly Limited<'src' | 'alt' | 'title' | 'width' | 'height'>[];
  readonly source?: readonly Limited<'srcset' | 'media' | 'type'>[];
} & {readonly [Tag in (typeof undrawnElements)[number]]?: never};

/**
 * What GitHub keeps on any tag, but forms' and the keyboard's: Elanor draws no form, and the page's
 * keys and focus order stay its own.
 */
const githubAttributes = [
  'abbr',
  'align',
  'aria-describedby',
  'aria-hidden',
  'aria-label',
  'aria-labelledby',
  'axis',
  'border',
  'char',
  'charoff',
  'charset',
  'clear',
  'cols',
  'colspan',
  'compact',
  'coords',
  'datetime',
  'dir',
  'frame',
  'headers',
  'height',
  'hreflang',
  'hspace',
  'id',
  'ismap',
  'itemprop',
  'lang',
  'media',
  'name',
  'nohref',
  'noshade',
  'nowrap',
  'open',
  'rel',
  'rev',
  'role',
  'rows',
  'rowspan',
  'rules',
  'scope',
  'shape',
  'size',
  'span',
  'start',
  'summary',
  'title',
  'type',
  'usemap',
  'valign',
  'value',
  'width',
] as const;

const withCite = [...githubAttributes, 'cite'] as const;

/**
 * GitHub's published allowlist (html-pipeline's), with `<u>`, which Markdown draws by default: no
 * `style`, `class` or event handlers, and no forms. github.com currently also drops `<abbr>`,
 * `<bdo>`, `<cite>`, `<dfn>`, `<time>`, `<small>`, `<u>` and `<wbr>`; Elanor draws them. `<a>`,
 * `<img>` and the formatting tags become Markdown's nodes.
 */
export const githubTags = {
  a: ['href', 'title', 'id', 'name'],
  img: ['src', 'alt', 'title', 'width', 'height'],
  picture: [],
  source: ['srcset', 'media', 'type'],
  b: [],
  strong: [],
  i: [],
  em: [],
  s: [],
  strike: [],
  del: [],
  kbd: [],
  sub: [],
  sup: [],
  u: [],
  mark: [],
  small: [],
  code: [],
  br: [],
  abbr: githubAttributes,
  bdo: githubAttributes,
  blockquote: withCite,
  caption: githubAttributes,
  cite: githubAttributes,
  dd: githubAttributes,
  details: githubAttributes,
  dfn: githubAttributes,
  div: [...githubAttributes, 'itemscope', 'itemtype'],
  dl: githubAttributes,
  dt: githubAttributes,
  figcaption: githubAttributes,
  figure: githubAttributes,
  h1: githubAttributes,
  h2: githubAttributes,
  h3: githubAttributes,
  h4: githubAttributes,
  h5: githubAttributes,
  h6: githubAttributes,
  hr: githubAttributes,
  ins: withCite,
  li: githubAttributes,
  ol: githubAttributes,
  p: githubAttributes,
  pre: githubAttributes,
  q: withCite,
  rp: githubAttributes,
  rt: githubAttributes,
  ruby: githubAttributes,
  samp: githubAttributes,
  span: githubAttributes,
  summary: githubAttributes,
  table: githubAttributes,
  tbody: githubAttributes,
  td: githubAttributes,
  tfoot: githubAttributes,
  th: githubAttributes,
  thead: githubAttributes,
  time: githubAttributes,
  tr: githubAttributes,
  tt: githubAttributes,
  ul: githubAttributes,
  var: githubAttributes,
  wbr: githubAttributes,
} as const satisfies AllowedTags;

const tagSet = (tags: string): ReadonlySet<string> => new Set(tags.split(' '));

const undrawn: ReadonlySet<string> = new Set(undrawnElements);

/**
 * The tags of `allowlist` that never draw, such as `section`, which a type-checked allowlist can't
 * name: GitHub's tags and an app's own, which a browser reads as it reads a `<span>`, draw.
 */
export const undrawnTags = (allowlist: AllowedTags): string[] =>
  Object.keys(allowlist).filter((tag) => undrawn.has(tag.toLowerCase()));

/**
 * Elements a browser reads the content of as text, or as another document: with an allowlist, they
 * show as written, up to their closing tag, as GitHub shows the first ones.
 */
const asWrittenTags = tagSet(
  'script style iframe textarea title xmp plaintext noembed noframes noscript template svg math',
);

/** Of those, the ones whose content is markup, which they can be nested in: the others' is text. */
const markupContent = tagSet('template svg math');

/** Elements of other documents than HTML, where `<svg/>` closes itself. */
const foreignTags = tagSet('svg math');

/** Never kept: event handlers and styles; `is` makes an element one of the page's own. */
const neverKept = (attribute: string) =>
  attribute.startsWith('on') || attribute === 'style' || attribute === 'is';

type KeptValues = readonly (string | RegExp)[] | 'any';

export type HtmlBlockReading = 'markdown' | 'html' | 'written';

/**
 * Raw HTML as `parse` reads it: Markdown's rules without an allowlist, a browser's with one.
 *
 * Markdown's pair a few formatting tags, written without attributes or with them dropped, and show
 * anything else as written: a tag they don't draw, `<b/>`, a closing tag that isn't the innermost
 * one's, a tag left open, a comment. A text being written streams as it always has.
 *
 * A browser's remove what they don't draw, a comment too; `<b/>` opens, a closing tag closes the
 * innermost element of its name, `</br>` is `<br>`, an element left open closes at the end of its
 * block, and a comment left open runs on to its `-->`, across blocks. A text being written holds a
 * tag being typed over lines, quotes and all, and a comment until it closes.
 */
export interface HtmlRules {
  readonly reads: 'markdown' | 'browser';
  readonly tags: ReadonlyMap<string, ReadonlyMap<string, KeptValues>>;
  readonly htmlBlock: (raw: string) => HtmlBlockReading;
  readonly asWritten: ReadonlySet<string>;
  readonly nesting: number;
}

const allTagsDrawn = (raw: string, rules: HtmlRules) =>
  [...raw.matchAll(/<(?:[^<>"']|"[^"]*"|'[^']*')*>?/g)].every(
    ([tag]) => drawnTag(tag, rules) !== null,
  );

const markdownRules: HtmlRules = {
  tags: new Map(
    'b strong i em s del kbd sub sup u mark small code br'
      .split(' ')
      .map((tag) => [tag, new Map()]),
  ),
  reads: 'markdown',
  htmlBlock: (raw) => (allTagsDrawn(raw, markdownRules) ? 'markdown' : 'written'),
  asWritten: new Set(),
  nesting: maxTagNesting,
};

function keptAttribute(attribute: AllowedAttribute): [string, KeptValues] {
  if (typeof attribute === 'string') return [attribute.toLowerCase(), 'any'];
  const [name, ...values] = attribute;
  return [name.toLowerCase(), values];
}

const rulesOf = new WeakMap<AllowedTags, HtmlRules>();

export function htmlRules(allowlist: AllowedTags | undefined): HtmlRules {
  if (allowlist === undefined) return markdownRules;
  const made = rulesOf.get(allowlist);
  if (made !== undefined) return made;
  const rules = allowlistRules(allowlist);
  rulesOf.set(allowlist, rules);
  return rules;
}

function allowlistRules(allowlist: AllowedTags): HtmlRules {
  const tags = Object.entries(allowlist)
    .map(([tag, attributes]) => [tag.toLowerCase(), attributes] as const)
    .filter(([tag]) => !undrawn.has(tag))
    .map(
      ([tag, attributes]) =>
        [tag, new Map(attributes.map(keptAttribute).filter(([name]) => !neverKept(name)))] as const,
    );
  return {
    reads: 'browser',
    tags: new Map(tags),
    htmlBlock: () => 'html',
    asWritten: asWrittenTags,
    nesting: maxHtmlNesting,
  };
}

/**
 * The block tags GitHub's allowlist draws: in an HTML block, they lay out among blocks; in a
 * paragraph, they're removed.
 */
const blockTags = tagSet(
  'blockquote caption dd details div dl dt figcaption figure h1 h2 h3 h4 h5 h6 hr li ol p pre summary table tbody td tfoot th thead tr ul',
);

export const isBlockTag = (name: string): boolean => blockTags.has(name);

export const holdsBlocks = (rules: HtmlRules): boolean =>
  rules.asWritten.size > 0 || [...rules.tags.keys()].some(isBlockTag);

type HeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export const headingDepths: Readonly<Record<HeadingTag, HeadingDepth>> = {
  h1: 1,
  h2: 2,
  h3: 3,
  h4: 4,
  h5: 5,
  h6: 6,
};

export const isHeading = (name: string): name is HeadingTag => Object.hasOwn(headingDepths, name);

const voidTags = tagSet('area base br col embed hr img input link meta source track wbr');

export const isVoid = (name: string): boolean => voidTags.has(name);

/** Where only a table's parts go: a browser moves anything else in front of the table. */
const tableStructure = tagSet('table thead tbody tfoot tr');

export const holdsTableParts = (name: string): boolean => tableStructure.has(name);

/** A table's parts, which outside a table a browser removes, keeping what they hold. */
const tableParts = tagSet('caption thead tbody tfoot tr td th');

export const isTablePart = (name: string): boolean => tableParts.has(name);

/** Raw HTML's `align`, as a browser reads it on a `<p>` or a heading. */
export const blockAlign = (written: string | undefined): BlockAlign | undefined => {
  const align = written?.toLowerCase();
  return align === 'left' || align === 'center' || align === 'right' || align === 'justify'
    ? align
    : undefined;
};

const tableAligns: ReadonlyMap<string, TableAlign> = new Map([
  ['left', 'start'],
  ['center', 'center'],
  ['right', 'end'],
]);

/** A table cell's `align`, as a browser reads it on a raw cell, or as marked reads a delimiter row. */
export const tableAlign = (written: string | null | undefined): TableAlign =>
  tableAligns.get(written?.toLowerCase() ?? '') ?? null;

export interface OpeningTag {
  readonly kind: 'opening';
  readonly name: string;
  /**
   * The attributes the allowlist keeps, character references decoded; `id`, `name`,
   * `aria-describedby` and `aria-labelledby` with the prefix `user-content-`.
   */
  readonly attributes: ReadonlyMap<string, string>;
}

export interface ClosingTag {
  readonly kind: 'closing';
  readonly name: string;
}

export type HtmlTag = OpeningTag | ClosingTag;

// CommonMark's raw HTML, as marked reads it: a `>` in a quoted value is the value's.
const attributePattern = /([A-Za-z_:][\w.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const openTag =
  /<([A-Za-z][A-Za-z0-9-]*)((?:\s+[A-Za-z_:][\w.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y;
const closingTag = /<\/([A-Za-z][A-Za-z0-9-]*)\s*>/y;

function match(pattern: RegExp, text: string, at: number) {
  pattern.lastIndex = at;
  return pattern.exec(text) ?? undefined;
}

export const tagAt = (source: string): string | undefined =>
  (match(openTag, source, 0) ?? match(closingTag, source, 0))?.[0];

/** Where the first closing tag of `name` in `text`, from `from` on, ends, or -1. */
export function closingTagEnd(text: string, from: number, name: string): number {
  for (let at = text.indexOf('</', from); at >= 0; at = text.indexOf('</', at + 2)) {
    const tag = match(closingTag, text, at);
    if (tag?.[1]?.toLowerCase() === name) return at + tag[0].length;
  }
  return -1;
}

type WrittenTag =
  | ClosingTag
  | {
      readonly kind: 'opening';
      readonly name: string;
      readonly list: string;
      readonly selfClosed: boolean;
    };

function readTag(raw: string): WrittenTag | null {
  const closing = match(closingTag, raw, 0);
  if (closing?.[0] === raw) return {kind: 'closing', name: closing[1]?.toLowerCase() ?? ''};
  const opening = match(openTag, raw, 0);
  if (opening?.[0] !== raw) return null;
  const [, name = '', list = '', slash = ''] = opening;
  return {kind: 'opening', name: name.toLowerCase(), list, selfClosed: slash === '/'};
}

/**
 * How many tags each cache below keeps: the same tags come again and again, within a text and
 * from one text to the next. Past it, a cache starts over.
 */
const tagsKept = 4_096;

function remembered<Read>(cache: Map<string, Read>, raw: string, read: (raw: string) => Read) {
  const known = cache.get(raw);
  if (known !== undefined) return known;
  const value = read(raw);
  if (cache.size >= tagsKept) cache.clear();
  cache.set(raw, value);
  return value;
}

const writtenTags = new Map<string, WrittenTag | null>();

const writtenTag = (raw: string) => remembered(writtenTags, raw, readTag);

/** Whether `raw` opens an element `rules` show as written, such as `<script>`, or is one (`<svg/>`). */
const showsAsWritten = (raw: string, rules: HtmlRules): boolean => {
  const tag = writtenTag(raw);
  return tag?.kind === 'opening' && rules.asWritten.has(tag.name);
};

/**
 * The elements shown as written that are open, innermost first, each sharing those around it: a
 * tag opens or closes one in a step, however deep they nest.
 */
export interface AsWrittenElements {
  readonly name: string;
  readonly outer: AsWrittenElements | undefined;
}

/**
 * The elements shown as written open after the tag `raw`, `open` being those open before it: one
 * whose content is text ends at its own closing tag only; one whose content is markup
 * (`<template>`, `<svg>`) holds more of them, nested. `<svg/>` and `<math/>` hold nothing.
 */
export function asWrittenAfter(
  open: AsWrittenElements | undefined,
  raw: string,
  rules: HtmlRules,
): AsWrittenElements | undefined {
  const tag = writtenTag(raw);
  if (tag === null || !rules.asWritten.has(tag.name)) return open;
  if (tag.kind === 'closing') return tag.name === open?.name ? open.outer : open;
  if (!holdsMarkup(open)) return open;
  return tag.selfClosed && foreignTags.has(tag.name) ? open : {name: tag.name, outer: open};
}

/** Whether markup, a comment too, reads inside `open`: outside them all, or in a `<template>`. */
const holdsMarkup = (open: AsWrittenElements | undefined) =>
  open === undefined || markupContent.has(open.name);

/**
 * What raw HTML left open at the end of a block holds of the blocks after it: elements shown as
 * written up to their closing tags; or, where a browser's rules remove them, a comment and the
 * like, up to its end, such as `-->`, outside them or `in` the innermost, whose content is markup.
 * Nothing in it draws.
 */
export type OpenRaw =
  | {readonly kind: 'asWritten'; readonly open: AsWrittenElements}
  | {
      readonly kind: 'comment';
      readonly end: string;
      readonly in: AsWrittenElements | undefined;
    };

/**
 * What's open after raw HTML `raw`, a tag, a comment or text, `open` being the elements shown as
 * written open before it.
 */
function openAfter(
  open: AsWrittenElements | undefined,
  raw: string,
  rules: HtmlRules,
): OpenRaw | undefined {
  const comment = holdsMarkup(open) ? openComment(raw, rules) : undefined;
  if (comment !== undefined) return {kind: 'comment', end: comment, in: open};
  const elements = asWrittenAfter(open, raw, rules);
  return elements === undefined ? undefined : {kind: 'asWritten', open: elements};
}

/**
 * Where what `open` holds ends in raw HTML `raw`, read from `from` on: `at` the index after a
 * comment's end, or after the closing tag of the outermost element shown as written; or, should it
 * go on past `raw`, what's open at its end.
 */
export function heldEnd(
  raw: string,
  from: number,
  open: OpenRaw,
  rules: HtmlRules,
): {readonly kind: 'ended'; readonly at: number} | OpenRaw {
  let at = from;
  if (open.kind === 'comment') {
    const end = raw.indexOf(open.end, from);
    if (end < 0) return open;
    at = end + open.end.length;
  }
  let elements = open.kind === 'comment' ? open.in : open.open;
  if (elements === undefined) return {kind: 'ended', at};
  for (const token of rawTokens(raw, at)) {
    at += token.raw.length;
    if (token.type !== 'html') continue;
    const after = openAfter(elements, token.raw, rules);
    if (after === undefined) return {kind: 'ended', at};
    // A comment left open runs to the end.
    if (after.kind === 'comment') return after;
    elements = after.open;
  }
  return {kind: 'asWritten', open: elements};
}

const noHtml: readonly string[] = [];

function htmlIn(token: Token): readonly string[] {
  const inline = known(token);
  if (inline.type === 'html') return [inline.raw];
  return 'tokens' in inline && inline.tokens !== undefined ? inline.tokens.flatMap(htmlIn) : noHtml;
}

const codeTag = /^<\/?code(?![A-Za-z0-9-])/i;

export const literal = (raw: string): Token => ({type: 'escape', raw, text: raw});

/**
 * Where each `<code>` among `tokens` ends, which holds its source as written: the index of its
 * closing tag, or, left open, of the end, as `rules` close it; Markdown's show it as written.
 */
export function codeEnds(tokens: readonly Token[], rules: HtmlRules): ReadonlyMap<number, number> {
  const ends = new Map<number, number>();
  const opened: number[] = [];
  for (const [index, token] of tokens.entries()) {
    if (token.type !== 'html' || !codeTag.test(token.raw)) continue;
    const tag = tokenTag(token, rules);
    if (tag?.name !== 'code') continue;
    if (tag.kind === 'opening') opened.push(index);
    else {
      const opening = opened.pop();
      if (opening !== undefined) ends.set(opening, index);
    }
  }
  if (rules.reads === 'browser') for (const opening of opened) ends.set(opening, tokens.length);
  return ends;
}

interface AsWrittenTokens {
  readonly tokens: Token[];
  readonly open: OpenRaw | undefined;
}

/**
 * `tokens`, a list of inline tokens, with what an element `rules` show as written holds
 * (`<script>`) as written: from the token its opening tag is in to the one its closing tag is in;
 * and what's left open at their end. A tag in `<code>` opens nothing. A `<!--` that marked leaves
 * as text, without its `-->` in the paragraph, is text, as CommonMark has it.
 */
export function inlineAsWritten(tokens: readonly Token[], rules: HtmlRules): AsWrittenTokens {
  if (rules.reads === 'markdown') return {tokens: [...tokens], open: undefined};
  const code = codeEnds(tokens, rules);
  const read: Token[] = [];
  let span: Token[] = [];
  let open: AsWrittenElements | undefined;
  let comment: OpenRaw | undefined;
  const endSpan = () => {
    if (span.length > 0) read.push(literal(span.map((token) => token.raw).join('')));
    span = [];
  };
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token === undefined) break;
    const codeEnd = open === undefined ? code.get(index) : undefined;
    if (codeEnd !== undefined) {
      for (const inCode of tokens.slice(index, codeEnd + 1)) read.push(inCode);
      index = codeEnd;
      continue;
    }
    let inSpan = open !== undefined;
    for (const raw of htmlIn(token)) {
      inSpan ||= showsAsWritten(raw, rules);
      const after = openAfter(open, raw, rules);
      comment = after?.kind === 'comment' ? after : undefined;
      open = after?.kind === 'asWritten' ? after.open : comment?.in;
    }
    if (!inSpan) read.push(token);
    else {
      span.push(token);
      if (open === undefined) endSpan();
    }
  }
  endSpan();
  return {
    tokens: read,
    open: comment ?? (open === undefined ? undefined : {kind: 'asWritten', open}),
  };
}

const asciiWhitespace = /[\t\n\f\r ]+/;

// `search`, unlike `test`, ignores a global expression's `lastIndex`.
const matches = (values: readonly (string | RegExp)[], value: string) =>
  values.some((kept) => (kept instanceof RegExp ? value.search(kept) >= 0 : kept === value));

function keptValue(name: string, values: KeptValues, written: string): string | null {
  if (values === 'any') return written;
  if (name !== 'class') return matches(values, written) ? written : null;
  const classes = written.split(asciiWhitespace).filter((value) => matches(values, value));
  return classes.length === 0 ? null : classes.join(' ');
}

const ids = (list: string) => list.replaceAll(/[^\t\n\f\r ]+/g, (id) => `user-content-${id}`);

const prefixed: ReadonlyMap<string, (value: string) => string> = new Map([
  ['id', (id: string) => `user-content-${id}`],
  ['name', (name: string) => `user-content-${name}`],
  ['aria-describedby', ids],
  ['aria-labelledby', ids],
]);

/**
 * `raw` as a tag `rules` draw, with the attributes it keeps, or `null`. A void element's closing tag
 * draws nothing, but `</br>`, which a browser reads as `<br>`.
 */
export function drawnTag(raw: string, rules: HtmlRules): HtmlTag | null {
  let drawn = drawnTags.get(rules);
  if (drawn === undefined) {
    drawn = new Map();
    drawnTags.set(rules, drawn);
  }
  return remembered(drawn, raw, (tag) => readDrawnTag(tag, rules));
}

const drawnTags = new WeakMap<HtmlRules, Map<string, HtmlTag | null>>();

function readDrawnTag(raw: string, rules: HtmlRules): HtmlTag | null {
  const tag = writtenTag(raw);
  const allowed = tag === null ? undefined : rules.tags.get(tag.name);
  if (tag === null || allowed === undefined) return null;
  if (tag.kind === 'closing' && tag.name === 'br' && rules.reads === 'browser')
    return {kind: 'opening', name: 'br', attributes: new Map()};
  if (tag.kind === 'closing') return voidTags.has(tag.name) ? null : tag;
  if (tag.selfClosed && !voidTags.has(tag.name) && rules.reads === 'markdown') return null;
  const attributes = new Map<string, string>();
  for (const [, key = '', double, single, unquoted] of tag.list.matchAll(attributePattern)) {
    const name = key.toLowerCase();
    const kept = allowed.get(name);
    // A browser keeps an attribute's first value.
    if (kept === undefined || attributes.has(name)) continue;
    const value = keptValue(name, kept, decodeReferences(double ?? single ?? unquoted ?? ''));
    if (value !== null) attributes.set(name, prefixed.get(name)?.(value) ?? value);
  }
  return {kind: 'opening', name: tag.name, attributes};
}

export const tokenTag = (token: Token, rules: HtmlRules): HtmlTag | null =>
  known(token).type === 'html' ? drawnTag(token.raw, rules) : null;

export const isBreak = (raw: string, rules: HtmlRules): boolean =>
  drawnTag(raw.trim(), rules)?.name === 'br';

const htmlToken = (raw: string): Token => ({
  type: 'html',
  raw,
  text: raw,
  block: false,
  inLink: false,
  inRawBlock: false,
});

const textToken = (raw: string): Token => ({type: 'text', raw, text: raw});

/**
 * The first index of `needle` from `from` on in `text`, before `end`, or -1: each call searches
 * forward from the last answer, so the calls together read `text` once.
 */
export function finder(text: string, needle: string, end = text.length): (from: number) => number {
  let found = -2;
  return (from) => {
    if (found === -1 || found >= from) return found;
    const index = text.indexOf(needle, from);
    found = index < 0 || index >= end ? -1 : index;
    return found;
  };
}

/** The comments and the like of raw HTML, as CommonMark has them: how each opens and ends. */
const comments = [
  {opening: '<!--', end: '-->'},
  {opening: '<?', end: '?>'},
  {opening: '<![CDATA[', end: ']]>'},
] as const;

const declaration = /<![A-Za-z]/y;

/** The comment, processing instruction, CDATA or declaration `raw` starts at `at`, if it does. */
function commentAt(
  raw: string,
  at: number,
): {readonly opening: number; readonly end: string} | undefined {
  // `<!-->` and `<!--->` are whole comments.
  for (const whole of ['<!-->', '<!--->'])
    if (raw.startsWith(whole, at)) return {opening: whole.length - 3, end: '-->'};
  const comment = comments.find(({opening}) => raw.startsWith(opening, at));
  if (comment !== undefined) return {opening: comment.opening.length, end: comment.end};
  return match(declaration, raw, at) === undefined ? undefined : {opening: 2, end: '>'};
}

/**
 * The end of the comment or the like that `raw`, raw HTML, opens and leaves open, such as `-->`
 * for `<!-- a`, should `rules` remove it: it holds what follows, to its end, as a browser reads it.
 */
function openComment(raw: string, rules: HtmlRules): string | undefined {
  // A tag, most often.
  if (raw[1] !== '!' && raw[1] !== '?') return undefined;
  const comment = rules.reads === 'browser' ? commentAt(raw, 0) : undefined;
  if (comment === undefined || raw.indexOf(comment.end, comment.opening) >= 0) return undefined;
  return comment.end;
}

/**
 * Raw HTML's tokens from `from` on, as CommonMark passes it on: tags, comments and the like, and
 * the text between them, which holds no Markdown. A comment left open runs to the end, as a
 * browser reads it. Each search for an end goes forward once.
 */
function* rawTokens(raw: string, from: number): Generator<Token> {
  const ends = new Map<string, (from: number) => number>();
  const endOf = (needle: string) => {
    const end = ends.get(needle) ?? finder(raw, needle);
    ends.set(needle, end);
    return end;
  };
  let text = from;
  for (let at = raw.indexOf('<', from); at >= 0; at = raw.indexOf('<', at + 1)) {
    const comment = commentAt(raw, at);
    const end = comment === undefined ? -1 : endOf(comment.end)(at + comment.opening);
    const tag =
      comment === undefined
        ? (match(openTag, raw, at) ?? match(closingTag, raw, at))?.[0]
        : raw.slice(at, end < 0 ? raw.length : end + comment.end.length);
    if (tag === undefined) continue;
    if (at > text) yield textToken(raw.slice(text, at));
    yield htmlToken(tag);
    text = at + tag.length;
    at = text - 1;
  }
  if (text < raw.length) yield textToken(raw.slice(text));
}

/** An HTML block's tokens: see `rawTokens`. */
export const htmlTokens = (raw: string): Token[] => [...rawTokens(raw, 0)];

export function htmlBlockTokens(raw: string, reading: HtmlBlockReading): Token[] | null {
  if (reading === 'written') return null;
  return reading === 'html' ? htmlTokens(raw) : lexInline(raw);
}

/** Each attribute that holds an address (html-url-attributes' and `background`), and its kind. */
const addresses: ReadonlyMap<string, 'link' | 'image'> = new Map([
  ['action', 'link'],
  ['background', 'image'],
  ['cite', 'link'],
  ['data', 'image'],
  ['formaction', 'link'],
  ['href', 'link'],
  ['icon', 'image'],
  ['itemid', 'link'],
  ['manifest', 'image'],
  ['ping', 'link'],
  ['poster', 'image'],
  ['src', 'image'],
]);

/**
 * `url`, the value of the attribute `name`, as safety.ts allows it, or `null`: an `href` a web or
 * mail address, a `srcset` its candidates, any other a web address.
 */
function checkedAddress(name: string, url: string, urlTransform: UrlTransform | undefined) {
  if (name === 'srcset') {
    const srcset = safeSrcset(url, urlTransform);
    return srcset === '' ? null : srcset;
  }
  const kind = addresses.get(name);
  if (kind === undefined) return url;
  if (name !== 'href') return safeAddress(url, kind, urlTransform);
  const target = linkTarget(url, urlTransform);
  return target?.kind === 'web' ? target.href : null;
}

export function elementAttributes(
  attributes: ReadonlyMap<string, string>,
  urlTransform: UrlTransform | undefined,
): Readonly<Record<string, string>> {
  const shown: [string, string][] = [];
  for (const [name, written] of attributes) {
    const address = checkedAddress(name, written, urlTransform);
    if (address !== null) shown.push([name, address]);
  }
  return Object.fromEntries(shown);
}

const isSpace = (character: string | undefined) =>
  character === ' ' ||
  character === '\t' ||
  character === '\n' ||
  character === '\f' ||
  character === '\r';

/**
 * The descriptors of a `srcset` candidate from `position` to the comma that ends it, as the HTML
 * standard's algorithm tokenizes them, and where the next candidate starts.
 */
function descriptorsAt(srcset: string, start: number) {
  const descriptors: string[] = [];
  let descriptor = '';
  let parenthesized = false;
  let position = start;
  const end = () => {
    if (descriptor !== '') descriptors.push(descriptor);
    descriptor = '';
  };
  for (; position < srcset.length; position++) {
    const character = srcset[position] ?? '';
    if (parenthesized) {
      descriptor += character;
      parenthesized = character !== ')';
    } else if (isSpace(character)) end();
    else if (character === ',') {
      position++;
      break;
    } else {
      descriptor += character;
      parenthesized = character === '(';
    }
  }
  end();
  return {descriptors, next: position};
}

const width = /^[0-9]+[wh]$/;
const density = /^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][-+]?[0-9]+)?x$/;

function validDescriptors(descriptors: readonly string[]): boolean {
  const kinds = descriptors.map((descriptor) => {
    if (density.test(descriptor)) return 'x';
    return width.test(descriptor) && Number.parseInt(descriptor, 10) > 0 ? descriptor.at(-1) : '';
  });
  const joined = kinds.join('');
  return joined === '' || joined === 'x' || joined === 'w' || joined === 'wh' || joined === 'hw';
}

/**
 * A `srcset`, read as a browser reads it (the HTML standard's algorithm): the valid candidates whose
 * address safety.ts allows, as `urlTransform` gives it, each with its descriptors.
 */
function safeSrcset(srcset: string, urlTransform: UrlTransform | undefined): string {
  const candidates: string[] = [];
  let position = 0;
  while (position < srcset.length) {
    while (isSpace(srcset[position]) || srcset[position] === ',') position++;
    if (position >= srcset.length) break;
    const start = position;
    while (position < srcset.length && !isSpace(srcset[position])) position++;
    let end = position;
    let descriptors: string[] = [];
    // An address that ends in a comma ends its candidate, which then has no descriptor.
    if (srcset[end - 1] === ',') {
      while (end > start && srcset[end - 1] === ',') end--;
    } else {
      ({descriptors, next: position} = descriptorsAt(srcset, position));
    }
    const address = safeAddress(srcset.slice(start, end), 'image', urlTransform);
    if (address !== null && validDescriptors(descriptors))
      candidates.push([address, ...descriptors].join(' '));
  }
  return candidates.join(', ');
}

export function imageSource(
  {attributes}: OpeningTag,
  urlTransform: UrlTransform | undefined,
): ImageSource | undefined {
  const srcset = safeSrcset(attributes.get('srcset') ?? '', urlTransform);
  if (srcset === '') return undefined;
  return {srcset, media: attributes.get('media') ?? null, type: attributes.get('type') ?? null};
}

type Children = InlineNode[];

export const markdownTags = {
  b: (children: Children) => ({type: 'strong', children}),
  strong: (children: Children) => ({type: 'strong', children}),
  i: (children: Children) => ({type: 'emphasis', children}),
  em: (children: Children) => ({type: 'emphasis', children}),
  s: (children: Children) => ({type: 'strikethrough', children}),
  strike: (children: Children) => ({type: 'strikethrough', children}),
  del: (children: Children) => ({type: 'strikethrough', children}),
  kbd: (children: Children) => ({type: 'keyboard', children}),
  sub: (children: Children) => ({type: 'subscript', children}),
  sup: (children: Children) => ({type: 'superscript', children}),
  u: (children: Children) => ({type: 'underline', children}),
  mark: (children: Children) => ({type: 'highlight', children}),
  small: (children: Children) => ({type: 'small', children}),
} as const satisfies Record<string, (children: Children) => InlineNode>;

export const isMarkdownTag = (name: string): name is keyof typeof markdownTags =>
  Object.hasOwn(markdownTags, name);
