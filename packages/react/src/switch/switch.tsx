import {Switch as BaseSwitch} from '@base-ui/react/switch';
import type {ComponentPropsWithRef} from 'react';

import {mergeClassName} from '../utils/class-names.ts';

import styles from './switch.module.css';

export type {
  SwitchRootState,
  SwitchRootChangeEventReason,
  SwitchRootChangeEventDetails,
  SwitchThumbState,
} from '@base-ui/react/switch';

export type SwitchRootProps = ComponentPropsWithRef<typeof BaseSwitch.Root>;
export type SwitchThumbProps = BaseSwitch.Thumb.Props;

/** Renders `data-switch`. */
export function SwitchRoot({ref, className, ...props}: SwitchRootProps) {
  return (
    <BaseSwitch.Root
      {...props}
      ref={ref}
      data-switch=""
      className={mergeClassName<BaseSwitch.Root.State>(styles.root, className)}
    />
  );
}

/** Renders `data-switch-thumb`. */
export function SwitchThumb({ref, className, ...props}: SwitchThumbProps) {
  return (
    <BaseSwitch.Thumb
      {...props}
      ref={ref}
      data-switch-thumb=""
      className={mergeClassName<BaseSwitch.Thumb.State>(styles.thumb, className)}
    />
  );
}
