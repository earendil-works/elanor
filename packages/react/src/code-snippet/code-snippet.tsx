import {DirectionProvider} from '@base-ui/react/direction-provider';
import type {HTMLAttributes, ReactNode, Ref} from 'react';

import {useScrollAreaParts} from '../scroll-area/scroll-area-parts.ts';
import {classes} from '../utils/class-names.ts';

import styles from './code-snippet.module.css';

export interface CodeSnippetProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
  /** The code, rendered inside `<pre><code>`. */
  readonly children?: ReactNode;
  /**
   * Controls at the end of the snippet, such as a copy button. With a `languageName`, they sit at
   * the end of its header.
   */
  readonly actions?: ReactNode;
  /**
   * The name of the code's language, such as `TypeScript`, at the start of a header above the
   * code. Elanor doesn't name languages: pass the name people read, not the ID or alias a
   * highlighter takes, such as `ts`, and `Unknown` for a language you can't name. Without it, the
   * snippet has no header.
   */
  readonly languageName?: string | undefined;
  /**
   * Fades the code out at each side with more of a long line to scroll to, as `ScrollArea.Viewport`'s
   * `fade` does. Off by default.
   */
  readonly fade?: boolean | undefined;
}

/**
 * A `div` that holds the code, in `<pre><code>`, and the actions beside it. With a `languageName`,
 * a header above the code holds the name and the actions. Long lines scroll sideways in a
 * [ScrollArea](/components/scroll-area/), left to right on every page. Renders
 * `data-code-snippet`, through which containers such as Prose space it.
 */
export function CodeSnippet({
  ref,
  children,
  actions,
  languageName,
  fade,
  className,
  ...props
}: CodeSnippetProps) {
  const ScrollArea = useScrollAreaParts();
  const actionsSlot = actions ? <span className={styles.actions}>{actions}</span> : null;
  return (
    <div {...props} ref={ref} data-code-snippet="" className={classes(styles.root, className)}>
      {languageName ? (
        <div className={styles.header}>
          <span className={styles.language}>{languageName}</span>
          {actionsSlot}
        </div>
      ) : null}
      {/* Code reads left to right, also on a right-to-left page, and so does its scrolling. */}
      <DirectionProvider direction="ltr">
        <ScrollArea.Root dir="ltr" className={styles.scrollArea}>
          <ScrollArea.Viewport fade={fade}>
            <ScrollArea.Content className={styles.content}>
              <pre className={styles.pre}>
                <code className={styles.code}>{children}</code>
              </pre>
            </ScrollArea.Content>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar orientation="horizontal">
            <ScrollArea.Thumb />
          </ScrollArea.Scrollbar>
          {/* For a capped height, such as `max-block-size`. */}
          <ScrollArea.Scrollbar orientation="vertical">
            <ScrollArea.Thumb />
          </ScrollArea.Scrollbar>
          <ScrollArea.Corner />
        </ScrollArea.Root>
      </DirectionProvider>
      {languageName ? null : actionsSlot}
    </div>
  );
}
