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
function renderImages(
  nodes: readonly InlineNode[],
  components: MarkdownComponents,
  key: number,
): ReactNode {
  const {images: Images, image: Image} = components;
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
  components: MarkdownComponents,
  inLink: boolean,
): ReactNode[] {
  const rendered: ReactNode[] = [];
  let index = 0;
  while (index < nodes.length) {
    const node = nodes[index];
    if (node === undefined) break;
    if (node.type === 'image' && !inLink) {
      const end = runEnd(nodes, index);
      rendered.push(renderImages(nodes.slice(index, end), components, index));
      index = end;
      continue;
    }
    rendered.push(renderInlineNode(node, components, inLink, index));
    index++;
  }
  return rendered;
}

function renderInlineNode(
  node: InlineNode,
  components: MarkdownComponents,
  inLink: boolean,
  key: number,
): ReactNode {
  switch (node.type) {
    case 'text':
      return node.value;
    case 'image':
      return node.alt;
    case 'break': {
      const Break = components.break;
      return <Break key={key} />;
    }
    case 'inlineCode': {
      const InlineCode = components.inlineCode;
      return <InlineCode key={key} code={node.code} />;
    }
    case 'link': {
      const Link = components.link;
      return (
        <Link key={key} target={node.target} title={node.title}>
          {renderInline(node.children, components, true)}
        </Link>
      );
    }
    case 'math': {
      const Formula = components.math;
      return <Formula key={key} tex={node.tex} layout={node.layout} />;
    }
    case 'mention': {
      const Mention = components.mention;
      return <Mention key={key} name={node.name} />;
    }
    case 'fileReference': {
      const FileReference = components.fileReference;
      return <FileReference key={key} place={node.place} path={node.path} />;
    }
    default: {
      const Component = components[node.type];
      return <Component key={key}>{renderInline(node.children, components, inLink)}</Component>;
    }
  }
}

function renderParagraph(
  nodes: readonly InlineNode[],
  components: MarkdownComponents,
  hold: boolean,
  key: number,
  tight: boolean,
): ReactNode {
  const content = [...renderInline(nodes, components, false), hold ? holdMarker : null];
  if (tight) return content;
  const Paragraph = components.paragraph;
  return <Paragraph key={key}>{content}</Paragraph>;
}

function renderRow(
  row: TableRowNode,
  components: MarkdownComponents,
  head: boolean,
  hold: boolean,
  key: number,
): ReactNode {
  const {tableRow: Row, tableCell: Cell} = components;
  const last = row.children.length - 1;
  return (
    <Row key={key} head={head}>
      {row.children.map((cell, index) => (
        <Cell key={index} head={head} align={cell.align}>
          {renderInline(cell.children, components, false)}
          {hold && index === last ? holdMarker : null}
        </Cell>
      ))}
    </Row>
  );
}

function renderTable(
  node: TableNode,
  components: MarkdownComponents,
  hold: boolean,
  key: number,
): ReactNode {
  const Table = components.table;
  const last = node.body.length - 1;
  return (
    <Table
      key={key}
      head={renderRow(node.head, components, true, hold && last < 0, 0)}
      body={node.body.map((row, index) =>
        renderRow(row, components, false, hold && index === last, index),
      )}
    />
  );
}

function renderListItem(
  item: ListItemNode,
  components: MarkdownComponents,
  loose: boolean,
  hold: boolean,
  key: number,
): ReactNode {
  const ListItem = components.listItem;
  const content =
    item.children.length === 0 && hold
      ? holdMarker
      : renderBlocks(item.children, components, hold, !loose);
  return (
    <ListItem key={key} task={item.task}>
      {content}
    </ListItem>
  );
}

function renderList(
  node: ListNode,
  components: MarkdownComponents,
  hold: boolean,
  key: number,
): ReactNode {
  const List = components.list;
  const last = node.children.length - 1;
  const items = node.children.map((item, index) =>
    renderListItem(item, components, node.loose, hold && index === last, index),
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
  components: MarkdownComponents,
  hold: boolean,
  key: number,
  tight: boolean,
): ReactNode {
  switch (node.type) {
    case 'paragraph':
      return renderParagraph(node.children, components, hold, key, tight);
    case 'heading': {
      const Heading = components.heading;
      return (
        <Heading key={key} depth={node.depth}>
          {renderInline(node.children, components, false)}
          {hold ? holdMarker : null}
        </Heading>
      );
    }
    case 'blockquote': {
      const Blockquote = components.blockquote;
      const content =
        node.children.length === 0 && hold
          ? holdMarker
          : renderBlocks(node.children, components, hold, false);
      return <Blockquote key={key}>{content}</Blockquote>;
    }
    case 'list':
      return renderList(node, components, hold, key);
    case 'table':
      return renderTable(node, components, hold, key);
    default:
      return [renderLeaf(node, components, key), hold ? holdMarker : null];
  }
}

/** A block without other content in it. */
type LeafBlockNode =
  | ThematicBreakNode
  | BreakNode
  | CodeBlockNode
  | MathNode<'display'>
  | DiagramNode;

function renderLeaf(node: LeafBlockNode, components: MarkdownComponents, key: number): ReactNode {
  switch (node.type) {
    case 'thematicBreak': {
      const ThematicBreak = components.thematicBreak;
      return <ThematicBreak key={key} />;
    }
    case 'break': {
      const Break = components.break;
      return <Break key={key} />;
    }
    case 'codeBlock': {
      const CodeBlock = components.codeBlock;
      return <CodeBlock key={key} code={node.code} language={node.language} open={node.open} />;
    }
    case 'math': {
      const Formula = components.math;
      return <Formula key={key} tex={node.tex} layout={node.layout} />;
    }
    case 'diagram': {
      const Diagram = components.diagram;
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
  components: MarkdownComponents,
  hold: boolean,
  tight = false,
): ReactNode[] {
  const last = nodes.length - 1;
  return nodes.map((node, index) =>
    renderBlock(node, components, hold && index === last, index, tight),
  );
}
