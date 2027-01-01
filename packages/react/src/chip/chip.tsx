import type {ButtonState} from '@base-ui/react/button';
import {mergeProps} from '@base-ui/react/merge-props';
import {Progress as BaseProgress} from '@base-ui/react/progress';
import {useRender} from '@base-ui/react/use-render';
import {ChevronRightIcon} from '@earendil-works/elanor-icons-react/chevron-right';
import {CloseSmallIcon} from '@earendil-works/elanor-icons-react/close-small';
import {use, type ComponentPropsWithRef, type ReactNode} from 'react';

import {IconButton, type IconButtonProps} from '../icon-button/icon-button.tsx';
import {mergeClassName} from '../utils/class-names.ts';
import {ChipHostContext} from './chip-host-context.ts';

import styles from './chip.module.css';

export type ChipVariant = 'outline' | 'soft';
export type ChipDensity = 'compact' | 'default';
export type ChipSemantic = 'neutral' | 'positive' | 'warning' | 'negative';

export interface ChipRootProps extends useRender.ComponentProps<'span'> {
  /**
   * `outline` adds a border. `soft` fills the chip and rounds the ends.
   */
  readonly variant?: ChipVariant | undefined;
  /** Use `default` for lists (24px tall) and `compact` for running text (20px tall). */
  readonly density?: ChipDensity | undefined;
  /** Tints the fill of `soft` or the edge of `outline`; say the state in words too. */
  readonly semantic?: ChipSemantic | undefined;
}

/**
 * A single-line `span` no wider than its container. Use `render` for a list item, a link, or
 * a `button` with `type="button"` and an `onClick` handler. Buttons, links, and `role="button"`
 * show a stronger fill on hover and press. Renders `data-chip`, `data-variant`, `data-density`, and
 * `data-semantic`. Selected chips in a composer also render `data-selected` with the information
 * fill.
 */
export function ChipRoot({
  ref,
  render,
  variant = 'outline',
  density = 'default',
  semantic = 'neutral',
  ...props
}: ChipRootProps) {
  const host = use(ChipHostContext);
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeProps<'span'>({className: styles.root}, props),
      'data-chip': '',
      'data-variant': variant,
      'data-density': density,
      'data-semantic': semantic,
      'data-selected': host?.selected ? '' : undefined,
    },
  });
}

export interface ChipIconProps extends useRender.ComponentProps<'span'> {}

/**
 * A decorative 16px icon before the label. Use `Chip.Separator` between labels. Renders
 * `data-chip-icon`.
 */
export function ChipIcon({ref, render, ...props}: ChipIconProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeProps<'span'>({className: styles.icon, 'aria-hidden': true}, props),
      'data-chip-icon': '',
    },
  });
}

export interface ChipLabelProps extends useRender.ComponentProps<'span'> {}

/**
 * Single-line text. A leading label uses the secondary text color and keeps up to half the
 * chip's width. The last label truncates first. With `render={<q />}`, the ellipsis stays
 * inside the quotation marks. Renders `data-chip-label`.
 */
export function ChipLabel({ref, render, children, ...props}: ChipLabelProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeProps<'span'>(
        {className: styles.label, children: <span className={styles.text}>{children}</span>},
        props,
      ),
      'data-chip-label': '',
    },
  });
}

export interface ChipSeparatorProps extends useRender.ComponentProps<'span'> {
  /** The icon. Defaults to a chevron pointing to the name. */
  readonly children?: ReactNode;
}

/**
 * The arrow between a place's label and the item's name, as in "devbox › build.mjs". Points to
 * the name, mirrored in right-to-left text, and is hidden from assistive technology, which reads
 * the two labels in order. Renders `data-chip-separator`.
 */
export function ChipSeparator({
  ref,
  render,
  children = <ChevronRightIcon />,
  ...props
}: ChipSeparatorProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeProps<'span'>({className: styles.separator, 'aria-hidden': true, children}, props),
      'data-chip-separator': '',
    },
  });
}

export interface ChipProgressProps extends Omit<
  ComponentPropsWithRef<typeof BaseProgress.Root>,
  'children'
> {}

/**
 * A 2px [Base UI Progress](https://base-ui.com/react/components/progress) bar along the bottom
 * of the chip. Renders a `span` with `role="progressbar"`. Give it an `aria-label`. Pass `value`
 * between `min` and `max` (0 and 100 by default), or `null` to pulse the bar. Renders
 * `data-chip-progress`.
 */
export function ChipProgress({ref, render = <span />, className, ...props}: ChipProgressProps) {
  return (
    <BaseProgress.Root
      {...props}
      ref={ref}
      render={render}
      data-chip-progress=""
      className={mergeClassName<BaseProgress.Root.State>(styles.progress, className)}
    >
      <BaseProgress.Track render={<span />} className={styles.track}>
        <BaseProgress.Indicator render={<span />} className={styles.indicator} />
      </BaseProgress.Track>
    </BaseProgress.Root>
  );
}

export interface ChipRemoveProps extends Omit<IconButtonProps, 'density' | 'hierarchy'> {
  /** The icon. Defaults to a cross. */
  readonly children?: ReactNode;
}

/**
 * An [Icon button](/components/icon-button/) that removes the chip. Give it an `aria-label` naming
 * the item, such as "Remove design.pdf", and remove the item in `onClick`. Renders
 * `data-chip-remove`.
 */
export function ChipRemove({
  ref,
  className,
  children = <CloseSmallIcon />,
  ...props
}: ChipRemoveProps) {
  return (
    <IconButton
      {...props}
      ref={ref}
      data-chip-remove=""
      className={mergeClassName<ButtonState>(styles.remove, className)}
    >
      {children}
    </IconButton>
  );
}
