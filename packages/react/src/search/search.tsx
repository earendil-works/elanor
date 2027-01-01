import {Input as BaseInput} from '@base-ui/react/input';
import {SearchIcon} from '@earendil-works/elanor-icons-react/search';
import type {ReactNode} from 'react';

import {classes, mergeClassName} from '../utils/class-names.ts';

import styles from './search.module.css';

const inputTypes = ['text', 'search'] as const;

export type SearchDensity = 'compact' | 'default';

export interface SearchProps extends Omit<BaseInput.Props, 'type'> {
  /** Native input type. Defaults to `search`. */
  readonly type?: (typeof inputTypes)[number];
  /** Decorative icon before the input. Defaults to a search icon. */
  readonly icon?: ReactNode;
  /** Content after the input, such as a clear button. */
  readonly endAdornment?: ReactNode;
  /** Styles the wrapper. `className` styles the input. */
  readonly rootClassName?: string;
  /** `compact` removes block padding but keeps the default target height. */
  readonly density?: SearchDensity;
}

/** Renders `data-search` on the element around the input and its icon. */
export function Search({
  ref,
  icon,
  endAdornment,
  rootClassName,
  density = 'default',
  className,
  type = 'search',
  ...props
}: SearchProps) {
  if (!inputTypes.includes(type)) {
    throw new TypeError(
      `Search does not support type="${type}". Use one of: ${inputTypes.join(', ')}.`,
    );
  }

  return (
    <span data-search="" data-density={density} className={classes(styles.root, rootClassName)}>
      <span className={styles.icon} aria-hidden="true">
        {icon ?? <SearchIcon />}
      </span>
      <BaseInput
        {...props}
        ref={ref}
        type={type}
        className={mergeClassName<BaseInput.State>(styles.input, className)}
      />
      {endAdornment ? <span className={styles.adornment}>{endAdornment}</span> : null}
    </span>
  );
}
