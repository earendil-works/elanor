// Nodes as HTML, for tests only: written as the CommonMark and GFM specs write their expected HTML, so
// their examples compare as they are. Elanor's own nodes, which the specs don't have, are written as:
// local links `<span data-local>`, mentions `<span data-mention>`, file references
// `<span data-place data-path>`, formulas `<span data-math="inline">` or `<div data-math="display">`
// (a display formula in a line is a span), diagrams `<div data-diagram>`, code blocks without
// their closing fence `<pre data-open>`, and raw HTML elements as written, a void one as `<hr />`.
import type {
  BlockNode,
  ElementNode,
  ImageNode,
  InlineNode,
  ListItemNode,
  ListNode,
  PhrasingNode,
  TableAlign,
  TableRowNode,
} from '../../src/core/index.ts';
import type {InertMarkup} from './attacks.ts';

/** What `toHtml` writes, and nothing else. */
export const toHtmlMarkup: InertMarkup = {
  tags: new Set(
    'p h1 h2 h3 h4 h5 h6 hr blockquote ul ol li pre code em strong del a img br table thead tbody tr th td input kbd sub sup u mark small span div'.split(
      ' ',
    ),
  ),
  attributes: (name) =>
    'href src alt title align class start type checked disabled data-math data-diagram data-open data-local data-mention data-place data-path'
      .split(' ')
      .includes(name),
};

const escapeHtml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const titleAttribute = (title: string | null): string =>
  title === null ? '' : ` title="${escapeHtml(title)}"`;

const alignAttribute = {
  start: ' align="left"',
  center: ' align="center"',
  end: ' align="right"',
} satisfies Record<NonNullable<TableAlign>, string>;

const inlineTags = {
  strong: 'strong',
  emphasis: 'em',
  strikethrough: 'del',
  keyboard: 'kbd',
  subscript: 'sub',
  superscript: 'sup',
  underline: 'u',
  highlight: 'mark',
  small: 'small',
} as const;

function inline(nodes: readonly InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeHtml(node.value);
        case 'inlineCode':
          return `<code>${escapeHtml(node.code)}</code>`;
        case 'link':
          return node.target.kind === 'web'
            ? `<a href="${escapeHtml(node.target.href)}"${titleAttribute(node.title)}>${inline(node.children)}</a>`
            : `<span data-local="${escapeHtml(node.target.raw)}">${inline(node.children)}</span>`;
        case 'image':
          return image(node);
        case 'break':
          return '<br />\n';
        case 'mention':
          return `<span data-mention="${escapeHtml(node.name)}">@${escapeHtml(node.name)}</span>`;
        case 'fileReference':
          return `<span data-place="${escapeHtml(node.place)}" data-path="${escapeHtml(node.path)}">@${escapeHtml(node.place)}:${escapeHtml(node.path)}</span>`;
        case 'math':
          return `<span data-math="${node.layout}">${escapeHtml(node.tex)}</span>`;
        case 'element':
          return inlineElement(node);
        default: {
          const tag = inlineTags[node.type];
          return `<${tag}>${inline(node.children)}</${tag}>`;
        }
      }
    })
    .join('');
}

const attribute = (name: string, value: string | null): string =>
  value === null ? '' : ` ${name}="${escapeHtml(value)}"`;

/** A picture, in a `<picture>` with its sources when it has any. */
function image(node: ImageNode): string {
  const img = `<img src="${escapeHtml(node.src)}" alt="${escapeHtml(node.alt)}"${titleAttribute(node.title)}${attribute('width', node.width ?? null)}${attribute('height', node.height ?? null)} />`;
  if (node.sources === undefined) return img;
  const sources = node.sources.map(
    ({srcset, media, type}) =>
      `<source srcset="${escapeHtml(srcset)}"${attribute('media', media)}${attribute('type', type)} />`,
  );
  return `<picture>${sources.join('')}${img}</picture>`;
}

const voidElements: ReadonlySet<string> = new Set(
  'area br col embed hr img input source track wbr'.split(' '),
);

const opening = (node: Pick<ElementNode, 'name' | 'attributes'>): string =>
  `<${node.name}${Object.entries(node.attributes)
    .map(([name, value]) => attribute(name, value))
    .join('')}${voidElements.has(node.name) ? ' /' : ''}>`;

const inlineElement = (node: ElementNode): string =>
  voidElements.has(node.name)
    ? opening(node)
    : `${opening(node)}${inline(node.children)}</${node.name}>`;

/** An element among blocks: each block on a line of its own, as the specs write blocks. */
function blockElement(node: ElementNode<BlockNode | PhrasingNode>): string {
  if (voidElements.has(node.name)) return `${opening(node)}\n`;
  const content = node.children
    .map((child, index) =>
      child.type !== 'phrasing'
        ? block(child)
        : `${inline(child.children)}${index < node.children.length - 1 ? '\n' : ''}`,
    )
    .join('');
  const first = node.children[0]?.type === 'phrasing' || node.children.length === 0 ? '' : '\n';
  return `${opening(node)}${first}${content}</${node.name}>\n`;
}

const row = (node: TableRowNode, cell: 'th' | 'td'): string =>
  `<tr>\n${node.children
    .map(
      (child) =>
        `<${cell}${child.align === null ? '' : alignAttribute[child.align]}>${inline(child.children)}</${cell}>\n`,
    )
    .join('')}</tr>\n`;

/** In a tight list, a paragraph is its text alone, as in the specs. */
function listItem(node: ListItemNode, loose: boolean): string {
  const checkbox =
    node.task === null
      ? ''
      : `<input${node.task.checked ? ' checked=""' : ''} disabled="" type="checkbox"> `;
  let html = `<li>${checkbox}`;
  for (const child of node.children) {
    if (!loose && child.type === 'paragraph') html += inline(child.children);
    else html += `${html.endsWith('\n') ? '' : '\n'}${block(child)}`;
  }
  return `${html}</li>\n`;
}

function list(node: ListNode): string {
  const items = node.children.map((item) => listItem(item, node.loose)).join('');
  if (!node.ordered) return `<ul>\n${items}</ul>\n`;
  return `<ol${node.start === 1 ? '' : ` start="${node.start}"`}>\n${items}</ol>\n`;
}

function block(node: BlockNode): string {
  switch (node.type) {
    case 'paragraph':
      return `<p${attribute('align', node.align ?? null)}>${inline(node.children)}</p>\n`;
    case 'heading':
      return `<h${node.depth}${attribute('align', node.align ?? null)}>${inline(node.children)}</h${node.depth}>\n`;
    case 'thematicBreak':
      return '<hr />\n';
    case 'blockquote':
      return `<blockquote>\n${toHtml(node.children)}</blockquote>\n`;
    case 'list':
      return list(node);
    case 'table': {
      const body = node.body.map((child) => row(child, 'td')).join('');
      return `<table>\n<thead>\n${row(node.head, 'th')}</thead>\n${body === '' ? '' : `<tbody>\n${body}</tbody>\n`}</table>\n`;
    }
    case 'codeBlock': {
      const language =
        node.language === null ? '' : ` class="language-${escapeHtml(node.language)}"`;
      // The specs end the code with a line break; `code` doesn't.
      const code = node.code === '' ? '' : `${escapeHtml(node.code)}\n`;
      return `<pre${node.open ? ' data-open' : ''}><code${language}>${code}</code></pre>\n`;
    }
    case 'math':
      return `<div data-math="display">${escapeHtml(node.tex)}</div>\n`;
    case 'break':
      return '<br />\n';
    case 'diagram':
      return `<div data-diagram>${escapeHtml(node.source)}</div>\n`;
    case 'element':
      return blockElement(node);
  }
}

export function toHtml(nodes: readonly BlockNode[]): string {
  return nodes.map(block).join('');
}
