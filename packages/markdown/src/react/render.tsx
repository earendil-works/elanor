// Nodes to React elements, each construct as the component `MarkdownComponents` names for it.
import {Fragment, memo, type ReactNode} from 'react';

import {blockAlign, headingDepths, isHeading, tableAlign} from '../core/html.ts';
import type {
  BlockNode,
  BreakNode,
  CodeBlockNode,
  DiagramNode,
  ElementNode,
  ImageNode,
  InlineNode,
  ListItemNode,
  ListNode,
  MathNode,
  ParagraphNode,
  PhrasingNode,
  TableNode,
  TableRowNode,
  ThematicBreakNode,
} from '../core/index.ts';
import {plainText} from '../core/parse.ts';
import {textWidth} from '../core/text-width.ts';
import type {MarkdownComponents} from './components.ts';
import {MarkdownInLinkContext} from './context.ts';
import {MarkdownElement} from './defaults.tsx';

import styles from './markdown.module.css';

/**
 * How a node renders: with these components, and with each paragraph's last two words together.
 * `complete: false`: the node is where a text being written grows, so its last paragraph doesn't
 * keep them together yet; the paragraphs before it are complete. `hold`: the held tail of the open
 * rest starts after the node. `tight`: the node is in a tight list item, whose paragraphs are their
 * text alone. `inLink`: the node is in a link, or another thing a press acts on, where a picture
 * renders with `inLink` and a link as its content, so nothing pressable nests.
 */
export interface Rendering {
  readonly components: MarkdownComponents;
  readonly complete: boolean;
  readonly hold: boolean;
  readonly tight: boolean;
  readonly inLink: boolean;
}

/** How a node's child renders: only its last child can still grow, or hold the tail after it. */
function child(rendering: Rendering, last: boolean): Rendering {
  return last || (rendering.complete && !rendering.hold)
    ? rendering
    : {...rendering, complete: true, hold: false};
}

/**
 * Where the open rest's held tail starts: after what shows, inside the innermost last block, so a
 * reveal can place what stands for the text still to come.
 */
const holdMarker = <span key="hold" data-reveal="hold" />;

function renderInLink(rendering: Rendering, render: (inside: Rendering) => ReactNode[]) {
  return [
    <MarkdownInLinkContext key="in-link" value>
      {render({...rendering, inLink: true})}
    </MarkdownInLinkContext>,
  ];
}

const isSpace = (node: InlineNode) =>
  node.type === 'break' || (node.type === 'text' && node.value.trim() === '');

/**
 * The index after the run of pictures that starts at `start`: pictures with nothing but spaces
 * and line breaks between them. A run ends at its last picture.
 */
function runEnd(nodes: readonly InlineNode[], start: number): number {
  let end = start + 1;
  for (let index = end; index < nodes.length; index++) {
    const node = nodes[index];
    if (node?.type === 'image') end = index + 1;
    else if (node === undefined || !isSpace(node)) break;
  }
  return end;
}

const imageProps = ({src, alt, title, width, height, sources}: ImageNode, inLink: boolean) => ({
  src,
  alt,
  title,
  width,
  height,
  sources,
  inLink,
});

/** A run of pictures, a space between each two, as between words. */
function renderImages(nodes: readonly InlineNode[], rendering: Rendering, key: number): ReactNode {
  const {images: Images, image: Image} = rendering.components;
  const pictures = nodes.filter((node): node is ImageNode => node.type === 'image');
  return (
    <Images key={key}>
      {pictures.map((picture, index) => [
        index === 0 ? null : ' ',
        <Image key={index} {...imageProps(picture, false)} />,
      ])}
    </Images>
  );
}

function renderInline(nodes: readonly InlineNode[], rendering: Rendering): ReactNode[] {
  const rendered: ReactNode[] = [];
  let index = 0;
  while (index < nodes.length) {
    const node = nodes[index];
    if (node === undefined) break;
    if (node.type !== 'image') {
      rendered.push(renderInlineNode(node, rendering, index));
      index++;
    } else if (rendering.inLink) {
      const Image = rendering.components.image;
      rendered.push(<Image key={index} {...imageProps(node, true)} />);
      index++;
    } else {
      const end = runEnd(nodes, index);
      rendered.push(renderImages(nodes.slice(index, end), rendering, index));
      index = end;
    }
  }
  return rendered;
}

function renderInlineNode(
  node: Exclude<InlineNode, ImageNode>,
  rendering: Rendering,
  key: number,
): ReactNode {
  switch (node.type) {
    case 'text':
      return node.value;
    case 'break':
    case 'math':
      return renderLeaf(node, rendering, key);
    case 'inlineCode': {
      const InlineCode = rendering.components.inlineCode;
      return <InlineCode key={key} code={node.code} />;
    }
    case 'link': {
      if (rendering.inLink)
        return <Fragment key={key}>{renderInline(node.children, rendering)}</Fragment>;
      const Link = rendering.components.link;
      return (
        <Link key={key} target={node.target} title={node.title}>
          {renderInLink(rendering, (inside) => renderInline(node.children, inside))}
        </Link>
      );
    }
    case 'mention': {
      const Mention = rendering.components.mention;
      return <Mention key={key} name={node.name} />;
    }
    case 'fileReference': {
      const FileReference = rendering.components.fileReference;
      return <FileReference key={key} place={node.place} path={node.path} />;
    }
    case 'element': {
      if (node.name === 'a' && rendering.inLink)
        return <Fragment key={key}>{renderInline(node.children, rendering)}</Fragment>;
      const content =
        node.name === 'a'
          ? renderInLink(rendering, (inside) => renderInline(node.children, inside))
          : renderInline(node.children, rendering);
      return renderElement(node, content.length === 0 ? undefined : content, rendering, key);
    }
    default: {
      const Component = rendering.components[node.type];
      return <Component key={key}>{renderInline(node.children, rendering)}</Component>;
    }
  }
}

/** A last word up to this long isn't left alone on a line, when it and the word before are up to `pairLength`. */
const lastWordLength = 12;
const pairLength = 24;

const isWhitespace = (text: string, index: number) => /\s/.test(text[index] ?? '');

/**
 * `text`, which ends a paragraph, with its last two words in an element that keeps them on one
 * line, so the last word never stands alone. Not with a no-break space: a copy stays as written.
 * Longer words fill a line well enough, and held together might not fit a narrow column.
 */
function lastWordsTogether(text: string): ReactNode {
  let start = text.length;
  while (start > 0 && !isWhitespace(text, start - 1)) start--;
  const last = text.length - start;
  while (start > 0 && isWhitespace(text, start - 1)) start--;
  const gap = start;
  while (start > 0 && !isWhitespace(text, start - 1)) start--;
  if (last === 0 || last > lastWordLength || gap === start || start === 0) return text;
  if (text.length - start > pairLength) return text;
  return [
    text.slice(0, start),
    <span key="together" className={styles.together}>
      {text.slice(start)}
    </span>,
  ];
}

/**
 * A complete paragraph that ends in text keeps its last two words together; one that ends in
 * code, a link, a formula or another element doesn't. In a tight list item, it's its text alone,
 * but a raw `<p align>`'s, whose paragraph aligns it.
 */
function renderParagraph(
  {children: nodes, align}: ParagraphNode,
  rendering: Rendering,
  key: number,
): ReactNode {
  const content = renderInline(nodes, rendering);
  const last = nodes.at(-1);
  if (rendering.complete && last?.type === 'text') {
    content[content.length - 1] = lastWordsTogether(last.value);
  }
  if (rendering.hold) content.push(holdMarker);
  if (rendering.tight && align === undefined) return content;
  const Paragraph = rendering.components.paragraph;
  return (
    <Paragraph key={key} align={align}>
      {content}
    </Paragraph>
  );
}

/** A table's row: in its head or its body, its cells as wide as the table's `widths`. */
interface RowPlace {
  readonly head: boolean;
  readonly widths: readonly number[];
}

function renderRow(
  row: TableRowNode,
  {head, widths}: RowPlace,
  rendering: Rendering,
  key: number,
): ReactNode {
  const {tableRow: Row, tableCell: Cell} = rendering.components;
  const last = row.children.length - 1;
  return (
    <Row key={key} head={head}>
      {row.children.map((cell, index) => (
        <Cell
          key={index}
          head={head}
          align={cell.align}
          column={index}
          columnWidth={widths[index] ?? 0}
        >
          {renderInline(cell.children, rendering)}
          {rendering.hold && index === last ? holdMarker : null}
        </Cell>
      ))}
    </Row>
  );
}

/**
 * A table's body row, rendered again only when it or how it renders changes: a long table's
 * complete rows keep their nodes, and its column widths, from update to update.
 */
const BodyRow = memo(function BodyRow({
  row,
  widths,
  ...rendering
}: {readonly row: TableRowNode; readonly widths: readonly number[]} & Rendering) {
  return renderRow(row, {head: false, widths}, rendering, 0);
});

function renderTable(node: TableNode, rendering: Rendering, key: number): ReactNode {
  const Table = rendering.components.table;
  const last = node.body.length - 1;
  const widths = node.columnWidths;
  return (
    <Table
      key={key}
      head={renderRow(node.head, {head: true, widths}, child(rendering, last < 0), 0)}
      body={node.body.map((row, index) => (
        <BodyRow key={index} row={row} widths={widths} {...child(rendering, index === last)} />
      ))}
    />
  );
}

/** A list item's blocks, or the hold marker in an item that has none yet. */
function renderListItem(item: ListItemNode, rendering: Rendering, key: number): ReactNode {
  const ListItem = rendering.components.listItem;
  const content =
    item.children.length === 0 && rendering.hold
      ? holdMarker
      : renderBlocks(item.children, rendering);
  return (
    <ListItem key={key} task={item.task}>
      {content}
    </ListItem>
  );
}

const Item = memo(function Item({item, ...rendering}: {readonly item: ListItemNode} & Rendering) {
  return renderListItem(item, rendering, 0);
});

function renderList(node: ListNode, rendering: Rendering, key: number): ReactNode {
  const List = rendering.components.list;
  const last = node.children.length - 1;
  const items = node.children.map((item, index) => (
    <Item key={index} item={item} {...child(rendering, index === last)} tight={!node.loose} />
  ));
  return node.ordered ? (
    <List key={key} ordered loose={node.loose} start={node.start}>
      {items}
    </List>
  ) : (
    <List key={key} ordered={false} loose={node.loose}>
      {items}
    </List>
  );
}

function renderBlock(node: BlockNode, rendering: Rendering, key: number): ReactNode {
  switch (node.type) {
    case 'paragraph':
      return renderParagraph(node, rendering, key);
    case 'heading': {
      const Heading = rendering.components.heading;
      return (
        <Heading key={key} depth={node.depth} align={node.align}>
          {renderInline(node.children, rendering)}
          {rendering.hold ? holdMarker : null}
        </Heading>
      );
    }
    case 'blockquote': {
      const Blockquote = rendering.components.blockquote;
      const content =
        node.children.length === 0 && rendering.hold
          ? holdMarker
          : renderBlocks(node.children, {...rendering, tight: false});
      return <Blockquote key={key}>{content}</Blockquote>;
    }
    case 'list':
      return renderList(node, rendering, key);
    case 'table':
      return renderTable(node, rendering, key);
    case 'element':
      return renderBlockElement(node, rendering, key);
    default:
      return [renderLeaf(node, rendering, key), rendering.hold ? holdMarker : null];
  }
}

/** A node without other content in it. */
type LeafNode = ThematicBreakNode | BreakNode | CodeBlockNode | MathNode | DiagramNode;

function renderLeaf(node: LeafNode, rendering: Rendering, key: number): ReactNode {
  switch (node.type) {
    case 'thematicBreak': {
      const ThematicBreak = rendering.components.thematicBreak;
      return <ThematicBreak key={key} />;
    }
    case 'break': {
      const Break = rendering.components.break;
      return <Break key={key} />;
    }
    case 'codeBlock': {
      const CodeBlock = rendering.components.codeBlock;
      return <CodeBlock key={key} code={node.code} language={node.language} open={node.open} />;
    }
    case 'math': {
      const Formula = rendering.components.math;
      return <Formula key={key} tex={node.tex} layout={node.layout} />;
    }
    case 'diagram': {
      const Diagram = rendering.components.diagram;
      return <Diagram key={key} source={node.source} />;
    }
  }
}

function renderElement(
  {name, attributes}: Pick<ElementNode, 'name' | 'attributes'>,
  children: ReactNode,
  rendering: Rendering,
  key: number,
): ReactNode {
  const {elements} = rendering.components;
  const Element = (Object.hasOwn(elements, name) ? elements[name] : undefined) ?? MarkdownElement;
  return (
    <Element key={key} name={name} attributes={attributes}>
      {children}
    </Element>
  );
}

type Part = BlockNode | PhrasingNode;

type BlockElement = ElementNode<Part>;

const isElement = (part: Part): part is BlockElement => part.type === 'element';

const elementsOf = (parts: readonly Part[], names: readonly string[]) =>
  parts.filter((part): part is BlockElement => isElement(part) && names.includes(part.name));

/**
 * An element's parts: its blocks and elements, and its runs of inline content, the hold marker after
 * the one that ends them.
 */
function renderParts(parts: readonly Part[], rendering: Rendering): ReactNode[] {
  const inside = {...rendering, tight: false};
  const last = parts.length - 1;
  const content = parts.map((part, index) => {
    const partRendering = child(inside, index === last);
    if (part.type !== 'phrasing') return <Block key={index} node={part} {...partRendering} />;
    return (
      <Fragment key={index}>
        {renderInline(part.children, partRendering)}
        {partRendering.hold ? holdMarker : null}
      </Fragment>
    );
  });
  if (content.length === 0 && rendering.hold) content.push(holdMarker);
  return content;
}

function renderBlockElement(node: BlockElement, rendering: Rendering, key: number): ReactNode {
  if (node.name === 'table') return renderRawTable(node, rendering, key);
  if (node.name === 'details') return renderDetails(node, rendering, key);
  const content = renderParts(node.children, rendering);
  if (isHeading(node.name)) {
    const Heading = rendering.components.heading;
    return (
      <Heading key={key} depth={headingDepths[node.name]} align={blockAlign(node.attributes.align)}>
        {content}
      </Heading>
    );
  }
  return renderElement(node, content.length === 0 ? undefined : content, rendering, key);
}

/**
 * A raw `<details>` as `details`: its first `<summary>`, in which nothing is pressable, and the
 * rest. The hold marker ends the summary while it's all there is.
 */
function renderDetails(node: BlockElement, rendering: Rendering, key: number): ReactNode {
  const Details = rendering.components.details;
  const [summary] = elementsOf(node.children, ['summary']);
  const rest = node.children.filter((part) => part !== summary);
  const label =
    summary === undefined
      ? null
      : renderInLink(rest.length === 0 ? rendering : child(rendering, false), (inside) =>
          renderParts(summary.children, inside),
        );
  return (
    <Details key={key} open={Object.hasOwn(node.attributes, 'open')} summary={label}>
      {renderParts(
        rest,
        summary !== undefined && rest.length === 0 ? child(rendering, false) : rendering,
      )}
    </Details>
  );
}

/** A raw cell's `colspan` or `rowspan`, as a browser reads a number, or `undefined`. */
const span = (written: string | undefined) => {
  const digits = /^\s*(\d+)/.exec(written ?? '')?.[1];
  return digits === undefined ? undefined : Number(digits);
};

/**
 * A raw table's cell: its column, how many it takes, and its `rowspan` as a browser reads it in its
 * row group, which bounds it, `0` reaching the group's end: Table has one body, which doesn't.
 */
interface PlacedCell {
  readonly cell: BlockElement;
  readonly column: number;
  readonly columns: number;
  readonly rows: number | undefined;
}

interface PlacedRow {
  readonly head: boolean;
  readonly cells: readonly PlacedCell[];
  /** Whether a cell of a row above takes the first column, and where those cells end. */
  readonly spannedFirst: boolean;
  readonly spannedTo: number;
}

/** The columns a cell takes, `from` up to `to`, in the `rows` below it still takes. */
interface Spanned {
  readonly from: number;
  readonly to: number;
  readonly rows: number;
}

/** `first` and `second`, each in the order of its first columns, in that order together. */
function merged(first: readonly Spanned[], second: readonly Spanned[]): Spanned[] {
  const spans: Spanned[] = [];
  let index = 0;
  for (const span of second) {
    for (let before = first[index]; before !== undefined && before.from <= span.from;) {
      spans.push(before);
      before = first[++index];
    }
    spans.push(span);
  }
  for (const span of first.slice(index)) spans.push(span);
  return spans;
}

/**
 * The rows of a raw table's row group, `section`, each cell in its column, as the cells of the
 * rows above take columns with `rowspan`: a cell goes in the first column they leave free.
 */
function placedRows(section: BlockElement, head: boolean): PlacedRow[] {
  const group = elementsOf(section.children, ['tr']);
  // The columns the rows above take, in the order of their first columns.
  let above: readonly Spanned[] = [];
  return group.map((row, index) => {
    const left = group.length - index;
    const spans: Spanned[] = [];
    let next = 0;
    let column = 0;
    const cells = elementsOf(row.children, ['td', 'th']).map((cell): PlacedCell => {
      for (let taken = above[next]; taken !== undefined && taken.from <= column;) {
        column = Math.max(column, taken.to);
        taken = above[++next];
      }
      const columns = Math.min(Math.max(span(cell.attributes.colspan) ?? 1, 1), 1_000);
      const written = span(cell.attributes.rowspan);
      const rows =
        written === undefined ? undefined : Math.min(written === 0 ? left : written, left);
      const placed = {cell, column, columns, rows};
      if (rows !== undefined && rows > 1)
        spans.push({from: column, to: column + columns, rows: rows - 1});
      column += columns;
      return placed;
    });
    const placed = {
      head,
      cells,
      spannedFirst: above[0]?.from === 0,
      spannedTo: above.reduce((to, taken) => Math.max(to, taken.to), 0),
    };
    const going = above.flatMap((taken) =>
      taken.rows > 1 ? [{...taken, rows: taken.rows - 1}] : [],
    );
    above = merged(going, spans);
    return placed;
  });
}

function renderRawTable(node: BlockElement, rendering: Rendering, key: number): ReactNode {
  const {table: Table, tableRow: Row, tableCell: Cell} = rendering.components;
  const sections = elementsOf(node.children, ['thead', 'tbody', 'tfoot']);
  const rows = sections.flatMap((section) => placedRows(section, section.name === 'thead'));
  const widths: number[] = [];
  let columns = 0;
  for (const {cells} of rows) {
    for (const {cell, column, columns: spanned} of cells) {
      columns = Math.max(columns, column + spanned);
      const width = textWidth(plainText(cell.children));
      if (spanned === 1) widths[column] = Math.max(widths[column] ?? 0, width);
    }
  }
  const lastRow = rows.length - 1;
  const rendered = rows.map(({head, cells, spannedFirst: start, spannedTo}, index) => {
    const end = spannedTo > 0 && spannedTo === columns;
    const lastCell = cells.length - 1;
    return (
      <Row
        key={index}
        head={head}
        spannedEdges={start && end ? 'both' : start ? 'start' : end ? 'end' : undefined}
      >
        {cells.map(({cell, column, rows: spannedRows}, cellIndex) => (
          <Cell
            key={cellIndex}
            head={cell.name === 'th'}
            align={tableAlign(cell.attributes.align)}
            column={column}
            columnWidth={widths[column] ?? 0}
            colSpan={span(cell.attributes.colspan)}
            rowSpan={spannedRows}
          >
            {renderParts(
              cell.children,
              child(rendering, index === lastRow && cellIndex === lastCell),
            )}
          </Cell>
        ))}
      </Row>
    );
  });
  const [caption] = elementsOf(node.children, ['caption']);
  const table = (
    <Table
      key={key}
      head={rows.some((row) => row.head) ? rendered.filter((_, index) => rows[index]?.head) : null}
      body={rendered.filter((_, index) => rows[index]?.head === false)}
      caption={
        caption === undefined ? undefined : renderParts(caption.children, child(rendering, false))
      }
    />
  );
  const markerInCell = (rows.at(-1)?.cells.length ?? 0) > 0;
  return rendering.hold && !markerInCell ? [table, holdMarker] : table;
}

const Block = memo(function Block({node, ...rendering}: {readonly node: BlockNode} & Rendering) {
  return renderBlock(node, rendering, 0);
});

export function renderBlocks(nodes: readonly BlockNode[], rendering: Rendering): ReactNode[] {
  const last = nodes.length - 1;
  return nodes.map((node, index) => renderBlock(node, child(rendering, index === last), index));
}
