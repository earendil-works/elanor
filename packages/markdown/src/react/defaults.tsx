import {
  Blockquote,
  Checkbox,
  Emphasis,
  Heading,
  ImageGrid,
  InlineCode,
  KeyboardKey,
  Link,
  List,
  Prose,
  Separator,
  Strong,
  Table,
  Text,
  type ImageGridItemState,
  type ImageGridStatus,
} from '@earendil-works/elanor-react';
import {Children, useId, type ComponentPropsWithRef, type CSSProperties} from 'react';

import type {ListItemTask} from '../core/index.ts';
import {CodeBlock} from './code-block.tsx';
import type {
  MarkdownComponents,
  MarkdownContentProps,
  MarkdownFileReferenceProps,
  MarkdownHeadingProps,
  MarkdownImageProps,
  MarkdownInlineCodeProps,
  MarkdownLinkProps,
  MarkdownListItemProps,
  MarkdownListProps,
  MarkdownMentionProps,
  MarkdownRootComponentProps,
  MarkdownTableCellProps,
  MarkdownTableProps,
  MarkdownTableRowProps,
} from './components.ts';
import {useMarkdownPictures, useMarkdownTasks} from './context.ts';
import {Diagram} from './diagram.tsx';
import {Formula} from './formula.tsx';

import styles from './markdown.module.css';

/** Where a link opens: a new tab, which gets neither this page nor its address. */
const newTab = {target: '_blank', rel: 'noreferrer noopener'} as const;

// A web address checked by ./core starts with its scheme.
const mailAddress = /^mailto:/i;

function MarkdownLink({target, title, children}: MarkdownLinkProps) {
  if (target.kind === 'local') return children;
  // A mail address opens the mail app, not a page: it needs no tab.
  const opens = mailAddress.test(target.href) ? {} : newTab;
  return (
    <Link href={target.href} title={title ?? undefined} data-reveal="whole" {...opens}>
      {children}
    </Link>
  );
}

function ImageLink({src, alt, title}: MarkdownImageProps) {
  return (
    <Link href={src} title={title ?? undefined} data-reveal="whole" {...newTab}>
      {alt === '' ? src : alt}
    </Link>
  );
}

/** A run of links in the line, as the text has them. */
function ImageLinkRun({children}: MarkdownContentProps) {
  return children;
}

/**
 * Pictures as links to them, each named by its description, or by its address without one: for a
 * text whose pictures you don't load, such as those from other sites. Spread it into your
 * `components`, such as `{...imageLinks, heading: ChatHeading}`.
 */
export const imageLinks: Pick<MarkdownComponents, 'image' | 'images'> = {
  image: ImageLink,
  images: ImageLinkRun,
};

const pictureStates = {
  loading: 'loading',
  loaded: 'drawn',
  error: 'source',
} as const satisfies Record<ImageGridStatus, string>;

/** The picture's button, with `data-state`: `loading` (also on the server), `drawn` or `source`. */
function renderPictureItem(props: ComponentPropsWithRef<'button'>, state: ImageGridItemState) {
  return <button {...props} type="button" data-state={pictureStates[state.status ?? 'loading']} />;
}

/** A picture: a press opens it in the viewer, with the text's other pictures. */
function MarkdownPicture({src, alt, title}: MarkdownImageProps) {
  const {register, open} = useMarkdownPictures('The image component');
  return (
    <ImageGrid.Item
      render={renderPictureItem}
      className={styles.picture}
      title={title ?? undefined}
      aria-haspopup="dialog"
      data-reveal="whole"
      onClick={(event) => open(event.currentTarget)}
    >
      <ImageGrid.Image ref={register} src={src} alt={alt} loading="lazy" />
    </ImageGrid.Item>
  );
}

function MarkdownImages({children}: MarkdownContentProps) {
  return (
    <ImageGrid.Root render={<span />} className={styles.pictures}>
      {children}
    </ImageGrid.Root>
  );
}

interface TaskCheckboxProps {
  readonly task: ListItemTask;
  /** The item's `id`, which names the checkbox by its text. */
  readonly item: string;
}

function TaskCheckbox({task, item}: TaskCheckboxProps) {
  const {ticked, onChange} = useMarkdownTasks('A task item');
  return (
    <Checkbox.Root
      className={styles.checkbox}
      checked={ticked.get(task.index) ?? task.checked}
      onCheckedChange={(checked) => onChange(task.index, checked)}
      aria-labelledby={item}
      data-reveal="with-next"
    >
      <Checkbox.Indicator />
    </Checkbox.Root>
  );
}

/**
 * A list item, its marker coming with its text (`data-reveal="with-next"`). A task item's checkbox
 * takes the marker's place: after the content, so the space between blocks doesn't open above
 * the first, and named by the item's text.
 */
function MarkdownListItem({task, children}: MarkdownListItemProps) {
  const id = useId();
  if (task === null) {
    return (
      <List.Item dir="auto" data-reveal="with-next">
        {children}
      </List.Item>
    );
  }
  return (
    <List.Item id={id} dir="auto" className={styles.task}>
      {children}
      <TaskCheckbox task={task} item={id} />
    </List.Item>
  );
}

/** `data-digits`: a numbered list's last number's digits, from three on, which widen its gutter. */
function MarkdownList(props: MarkdownListProps) {
  if (!props.ordered) return <List.Root>{props.children}</List.Root>;
  const digits = String(props.start + Children.count(props.children) - 1).length;
  return (
    <List.Root
      render={<ol start={props.start === 1 ? undefined : props.start} />}
      data-digits={digits > 2 ? digits : undefined}
    >
      {props.children}
    </List.Root>
  );
}

/** Sideways scrolling in Table's container when it's wider than the text, fading at an edge with more. */
function MarkdownTable({head, body}: MarkdownTableProps) {
  return (
    <Table.Container fade>
      <Table.Root data-reveal="with-next">
        <Table.Head>{head}</Table.Head>
        <Table.Body>{body}</Table.Body>
      </Table.Root>
    </Table.Container>
  );
}

function MarkdownTableRow({children}: MarkdownTableRowProps) {
  return <Table.Row data-reveal="whole">{children}</Table.Row>;
}

/** How many characters of text the first column, which names the rows, fits on one line. */
const firstColumnLine = 24;
/** How many characters of text each other column fits on one line. */
const otherColumnLine = 16;

/** A column wider than its line wraps, at least that wide: the CSS reads it. */
const lineStyle = (line: number): CSSProperties & {'--markdown-column-line': number} => ({
  '--markdown-column-line': line,
});

/** `data-fit`: `line` for a column that stays on one line, `wrap` for one that wraps. */
function MarkdownTableCell({head, align, column, columnWidth, children}: MarkdownTableCellProps) {
  const line = column === 0 ? firstColumnLine : otherColumnLine;
  const fits = columnWidth <= line;
  const cell = {
    align: align ?? 'start',
    className: styles.cell,
    'data-fit': fits ? 'line' : 'wrap',
    style: fits ? undefined : lineStyle(line),
    children,
  } as const;
  return head ? <Table.HeaderCell scope="col" {...cell} /> : <Table.Cell {...cell} />;
}

/**
 * Markdown's constructs as Elanor's components, inside `Prose`: `Markdown`'s defaults. Wrap one to
 * change it, such as `heading`, whose level and size are its depth, as in a document.
 */
export const markdownComponents: MarkdownComponents = {
  root: ({children, onCopy}: MarkdownRootComponentProps) => (
    <Prose className={styles.root} onCopy={onCopy}>
      {children}
    </Prose>
  ),
  paragraph: ({children}) => <Text dir="auto">{children}</Text>,
  heading: ({depth, children}: MarkdownHeadingProps) => (
    <Heading level={depth} size={depth} dir="auto">
      {children}
    </Heading>
  ),
  thematicBreak: () => <Separator data-reveal="with-next" />,
  blockquote: ({children}) => <Blockquote data-reveal="with-next">{children}</Blockquote>,
  list: MarkdownList,
  listItem: MarkdownListItem,
  table: MarkdownTable,
  tableRow: MarkdownTableRow,
  tableCell: MarkdownTableCell,
  codeBlock: CodeBlock,
  math: Formula,
  diagram: Diagram,
  break: () => <br />,
  strong: ({children}) => <Strong>{children}</Strong>,
  emphasis: ({children}) => <Emphasis>{children}</Emphasis>,
  strikethrough: ({children}) => <del data-reveal="with-next">{children}</del>,
  inlineCode: ({code}: MarkdownInlineCodeProps) => (
    <InlineCode data-reveal="with-next">{code}</InlineCode>
  ),
  link: MarkdownLink,
  image: MarkdownPicture,
  images: MarkdownImages,
  keyboard: ({children}) => <KeyboardKey data-reveal="whole">{children}</KeyboardKey>,
  subscript: ({children}) => <sub>{children}</sub>,
  superscript: ({children}) => <sup>{children}</sup>,
  underline: ({children}) => <u data-reveal="with-next">{children}</u>,
  highlight: ({children}) => <mark data-reveal="with-next">{children}</mark>,
  small: ({children}) => <small>{children}</small>,
  mention: ({name}: MarkdownMentionProps) => `@${name}`,
  fileReference: ({place, path}: MarkdownFileReferenceProps) => `@${place}:${path}`,
};
