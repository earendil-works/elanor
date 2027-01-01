import {Checkbox as BaseCheckbox} from '@base-ui/react/checkbox';
import {CheckIcon} from '@earendil-works/elanor-icons-react/check';
import type {ComponentPropsWithRef} from 'react';

import {mergeClassName} from '../utils/class-names.ts';

import styles from './checkbox.module.css';

export type {
  CheckboxRootState,
  CheckboxRootChangeEventReason,
  CheckboxRootChangeEventDetails,
  CheckboxIndicatorState,
} from '@base-ui/react/checkbox';

export type {
  CheckboxGroupState,
  CheckboxGroupProps,
  CheckboxGroupChangeEventReason,
  CheckboxGroupChangeEventDetails,
} from '@base-ui/react/checkbox-group';

export type CheckboxRootProps = ComponentPropsWithRef<typeof BaseCheckbox.Root>;
export type CheckboxIndicatorProps = BaseCheckbox.Indicator.Props;

/** Renders `data-checkbox`. */
export function CheckboxRoot({ref, className, ...props}: CheckboxRootProps) {
  return (
    <BaseCheckbox.Root
      {...props}
      ref={ref}
      data-checkbox=""
      className={mergeClassName<BaseCheckbox.Root.State>(styles.root, className)}
    />
  );
}

/** Renders `data-checkbox-indicator`. */
export function CheckboxIndicator({
  ref,
  className,
  children,
  keepMounted = true,
  ...props
}: CheckboxIndicatorProps) {
  return (
    <BaseCheckbox.Indicator
      {...props}
      keepMounted={keepMounted}
      ref={ref}
      data-checkbox-indicator=""
      className={mergeClassName<BaseCheckbox.Indicator.State>(styles.indicator, className)}
    >
      {children ?? <CheckIcon className={styles.check} aria-hidden="true" />}
    </BaseCheckbox.Indicator>
  );
}
