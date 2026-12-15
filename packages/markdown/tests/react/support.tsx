import {createElement, type ReactElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

import {
  useMarkdownBlockOpen,
  useMarkdownInLink,
  type MarkdownComponents,
  type MarkdownInlineCodeProps,
  type MarkdownLinkProps,
  type MarkdownMentionProps,
} from '../../src/react/index.ts';

export const html = (element: ReactElement): string =>
  renderToStaticMarkup(element).replaceAll(/ class="[^"]*"/g, '');

function Mention({name}: MarkdownMentionProps) {
  return <span data-mention={name} data-block-open={useMarkdownBlockOpen() || undefined} />;
}

function InlineCode({code}: MarkdownInlineCodeProps) {
  return <code data-in-link={useMarkdownInLink() || undefined}>{code}</code>;
}

function Link({target, title, children}: MarkdownLinkProps) {
  const inLink = useMarkdownInLink() || undefined;
  return target.kind === 'web' ? (
    <a href={target.href} title={title ?? undefined} data-in-link={inLink}>
      {children}
    </a>
  ) : (
    <span data-local={target.raw} data-in-link={inLink}>
      {children}
    </span>
  );
}

/** Each construct as a plain element, its props as attributes. */
export const plainComponents: MarkdownComponents = {
  root: ({children}) => <main>{children}</main>,
  paragraph: ({align, children}) => <p data-align={align}>{children}</p>,
  heading: ({depth, align, children}) =>
    createElement(`h${depth}`, {'data-align': align}, children),
  thematicBreak: () => <hr />,
  blockquote: ({children}) => <blockquote>{children}</blockquote>,
  list: (props) =>
    props.ordered ? (
      <ol start={props.start} data-loose={props.loose}>
        {props.children}
      </ol>
    ) : (
      <ul data-loose={props.loose}>{props.children}</ul>
    ),
  listItem: ({task, children}) => (
    <li data-task={task === null ? undefined : `${task.index} ${task.checked}`}>{children}</li>
  ),
  table: ({head, body, caption}) => (
    <table>
      {caption === undefined ? null : <caption>{caption}</caption>}
      {head === null ? null : <thead>{head}</thead>}
      <tbody>{body}</tbody>
    </table>
  ),
  tableRow: ({head, spannedEdges, children}) => (
    <tr data-head={head} data-spanned-edges={spannedEdges}>
      {children}
    </tr>
  ),
  tableCell: ({head, align, colSpan, rowSpan, children}) =>
    head ? (
      <th data-align={align ?? undefined} colSpan={colSpan} rowSpan={rowSpan}>
        {children}
      </th>
    ) : (
      <td data-align={align ?? undefined} colSpan={colSpan} rowSpan={rowSpan}>
        {children}
      </td>
    ),
  codeBlock: ({code, language, open}) => (
    <pre data-language={language ?? undefined} data-open={open}>
      {code}
    </pre>
  ),
  math: ({tex, layout}) => <span data-math={layout}>{tex}</span>,
  diagram: ({source}) => <div data-diagram="">{source}</div>,
  break: () => <br />,
  strong: ({children}) => <strong>{children}</strong>,
  emphasis: ({children}) => <em>{children}</em>,
  strikethrough: ({children}) => <del>{children}</del>,
  inlineCode: InlineCode,
  link: Link,
  image: ({src, alt, title, inLink}) => (
    <img
      src={src}
      alt={alt}
      title={title ?? undefined}
      loading="lazy"
      data-in-link={inLink || undefined}
    />
  ),
  images: ({children}) => <span data-images="">{children}</span>,
  keyboard: ({children}) => <kbd>{children}</kbd>,
  subscript: ({children}) => <sub>{children}</sub>,
  superscript: ({children}) => <sup>{children}</sup>,
  underline: ({children}) => <u>{children}</u>,
  highlight: ({children}) => <mark>{children}</mark>,
  small: ({children}) => <small>{children}</small>,
  mention: Mention,
  fileReference: ({place, path}) => <span data-place={place} data-path={path} />,
  details: ({open, summary, children}) => (
    <details open={open}>
      <summary>{summary}</summary>
      {children}
    </details>
  ),
  elements: {},
};
