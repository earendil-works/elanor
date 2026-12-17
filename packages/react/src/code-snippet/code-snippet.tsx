import type {HTMLAttributes, ReactNode, Ref} from 'react';

import {classes} from '../utils/class-names.ts';

import scroll from '../utils/native-scroll.module.css';
import styles from './code-snippet.module.css';

export type CodeSnippetVariant = 'block' | 'line';

export interface CodeSnippetProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
  /** The code, rendered inside `<pre><code>`. */
  readonly children?: ReactNode;
  /** Controls at the end of the snippet, such as a copy button. */
  readonly actions?: ReactNode;
  /**
   * Fades the code out at each side with more of a long line to scroll to, in browsers with
   * scroll-driven animations. Off by default.
   */
  readonly fade?: boolean | undefined;
  /**
   * `line` matches the height of a button for a single command. The default, `block`,
   * accepts any number of lines.
   */
  readonly variant?: CodeSnippetVariant;
}

/**
 * A `div` that holds the code, in `<pre><code>`, and optional actions. Long lines scroll
 * sideways in a `div`, left to right on every page. Renders `data-code-snippet`, through which
 * containers such as Prose space it.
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
  return (
    <div
      {...props}
      ref={ref}
      data-code-snippet=""
      data-variant={variant}
      className={classes(styles.root, className)}
    >
      {/* Code reads left to right, also on a right-to-left page, and so does its scrolling. */}
      <div
        dir="ltr"
        data-fade={fade ? '' : undefined}
        className={classes(scroll.viewport, styles.scroller)}
      >
        <pre className={styles.content}>
          <code className={styles.code}>{children}</code>
        </pre>
      </div>
      {actions ? <span className={styles.actions}>{actions}</span> : null}
    </div>
  );
}
