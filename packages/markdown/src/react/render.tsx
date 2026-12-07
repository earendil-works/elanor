// Nodes to React elements, each construct as the component `MarkdownComponents` names for it.
import type {ReactNode} from 'react';

import type {
  BlockNode,
  BreakNode,
  CodeBlockNode,
  DiagramNode,
  ImageNode,
  InlineNode,
  ListItemNode,
  ListNode,
  MathNode,
  TableNode,
  TableRowNode,
  ThematicBreakNode,
} from '../core/index.ts';
import type {MarkdownComponents} from './components.ts';

import styles from './markdown.module.css';

/**
 * How a block renders: with these components, and with each paragraph's last two words together.
 * `complete: false`: the block is where a text being written grows, so its last paragraph doesn't
 * keep them together yet; the paragraphs before it are complete.
 */
export interface Rendering {
  readonly components: MarkdownComponents;
  readonly complete: boolean;
}

/**
 * Where the open rest's held tail starts: after what shows, inside the innermost last block, so a
 * reveal can place what stands for the text still to come.
 */
const holdMarker = <span key="hold" data-reveal="hold" />;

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

/** A run of pictures, a space between each two, as between words. */
function renderImages(nodes: readonly InlineNode[], rendering: Rendering, key: number): ReactNode {
  const {images: Images, image: Image} = rendering.components;
  const pictures = nodes.filter((node): node is ImageNode => node.type === 'image');
  return (
    <Images key={key}>
      {pictures.map((picture, index) => [
        index === 0 ? null : ' ',
        <Image key={index} src={picture.src} alt={picture.alt} title={picture.title} />,
      ])}
    </Images>
  );
}

/** `inLink`: a picture inside a link renders as its description, so nothing pressable nests. */
function renderInline(
  nodes: readonly InlineNode[],
  rendering: Rendering,
  inLink: boolean,
): ReactNode[] {
  const rendered: ReactNode[] = [];
  let index = 0;
  while (index < nodes.length) {
    const node = nodes[index];
    if (node === undefined) break;
    if (node.type === 'image' && !inLink) {
      const end = runEnd(nodes, index);
      rendered.push(renderImages(nodes.slice(index, end), rendering, index));
      index = end;
      continue;
    }
    rendered.push(renderInlineNode(node, rendering, inLink, index));
    index++;
  }
  return rendered;
}

function renderInlineNode(
  node: InlineNode,
  rendering: Rendering,
  inLink: boolean,
  key: number,
): ReactNode {
  switch (node.type) {
    case 'text':
      return node.value;
    case 'image':
      return node.alt;
    case 'break': {
      const Break = rendering.components.break;
      return <Break key={key} />;
    }
    case 'inlineCode': {
      const InlineCode = rendering.components.inlineCode;
      return <InlineCode key={key} code={node.code} />;
    }
    case 'link': {
      const Link = rendering.components.link;
      return (
        <Link key={key} target={node.target} title={node.title}>
          {renderInline(node.children, rendering, true)}
        </Link>
      );
    }
    case 'math': {
      const Formula = rendering.components.math;
      return <Formula key={key} tex={node.tex} layout={node.layout} />;
    }
    case 'mention': {
      const Mention = rendering.components.mention;
      return <Mention key={key} name={node.name} />;
    }
    case 'fileReference': {
      const FileReference = rendering.components.fileReference;
      return <FileReference key={key} place={node.place} path={node.path} />;
    }
    default: {
      const Component = rendering.components[node.type];
      return <Component key={key}>{renderInline(node.children, rendering, inLink)}</Component>;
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
 * code, a link, a formula or another element doesn't.
 */
function renderParagraph(
  nodes: readonly InlineNode[],
  rendering: Rendering,
  hold: boolean,
  key: number,
  tight: boolean,
): ReactNode {
  const content = renderInline(nodes, rendering, false);
  const last = nodes.at(-1);
  if (rendering.complete && last?.type === 'text') {
    content[content.length - 1] = lastWordsTogether(last.value);
  }
  if (hold) content.push(holdMarker);
  if (tight) return content;
  const Paragraph = rendering.components.paragraph;
  return <Paragraph key={key}>{content}</Paragraph>;
}

function renderRow(
  row: TableRowNode,
  widths: readonly number[],
  rendering: Rendering,
  head: boolean,
  hold: boolean,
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
          {renderInline(cell.children, rendering, false)}
          {hold && index === last ? holdMarker : null}
        </Cell>
      ))}
    </Row>
  );
}

function renderTable(node: TableNode, rendering: Rendering, hold: boolean, key: number): ReactNode {
  const Table = rendering.components.table;
  const last = node.body.length - 1;
  return (
    <Table
      key={key}
      head={renderRow(node.head, node.columnWidths, rendering, true, hold && last < 0, 0)}
      body={node.body.map((row, index) =>
        renderRow(row, node.columnWidths, rendering, false, hold && index === last, index),
      )}
    />
  );
}

function renderListItem(
  item: ListItemNode,
  rendering: Rendering,
  loose: boolean,
  hold: boolean,
  key: number,
): ReactNode {
  const ListItem = rendering.components.listItem;
  const content =
    item.children.length === 0 && hold
      ? holdMarker
      : renderBlocks(item.children, rendering, hold, !loose);
  return (
    <ListItem key={key} task={item.task}>
      {content}
    </ListItem>
  );
}

function renderList(node: ListNode, rendering: Rendering, hold: boolean, key: number): ReactNode {
  const List = rendering.components.list;
  const last = node.children.length - 1;
  // Only the last item can still grow.
  const before = rendering.complete ? rendering : {...rendering, complete: true};
  const items = node.children.map((item, index) =>
    renderListItem(
      item,
      index === last ? rendering : before,
      node.loose,
      hold && index === last,
      index,
    ),
  );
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

function renderBlock(
  node: BlockNode,
  rendering: Rendering,
  hold: boolean,
  key: number,
  tight: boolean,
): ReactNode {
  switch (node.type) {
    case 'paragraph':
      return renderParagraph(node.children, rendering, hold, key, tight);
    case 'heading': {
      const Heading = rendering.components.heading;
      return (
        <Heading key={key} depth={node.depth}>
          {renderInline(node.children, rendering, false)}
          {hold ? holdMarker : null}
        </Heading>
      );
    }
    case 'blockquote': {
      const Blockquote = rendering.components.blockquote;
      const content =
        node.children.length === 0 && hold
          ? holdMarker
          : renderBlocks(node.children, rendering, hold, false);
      return <Blockquote key={key}>{content}</Blockquote>;
    }
    case 'list':
      return renderList(node, rendering, hold, key);
    case 'table':
      return renderTable(node, rendering, hold, key);
    default:
      return [renderLeaf(node, rendering, key), hold ? holdMarker : null];
  }
}

/** A block without other content in it. */
type LeafBlockNode =
  | ThematicBreakNode
  | BreakNode
  | CodeBlockNode
  | MathNode<'display'>
  | DiagramNode;

function renderLeaf(node: LeafBlockNode, rendering: Rendering, key: number): ReactNode {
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

/**
 * `hold`: the held tail of the open rest starts after these blocks. `tight`: the blocks are a
 * tight list item's, whose paragraphs are their text alone.
 */
export function renderBlocks(
  nodes: readonly BlockNode[],
  rendering: Rendering,
  hold: boolean,
  tight = false,
): ReactNode[] {
  const last = nodes.length - 1;
  // Only the last block can still grow.
  const before = rendering.complete ? rendering : {...rendering, complete: true};
  return nodes.map((node, index) =>
    renderBlock(node, index === last ? rendering : before, hold && index === last, index, tight),
  );
}
