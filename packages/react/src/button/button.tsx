import {Button as BaseButton} from '@base-ui/react/button';
import {mergeProps} from '@base-ui/react/merge-props';
import type {ReactNode} from 'react';

import {mergeClassName} from '../utils/class-names.ts';
import {useTouchPress} from '../utils/use-touch-press.ts';
import {ButtonContent} from './button-content.tsx';

import styles from './button.module.css';

export type {ButtonState} from '@base-ui/react/button';

export type ButtonHierarchy = 'primary' | 'secondary' | 'tertiary';
export type ButtonSemantic = 'neutral' | 'negative' | 'positive';
export type ButtonDensity = 'compact' | 'default';

export interface ButtonProps extends BaseButton.Props {
  /** Visual emphasis. Use one `primary` button per view. */
  readonly hierarchy?: ButtonHierarchy;
  /** `negative` for destructive actions, `positive` for confirming ones. */
  readonly semantic?: ButtonSemantic;
  /** `compact` removes block padding but keeps the default target height. */
  readonly density?: ButtonDensity;
  /** Decorative icon before the label. */
  readonly iconStart?: ReactNode;
  /** Decorative icon after the label. */
  readonly iconEnd?: ReactNode;
  /** Disables the button while an action runs, keeps it focusable, and sets `aria-busy`. */
  readonly pending?: boolean;
}

/**
 * Triggers an action, such as saving a form or opening a dialog. Renders `data-button`, and
 * `data-touch-press` while a finger is on it.
 */
export function Button({
  ref,
  hierarchy = 'primary',
  semantic = 'neutral',
  density = 'default',
  iconStart,
  iconEnd,
  pending = false,
  disabled = false,
  focusableWhenDisabled = false,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  const touchPress = useTouchPress({fill: 'root'});
  return (
    <BaseButton
      {...mergeProps<typeof BaseButton>({onPointerDown: touchPress.onPointerDown}, props)}
      ref={ref}
      type={type}
      disabled={disabled || pending}
      focusableWhenDisabled={focusableWhenDisabled || pending}
      aria-busy={pending || props['aria-busy']}
      data-button=""
      data-density={density}
      data-icon-start={iconStart ? '' : undefined}
      data-icon-end={iconEnd ? '' : undefined}
      data-hierarchy={hierarchy}
      data-semantic={semantic}
      data-touch-press={touchPress.touchPressed ? '' : undefined}
      className={mergeClassName<BaseButton.State>(styles.root, className)}
    >
      <ButtonContent iconStart={iconStart} iconEnd={iconEnd}>
        {children}
      </ButtonContent>
    </BaseButton>
  );
}
