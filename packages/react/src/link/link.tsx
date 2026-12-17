import type {AnchorHTMLAttributes, Ref} from 'react';

import {classes} from '../utils/class-names.ts';

import styles from './link.module.css';

export type LinkVariant = 'default' | 'inherit';

export interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly ref?: Ref<HTMLAnchorElement> | undefined;
  /**
   * Defaults to `default`. Use `inherit` for captions or metadata. It inherits the surrounding
   * color and typography, keeps the underline, and uses `semantic.color.text.primary` on hover.
   */
  readonly variant?: LinkVariant | undefined;
}

/** Renders an `a` with `data-variant`. Pass `href` for navigation. */
export function Link({ref, variant = 'default', className, children, ...props}: LinkProps) {
  return (
    <a {...props} ref={ref} data-variant={variant} className={classes(styles.root, className)}>
      {children}
    </a>
  );
}
