// The raw HTML tags drawn as their nodes: written without attributes, opened and closed within the
// same span of text, and `<br>`. All other HTML is text.
import type {InlineNode} from './nodes.ts';

type Children = InlineNode[];

/** Each tag's node, made from what's between its opening and closing tag. `<code>` keeps its source. */
const tagNodes = {
  b: (children: Children) => ({type: 'strong', children}),
  strong: (children: Children) => ({type: 'strong', children}),
  i: (children: Children) => ({type: 'emphasis', children}),
  em: (children: Children) => ({type: 'emphasis', children}),
  s: (children: Children) => ({type: 'strikethrough', children}),
  del: (children: Children) => ({type: 'strikethrough', children}),
  kbd: (children: Children) => ({type: 'keyboard', children}),
  sub: (children: Children) => ({type: 'subscript', children}),
  sup: (children: Children) => ({type: 'superscript', children}),
  u: (children: Children) => ({type: 'underline', children}),
  mark: (children: Children) => ({type: 'highlight', children}),
  small: (children: Children) => ({type: 'small', children}),
} as const satisfies Record<string, (children: Children) => InlineNode>;

export type InlineTagName = keyof typeof tagNodes | 'code';

export interface InlineTag {
  readonly name: InlineTagName;
  readonly closing: boolean;
}

const tagPattern = /^<(\/?)([A-Za-z]+)\s*>$/;

const isTagName = (name: string): name is InlineTagName =>
  name === 'code' || Object.hasOwn(tagNodes, name);

const breakTag = /^<br\s*\/?>$/i;

/** Whether `html` is `<br>`, `<br/>` or `<br />`, without attributes: a line break. */
export const isBreakTag = (html: string): boolean => breakTag.test(html.trim());

/** `html` as one of the allowed tags, opening or closing, or `null`. */
export function inlineTag(html: string): InlineTag | null {
  const match = tagPattern.exec(html);
  const name = match?.[2]?.toLowerCase();
  if (match === null || name === undefined || !isTagName(name)) return null;
  return {name, closing: match[1] === '/'};
}

/** The node for the allowed tag `name` around `children`; `<code>` around `source`. */
export function inlineTagNode(name: InlineTagName, children: Children, source: string): InlineNode {
  return name === 'code' ? {type: 'inlineCode', code: source} : tagNodes[name](children);
}

/** Whether `html`'s tags are all the allowed ones or `<br>`: then it's text with inline tags. */
export const onlyAllowedTags = (html: string): boolean =>
  [...html.matchAll(/<[^<>]*>?/g)].every(
    ([tag]) => tag.endsWith('>') && (inlineTag(tag) !== null || isBreakTag(tag)),
  );
