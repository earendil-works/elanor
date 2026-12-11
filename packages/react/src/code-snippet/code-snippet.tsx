import {DirectionProvider} from '@base-ui/react/direction-provider';
import type {HTMLAttributes, ReactNode, Ref} from 'react';

import {useScrollAreaParts} from '../scroll-area/scroll-area-parts.ts';
import {classes} from '../utils/class-names.ts';

import styles from './code-snippet.module.css';

export type CodeSnippetVariant = 'block' | 'line';

export interface CodeSnippetProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
  /** The code, rendered inside `<pre><code>`. */
  readonly children?: ReactNode;
  /** Controls at the end of the snippet, such as a copy button. */
  readonly actions?: ReactNode;
  /**
   * Fades the code out at each side with more of a long line to scroll to, as `ScrollArea.Viewport`'s
   * `fade` does. Off by default.
   */
  readonly fade?: boolean | undefined;
  /**
   * `line` holds one line, such as a command, with a control's paddings, so it is as high as a
   * button beside it. `block` takes any number of lines.
   */
  readonly variant?: CodeSnippetVariant;
}

/**
 * A `div` that holds the code, in `<pre><code>`, and the actions beside it. Long lines scroll
 * sideways in a [ScrollArea](/components/scroll-area/), left to right on every page. Renders
 * `data-code-snippet`, through which containers such as Prose space it.
 */
export function CodeSnippet({
  ref,
  children,
  actions,
  fade,
  variant = 'block',
  className,
  ...props
}: CodeSnippetProps) {
  const ScrollArea = useScrollAreaParts();
  return (
    <div
      {...props}
      ref={ref}
      data-code-snippet=""
      data-variant={variant}
      className={classes(styles.root, className)}
    >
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
      {actions ? <span className={styles.actions}>{actions}</span> : null}
    </div>
  );
}
