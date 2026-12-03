import type {AnchorHTMLAttributes, Ref} from 'react';

import {classes} from '../utils/class-names.ts';

import styles from './link.module.css';

export type LinkVariant = 'default' | 'inherit';

export interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly ref?: Ref<HTMLAnchorElement> | undefined;
  /**
   * `inherit` takes the color and type of the text around it, keeps the underline and turns
   * `semantic.color.text.primary` under the pointer. For a link in quieter text, such as metadata or
   * a caption.
   */
  readonly variant?: LinkVariant | undefined;
}

/** Renders `data-variant`. */
export function Link({ref, variant = 'default', className, children, ...props}: LinkProps) {
  return (
    <a {...props} ref={ref} data-variant={variant} className={classes(styles.root, className)}>
      {children}
    </a>
  );
}
