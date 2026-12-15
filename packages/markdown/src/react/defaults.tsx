import {
  Blockquote,
  Checkbox,
  Emphasis,
  Heading,
  Image,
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
import {Children, createElement, useId, type ComponentPropsWithRef, type ReactElement} from 'react';

import type {ImageSource, ListItemTask} from '../core/index.ts';
import {CodeBlock} from './code-block.tsx';
import type {
  MarkdownComponents,
  MarkdownContentProps,
  MarkdownDetailsProps,
  MarkdownElementProps,
  MarkdownFileReferenceProps,
  MarkdownHeadingProps,
  MarkdownImageProps,
  MarkdownInlineCodeProps,
  MarkdownLinkProps,
  MarkdownListItemProps,
  MarkdownListProps,
  MarkdownMentionProps,
  MarkdownParagraphProps,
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

// An address checked by ./core starts with its scheme, or with `/` for a path on this site.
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

/** A link to the picture, named by its description; inside a link, its description alone. */
function ImageLink({src, alt, title, inLink}: MarkdownImageProps) {
  const name = alt === '' ? src : alt;
  if (inLink) return name;
  return (
    <Link href={src} title={title ?? undefined} data-reveal="whole" {...newTab}>
      {name}
    </Link>
  );
}

/** A run of links in the line, as the text has them. */
function ImageLinkRun({children}: MarkdownContentProps) {
  return children;
}

/**
 * Pictures as links to them, each named by its description, or by its address without one, and
 * inside a link its description alone: for a text whose pictures you don't load, such as those
 * from other sites. Spread it into your `components`, such as `{...imageLinks, heading: ChatHeading}`.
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

function withSources(image: ReactElement, sources: readonly ImageSource[]): ReactElement {
  if (sources.length === 0) return image;
  return (
    <picture>
      {sources.map(({srcset, media, type}, index) => (
        <source key={index} srcSet={srcset} media={media ?? undefined} type={type ?? undefined} />
      ))}
      {image}
    </picture>
  );
}

/**
 * A picture: a press opens it in the viewer, with the text's other pictures. Inside a link, such as
 * a badge, Image in the line, which the link makes pressable.
 */
function MarkdownPicture(props: MarkdownImageProps) {
  return props.inLink ? <LinkedPicture {...props} /> : <PressablePicture {...props} />;
}

function PressablePicture({src, alt, title, width, height, sources = []}: MarkdownImageProps) {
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
      {withSources(
        <ImageGrid.Image
          ref={register}
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
        />,
        sources,
      )}
    </ImageGrid.Item>
  );
}

function LinkedPicture({src, alt, title, width, height, sources = []}: MarkdownImageProps) {
  return withSources(
    <Image
      className={styles.linkedPicture}
      src={src}
      alt={alt}
      title={title ?? undefined}
      width={width}
      height={height}
      loading="lazy"
    />,
    sources,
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
function MarkdownTable({head, body, caption}: MarkdownTableProps) {
  return (
    <Table.Container fade>
      <Table.Root data-reveal="with-next">
        {caption == null ? null : <caption>{caption}</caption>}
        {head === null ? null : <Table.Head>{head}</Table.Head>}
        <Table.Body>{body}</Table.Body>
      </Table.Root>
    </Table.Container>
  );
}

function MarkdownTableRow({spannedEdges, children}: MarkdownTableRowProps) {
  return (
    <Table.Row spannedEdges={spannedEdges} data-reveal="whole">
      {children}
    </Table.Row>
  );
}

/** How many characters of text the first column, which names the rows, fits on one line. */
const firstColumnLine = 24;
/** How many characters of text each other column fits on one line. */
const otherColumnLine = 16;

/** A column that fits its line stays on one; a wider one wraps, its lines no shorter than that. */
function MarkdownTableCell({
  head,
  align,
  column,
  columnWidth,
  colSpan,
  rowSpan,
  children,
}: MarkdownTableCellProps) {
  const line = column === 0 ? firstColumnLine : otherColumnLine;
  const cell = {
    align: align ?? 'start',
    measure: columnWidth <= line ? 'nowrap' : line,
    colSpan,
    rowSpan,
    children,
  } as const;
  return head ? <Table.HeaderCell scope="col" {...cell} /> : <Table.Cell {...cell} />;
}

/** HTML's attributes that React spells its own way: it warns at HTML's spelling. */
const reactNames: ReadonlyMap<string, string> = new Map([
  ['accept-charset', 'acceptCharset'],
  ['accesskey', 'accessKey'],
  ['allowfullscreen', 'allowFullScreen'],
  ['autofocus', 'autoFocus'],
  ['cellpadding', 'cellPadding'],
  ['cellspacing', 'cellSpacing'],
  ['charset', 'charSet'],
  ['class', 'className'],
  ['colspan', 'colSpan'],
  ['contenteditable', 'contentEditable'],
  ['crossorigin', 'crossOrigin'],
  ['datetime', 'dateTime'],
  ['enctype', 'encType'],
  ['enterkeyhint', 'enterKeyHint'],
  ['fetchpriority', 'fetchPriority'],
  ['for', 'htmlFor'],
  ['formnovalidate', 'formNoValidate'],
  ['hreflang', 'hrefLang'],
  ['inputmode', 'inputMode'],
  ['itemid', 'itemID'],
  ['itemprop', 'itemProp'],
  ['itemref', 'itemRef'],
  ['itemscope', 'itemScope'],
  ['itemtype', 'itemType'],
  ['maxlength', 'maxLength'],
  ['minlength', 'minLength'],
  ['nomodule', 'noModule'],
  ['playsinline', 'playsInline'],
  ['readonly', 'readOnly'],
  ['referrerpolicy', 'referrerPolicy'],
  ['rowspan', 'rowSpan'],
  ['spellcheck', 'spellCheck'],
  ['srclang', 'srcLang'],
  ['srcset', 'srcSet'],
  ['tabindex', 'tabIndex'],
  ['usemap', 'useMap'],
]);

/**
 * The attributes of the elements Elanor draws that React takes as on or off: written, with any
 * value, they're on, as in HTML. React reads an empty value as off.
 */
const onOff: ReadonlySet<string> = new Set(['autofocus', 'hidden', 'inert', 'itemscope']);

const reactsOwn: ReadonlySet<string> = new Set(['key', 'ref', 'children']);

/** A raw HTML tag as itself, with the attributes the allowlist keeps, as React spells them. */
export function MarkdownElement({name, attributes, children}: MarkdownElementProps) {
  const props = Object.fromEntries(
    Object.entries(attributes)
      .filter(([attribute]) => !reactsOwn.has(attribute))
      .map(([attribute, value]) => [
        reactNames.get(attribute) ?? attribute,
        onOff.has(attribute) || value,
      ]),
  );
  return createElement(name, props, children);
}

/**
 * A raw `<details>` as the browser's, as on GitHub: open as written, then as the reader toggles it,
 * which React leaves alone, as it never sets `open` to false. Its blocks are spaced as Prose spaces
 * blocks. Without a summary, the browser shows its own label, in the reader's language.
 */
function MarkdownDetails({open, summary, children}: MarkdownDetailsProps) {
  return (
    <details open={open || undefined}>
      {summary === null ? null : <summary>{summary}</summary>}
      <Prose className={styles.detailsContent}>{children}</Prose>
    </details>
  );
}

/** A raw `<p align>`'s or heading's alignment, as the attribute a browser honours. */
const aligned = (align: MarkdownParagraphProps['align']) => (align === undefined ? {} : {align});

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
  paragraph: ({align, children}: MarkdownParagraphProps) => (
    <Text dir="auto" {...aligned(align)}>
      {children}
    </Text>
  ),
  heading: ({depth, align, children}: MarkdownHeadingProps) => (
    <Heading level={depth} size={depth} dir="auto" {...aligned(align)}>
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
  details: MarkdownDetails,
  elements: {},
};
