import type {HTMLAttributes, ReactNode, Ref} from 'react';

import {classes} from '../utils/class-names.ts';

import scroll from '../utils/native-scroll.module.css';
import styles from './code-snippet.module.css';

export type CodeSnippetVariant = 'block' | 'line';

export interface CodeSnippetProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
  /** The code, rendered inside `<pre><code>`. */
  readonly children?: ReactNode;
  /** Controls such as `CopyButton`. With a header, they stay visible opposite the language name. */
  readonly actions?: ReactNode;
  /**
   * Display name above the code, such as `TypeScript`. `CodeSnippet` trims whitespace and
   * omits the header if the name is missing or blank.
   */
  readonly languageName?: string | undefined;
  /** Fades the edges where more code is out of view.
   * @default false
   */
  readonly fade?: boolean | undefined;
  /** Use `line` for a single command beside a button.
   * @default 'block'
   */
  readonly variant?: CodeSnippetVariant;
}

/**
 * Long lines scroll left to right. The code is a tab stop, so people can scroll it with the arrow
 * keys. The outer `div` carries `data-code-snippet` for spacing in Prose.
 */
export function CodeSnippet({
  ref,
  children,
  actions,
  languageName,
  fade,
  variant = 'block',
  className,
  ...props
}: CodeSnippetProps) {
  const name = languageName?.trim();
  const actionsSlot = actions ? <span className={styles.actions}>{actions}</span> : null;
  return (
    <div
      {...props}
      ref={ref}
      data-code-snippet=""
      data-variant={variant}
      className={classes(styles.root, className)}
    >
      {name ? (
        <div className={styles.header}>
          <span dir="auto" className={styles.language}>
            {name}
          </span>
          {actionsSlot}
        </div>
      ) : null}
      <div
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- WebKit doesn't focus scrollers, so Tab would skip cut-off code.
        tabIndex={0}
        dir="ltr"
        data-fade={fade ? '' : undefined}
        className={classes(scroll.viewport, styles.scroller)}
      >
        <pre className={styles.content}>
          <code className={styles.code}>{children}</code>
        </pre>
      </div>
      {name ? null : actionsSlot}
    </div>
  );
}
