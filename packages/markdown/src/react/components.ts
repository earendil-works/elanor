import type {ClipboardEventHandler, ComponentType, ReactNode} from 'react';

import type {
  HeadingDepth,
  LinkTarget,
  ListItemTask,
  MathLayout,
  SafeHref,
  TableAlign,
} from '../core/index.ts';

/** The props of a construct that holds other content. */
export interface MarkdownContentProps {
  readonly children: ReactNode;
}

/**
 * The element around the whole text. Spread `onCopy` on it: a copied formula then gives its TeX
 * with its delimiters.
 */
export interface MarkdownRootComponentProps extends MarkdownContentProps {
  readonly onCopy: ClipboardEventHandler<HTMLElement>;
}

/** `depth`: the number of `#`, or 1 and 2 for a heading underlined with `=` and `-`. */
export interface MarkdownHeadingProps extends MarkdownContentProps {
  readonly depth: HeadingDepth;
}

/**
 * `loose`: the items are separated by blank lines, and their paragraphs render as `paragraph`. In
 * a tight list, an item's paragraph is its text alone. `start`: a numbered list's first number.
 */
export type MarkdownListProps = MarkdownContentProps &
  (
    | {readonly ordered: false; readonly loose: boolean}
    | {readonly ordered: true; readonly loose: boolean; readonly start: number}
  );

/** `task`: the item's checkbox as written (`- [ ]`, `- [x]`), or `null` for an item without one. */
export interface MarkdownListItemProps extends MarkdownContentProps {
  readonly task: ListItemTask | null;
}

/** A table: its head row, and its body rows, which may be none. */
export interface MarkdownTableProps {
  readonly head: ReactNode;
  readonly body: ReactNode;
}

/** `head`: the row or cell is in the table's head. */
export interface MarkdownTableRowProps extends MarkdownContentProps {
  readonly head: boolean;
}

/**
 * `align`: the column's alignment, or `null` when the delimiter row sets none. `column`: the cell's
 * column, from 0. `columnWidth`: how wide the column's widest text sets, in characters of a
 * monospace font, a wide CJK character or an emoji as two (the table node's `columnWidths`).
 */
export interface MarkdownTableCellProps extends MarkdownContentProps {
  readonly head: boolean;
  readonly align: TableAlign;
  readonly column: number;
  readonly columnWidth: number;
}

/**
 * A fenced or indented code block. `code`: its text. `language`: the first word of its fence's info
 * string. `open`: its closing fence hasn't arrived, so more code may follow.
 */
export interface MarkdownCodeBlockProps {
  readonly code: string;
  readonly language: string | null;
  readonly open: boolean;
}

/** A formula in TeX, without its delimiters, in a line of text or on a line of its own. */
export interface MarkdownMathProps {
  readonly tex: string;
  readonly layout: MathLayout;
}

/** A ```mermaid block's source. */
export interface MarkdownDiagramProps {
  readonly source: string;
}

export interface MarkdownInlineCodeProps {
  readonly code: string;
}

/**
 * `target`: a web or mail address (`kind: 'web'`), or a local path, fragment or query as written
 * (`kind: 'local'`), which is never an address to open.
 */
export interface MarkdownLinkProps extends MarkdownContentProps {
  readonly target: LinkTarget;
  readonly title: string | null;
}

/** A picture. `alt`: its description, as plain text. */
export interface MarkdownImageProps {
  readonly src: SafeHref;
  readonly alt: string;
  readonly title: string | null;
}

/** `@name`: a person or an agent the text names, without the `@`. */
export interface MarkdownMentionProps {
  readonly name: string;
}

/** `@place:path`: a file the text names, on a machine or uploaded. */
export interface MarkdownFileReferenceProps {
  readonly place: string;
  readonly path: string;
}

/**
 * What each construct renders as, by its node type. Every entry gets Elanor's props for it, its
 * content as `children` where it has content. Text renders as text.
 */
export interface MarkdownComponents {
  /** The whole text. */
  readonly root: ComponentType<MarkdownRootComponentProps>;
  readonly paragraph: ComponentType<MarkdownContentProps>;
  readonly heading: ComponentType<MarkdownHeadingProps>;
  readonly thematicBreak: ComponentType;
  readonly blockquote: ComponentType<MarkdownContentProps>;
  readonly list: ComponentType<MarkdownListProps>;
  readonly listItem: ComponentType<MarkdownListItemProps>;
  readonly table: ComponentType<MarkdownTableProps>;
  readonly tableRow: ComponentType<MarkdownTableRowProps>;
  readonly tableCell: ComponentType<MarkdownTableCellProps>;
  readonly codeBlock: ComponentType<MarkdownCodeBlockProps>;
  /** `$…$`, `\(…\)`, `$$…$$`, `\[…\]` and ```math blocks. */
  readonly math: ComponentType<MarkdownMathProps>;
  readonly diagram: ComponentType<MarkdownDiagramProps>;
  /** A line break in a paragraph, or a `<br>` on a line of its own between blocks. */
  readonly break: ComponentType;
  readonly strong: ComponentType<MarkdownContentProps>;
  readonly emphasis: ComponentType<MarkdownContentProps>;
  readonly strikethrough: ComponentType<MarkdownContentProps>;
  readonly inlineCode: ComponentType<MarkdownInlineCodeProps>;
  /** A link. A picture inside a link renders as its description. */
  readonly link: ComponentType<MarkdownLinkProps>;
  readonly image: ComponentType<MarkdownImageProps>;
  /**
   * A run of pictures, with nothing but spaces and line breaks between them: the pictures, a space
   * between each two.
   */
  readonly images: ComponentType<MarkdownContentProps>;
  /** `<kbd>` */
  readonly keyboard: ComponentType<MarkdownContentProps>;
  /** `<sub>` */
  readonly subscript: ComponentType<MarkdownContentProps>;
  /** `<sup>` */
  readonly superscript: ComponentType<MarkdownContentProps>;
  /** `<u>` */
  readonly underline: ComponentType<MarkdownContentProps>;
  /** `<mark>` */
  readonly highlight: ComponentType<MarkdownContentProps>;
  /** `<small>` */
  readonly small: ComponentType<MarkdownContentProps>;
  readonly mention: ComponentType<MarkdownMentionProps>;
  readonly fileReference: ComponentType<MarkdownFileReferenceProps>;
}
