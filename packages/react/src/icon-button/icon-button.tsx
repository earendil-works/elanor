import {Button as BaseButton} from '@base-ui/react/button';
import {mergeProps} from '@base-ui/react/merge-props';

import {mergeClassName} from '../utils/class-names.ts';
import {useTouchPress} from '../utils/use-touch-press.ts';

import styles from './icon-button.module.css';

export type IconButtonDensity = 'compact' | 'default';
export type IconButtonHierarchy = 'tertiary' | 'primary' | 'secondary';
export type IconButtonSemantic = 'neutral' | 'information' | 'negative' | 'positive';

export interface IconButtonProps extends BaseButton.Props {
  /** `compact`, the default, fits the fill to the icon; `default` is the medium size, as tall as a default Button. */
  readonly density?: IconButtonDensity;
  /** Visual emphasis. Use one `primary` button per view. */
  readonly hierarchy?: IconButtonHierarchy;
  /**
   * The hue of the icon and the fill. `neutral`, the default, is the interface's own.
   * Use `information` with `hierarchy="tertiary"` to emphasize an action without a solid fill.
   * Use `negative` for destructive actions and `positive` for confirming ones.
   */
  readonly semantic?: IconButtonSemantic;
}

/**
 * A button that shows only an icon. Needs an `aria-label`. Renders `data-density`,
 * `data-hierarchy`, `data-semantic`, `data-touch-press` while a finger is on it, and `data-icon-button`, through
 * which containers style it.
 */
export function IconButton({
  ref,
  density = 'compact',
  hierarchy = 'tertiary',
  semantic = 'neutral',
  disabled = false,
  type = 'button',
  className,
  ...props
}: IconButtonProps) {
  // `::before`: in compact density the fill is smaller than the button.
  const touchPress = useTouchPress({fill: '::before'});
  return (
    <BaseButton
      {...mergeProps<typeof BaseButton>({onPointerDown: touchPress.onPointerDown}, props)}
      ref={ref}
      type={type}
      disabled={disabled}
      data-icon-button=""
      data-density={density}
      data-hierarchy={hierarchy}
      data-semantic={semantic}
      data-touch-press={touchPress.touchPressed ? '' : undefined}
      className={mergeClassName<BaseButton.State>(styles.root, className)}
    />
  );
}
