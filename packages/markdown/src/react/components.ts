import type {ClipboardEventHandler, ComponentType, ReactNode} from 'react';

import type {
  BlockAlign,
  CodeBlockNode,
  DiagramNode,
  ElementNode,
  FileReferenceNode,
  HeadingNode,
  ImageNode,
  InlineCodeNode,
  LinkNode,
  ListItemNode,
  MathNode,
  MentionNode,
  TableAlign,
} from '../core/index.ts';

/** A node's fields as props: everything but its `type` and its `children`. */
type NodeProps<Node> = Omit<Node, 'type' | 'children'>;

/** The props of a construct that holds other content. */
export interface MarkdownContentProps {
  readonly children: ReactNode;
}

/** Forward `onCopy` to the root element so copied formulas include their TeX delimiters. */
export interface MarkdownRootComponentProps extends MarkdownContentProps {
  readonly onCopy: ClipboardEventHandler<HTMLElement>;
}

/** A paragraph inherits `align` from a raw `<p>` tag. */
export interface MarkdownParagraphProps extends MarkdownContentProps {
  readonly align?: BlockAlign | undefined;
}

/** A heading inherits `align` from a raw heading tag such as `<h1>`. */
export interface MarkdownHeadingProps extends MarkdownContentProps, NodeProps<HeadingNode> {}

/**
 * In a `loose` list, blank lines separate items and paragraphs use the `paragraph` component. A
 * tight list renders paragraph content directly. `start` gives an ordered list's first number.
 */
export type MarkdownListProps = MarkdownContentProps &
  (
    | {readonly ordered: false; readonly loose: boolean}
    | {readonly ordered: true; readonly loose: boolean; readonly start: number}
  );

export interface MarkdownListItemProps extends MarkdownContentProps, NodeProps<ListItemNode> {}

/**
 * Table rows by section. The body can be empty. Unlike Markdown tables, HTML tables can have a
 * `caption` or no header (`head` is `null`).
 */
export interface MarkdownTableProps {
  readonly head: ReactNode;
  readonly body: ReactNode;
  readonly caption?: ReactNode;
}

/**
 * A header row has `head: true`. In HTML tables, `spannedEdges` identifies the edges that cells
 * from preceding rows occupy through `rowspan`.
 */
export interface MarkdownTableRowProps extends MarkdownContentProps {
  readonly head: boolean;
  readonly spannedEdges?: 'start' | 'end' | 'both' | undefined;
}

/**
 * Header cells, including `<th>`, have `head: true`. `align` comes from the delimiter row or HTML
 * cell and defaults to `null`. `column` starts at zero. `columnWidth` measures the widest text in
 * monospace characters, counting wide CJK characters and emoji as two. HTML cells can also specify
 * `colSpan` and `rowSpan`.
 */
export interface MarkdownTableCellProps extends MarkdownContentProps {
  readonly head: boolean;
  readonly align: TableAlign;
  readonly column: number;
  readonly columnWidth: number;
  readonly colSpan?: number | undefined;
  readonly rowSpan?: number | undefined;
}

export type MarkdownCodeBlockProps = NodeProps<CodeBlockNode>;

export type MarkdownMathProps = NodeProps<MathNode>;

export type MarkdownDiagramProps = NodeProps<DiagramNode>;

export type MarkdownInlineCodeProps = NodeProps<InlineCodeNode>;

export interface MarkdownLinkProps extends MarkdownContentProps, NodeProps<LinkNode> {}

/**
 * When `inLink` is true, the image sits inside a link or another interactive element, such as a
 * `<summary>`. Don't add a button or link.
 */
export interface MarkdownImageProps extends NodeProps<ImageNode> {
  readonly inLink: boolean;
}

export type MarkdownMentionProps = NodeProps<MentionNode>;

export type MarkdownFileReferenceProps = NodeProps<FileReferenceNode>;

/**
 * For `<details>`, `open` reflects the source attribute. `summary` contains the summary or `null`
 * if absent. `children` contains the rest.
 */
export interface MarkdownDetailsProps extends MarkdownContentProps {
  readonly open: boolean;
  readonly summary: ReactNode;
}

/**
 * The lowercase tag `name`, allowed `attributes` under their HTML names, and `children`. Markdown
 * checks addresses and prefixes IDs with `user-content-`. Void elements have no children.
 */
export interface MarkdownElementProps extends MarkdownContentProps, NodeProps<ElementNode> {}

/**
 * Components by node type. Each receives Elanor props and any nested content as `children`. Text
 * renders directly.
 */
export interface MarkdownComponents {
  /** The whole text. */
  readonly root: ComponentType<MarkdownRootComponentProps>;
  readonly paragraph: ComponentType<MarkdownParagraphProps>;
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
  /** A link. A picture inside it renders with `inLink`, and a link inside it as its content. */
  readonly link: ComponentType<MarkdownLinkProps>;
  readonly image: ComponentType<MarkdownImageProps>;
  /**
   * Groups adjacent images with a space between each pair. Inside a link, each image renders
   * separately.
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
  /** A raw `<details>`, which a press on its summary opens and closes. */
  readonly details: ComponentType<MarkdownDetailsProps>;
  /**
   * Override allowed HTML tags by lowercase name, such as `{citation: Citation}`. Other tags use
   * `MarkdownElement`. Tags with a Markdown equivalent use that component instead, such as `link`
   * for `<a>` and `heading` for `<h1>`.
   */
  readonly elements: Readonly<Partial<Record<string, ComponentType<MarkdownElementProps>>>>;
}
