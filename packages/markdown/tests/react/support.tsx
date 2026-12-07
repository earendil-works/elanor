// Rendering for the react subpath's tests: React's HTML without class names, which the build hashes,
// and a component map of plain elements that writes out every prop it gets.
import {createElement, type ReactElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

import type {MarkdownComponents} from '../../src/react/index.ts';

export const html = (element: ReactElement): string =>
  renderToStaticMarkup(element).replaceAll(/ class="[^"]*"/g, '');

/** Each construct as a plain element, its props as attributes. */
export const plainComponents: MarkdownComponents = {
  root: ({children}) => <main>{children}</main>,
  paragraph: ({children}) => <p>{children}</p>,
  heading: ({depth, children}) => createElement(`h${depth}`, null, children),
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
  table: ({head, body}) => (
    <table>
      <thead>{head}</thead>
      <tbody>{body}</tbody>
    </table>
  ),
  tableRow: ({head, children}) => <tr data-head={head}>{children}</tr>,
  tableCell: ({head, align, children}) =>
    head ? (
      <th data-align={align ?? undefined}>{children}</th>
    ) : (
      <td data-align={align ?? undefined}>{children}</td>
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
  inlineCode: ({code}) => <code>{code}</code>,
  link: ({target, title, children}) =>
    target.kind === 'web' ? (
      <a href={target.href} title={title ?? undefined}>
        {children}
      </a>
    ) : (
      <span data-local={target.raw}>{children}</span>
    ),
  image: ({src, alt, title}) => (
    <img src={src} alt={alt} title={title ?? undefined} loading="lazy" />
  ),
  images: ({children}) => <span data-images="">{children}</span>,
  keyboard: ({children}) => <kbd>{children}</kbd>,
  subscript: ({children}) => <sub>{children}</sub>,
  superscript: ({children}) => <sup>{children}</sup>,
  underline: ({children}) => <u>{children}</u>,
  highlight: ({children}) => <mark>{children}</mark>,
  small: ({children}) => <small>{children}</small>,
  mention: ({name}) => <span data-mention={name} />,
  fileReference: ({place, path}) => <span data-place={place} data-path={path} />,
};
