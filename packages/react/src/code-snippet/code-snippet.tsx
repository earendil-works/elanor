import type {HTMLAttributes, ReactNode, Ref} from 'react';

import {classes} from '../utils/class-names.ts';

import scroll from '../utils/native-scroll.module.css';
import styles from './code-snippet.module.css';

export type CodeSnippetVariant = 'block' | 'line';

export interface CodeSnippetProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
  /** The code, rendered inside `<pre><code>`. */
  readonly children?: ReactNode;
  /** Controls such as `CopyButton`. They stay in place as the code scrolls. */
  readonly actions?: ReactNode;
  /** Fades the edges where more code is out of view. Off by default. */
  readonly fade?: boolean | undefined;
  /** Use `line` for a single command beside a button. Defaults to `block`. */
  readonly variant?: CodeSnippetVariant;
}

/**
 * Long lines scroll left to right. The outer `div` carries `data-code-snippet` for spacing in Prose.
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
