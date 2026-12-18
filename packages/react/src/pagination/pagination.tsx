import type {AnchorHTMLAttributes, HTMLAttributes, Ref} from 'react';

import {classes} from '../utils/class-names.ts';

import styles from './pagination.module.css';

export interface PaginationRootProps extends HTMLAttributes<HTMLElement> {
  readonly ref?: Ref<HTMLElement> | undefined;
  /** Position text before the links, such as "Page 2 of 5". */
  readonly summary?: string;
}

/** Navigation landmark named "Pagination" by default. Set `aria-label` to identify the list. */
export function Pagination({ref, summary, children, className, ...props}: PaginationRootProps) {
  return (
    <nav
      {...props}
      ref={ref}
      aria-label={props['aria-label'] ?? 'Pagination'}
      className={classes(styles.root, className)}
    >
      {summary ? <span className={styles.summary}>{summary}</span> : null}
      <span className={styles.actions}>{children}</span>
    </nav>
  );
}

export interface PaginationLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly ref?: Ref<HTMLAnchorElement> | undefined;
  /** Removes `href` and the tab stop, such as for Previous on the first page. */
  readonly disabled?: boolean;
}

export function PaginationLink({
  ref,
  disabled = false,
  className,
  children,
  tabIndex,
  href,
  onClick,
  onAuxClick,
  ...props
}: PaginationLinkProps) {
  return (
    <a
      {...props}
      ref={ref}
      href={disabled ? undefined : href}
      role={disabled ? 'link' : props.role}
      aria-disabled={disabled || undefined}
      // Without `href`, the link has no default action and no tab stop.
      tabIndex={disabled ? undefined : tabIndex}
      onClick={disabled ? undefined : onClick}
      onAuxClick={disabled ? undefined : onAuxClick}
      className={classes(styles.link, className)}
    >
      {children}
    </a>
  );
}

export interface PaginationSeparatorProps extends HTMLAttributes<HTMLSpanElement> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
}

/** Decorative separator between links. Defaults to `|`. Screen readers skip it. */
export function PaginationSeparator({
  ref,
  className,
  children = '|',
  ...props
}: PaginationSeparatorProps) {
  return (
    <span {...props} ref={ref} aria-hidden="true" className={classes(styles.separator, className)}>
      {children}
    </span>
  );
}
