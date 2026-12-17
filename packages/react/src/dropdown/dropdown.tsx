import {Select as BaseSelect} from '@base-ui/react/select';
import {KeyboardArrowDownIcon} from '@earendil-works/elanor-icons-react/keyboard-arrow-down';
import {KeyboardArrowUpIcon} from '@earendil-works/elanor-icons-react/keyboard-arrow-up';
import type {ComponentPropsWithRef, PointerEventHandler, ReactNode, Ref} from 'react';

import {classes, mergeClassName} from '../utils/class-names.ts';
import {useMergedRef} from '../utils/refs.ts';
import {
  ClearContext,
  useClearableValue,
  useClearContext,
  type DropdownRootChangedValue,
  type DropdownClearPressDetails,
} from './dropdown-control.tsx';
import {defaultCheck, listStyles, POPUP_SIDE_OFFSET} from './dropdown-list.tsx';

import triggerStyles from './dropdown-trigger.module.css';
import styles from './dropdown.module.css';

export type {
  SelectRootActions as DropdownRootActions,
  SelectLabelState as DropdownLabelState,
  SelectTriggerState as DropdownTriggerState,
  SelectValueState as DropdownValueState,
  SelectValueProps as DropdownValueProps,
  SelectIconState as DropdownIconState,
  SelectPortalProps as DropdownPortalProps,
  SelectPositionerState as DropdownPositionerState,
  SelectPopupState as DropdownPopupState,
  SelectItemState as DropdownItemState,
  SelectItemIndicatorState as DropdownItemIndicatorState,
  SelectItemTextProps as DropdownItemTextProps,
  SelectSeparatorState as DropdownSeparatorState,
} from '@base-ui/react/select';

const defaultUpArrow = <KeyboardArrowUpIcon />;
const defaultDownArrow = <KeyboardArrowDownIcon />;

export type DropdownRootChangeEventReason = BaseSelect.Root.ChangeEventReason | 'clear-press';
export type DropdownRootChangeEventDetails =
  | BaseSelect.Root.ChangeEventDetails
  | DropdownClearPressDetails;

export interface DropdownRootProps<
  Value,
  Multiple extends boolean | undefined = false,
> extends Omit<BaseSelect.Root.Props<Value, Multiple>, 'onValueChange'> {
  /**
   * Called when the value changes. When Clear clears it, the value is `clearValue` and the
   * reason is `clear-press`.
   */
  readonly onValueChange?:
    | ((
        value: DropdownRootChangedValue<Value, Multiple>,
        eventDetails: DropdownRootChangeEventDetails,
      ) => void)
    | undefined;
  /**
   * The value Clear sets, such as a filter's default. Clear shows while the value differs from
   * it. Compared as Base UI compares items, with `isItemEqualToValue`.
   * @default null, or [] with `multiple`
   */
  readonly clearValue?: DropdownRootChangedValue<Value, Multiple> | undefined;
}
export type DropdownLabelProps = BaseSelect.Label.Props;
export interface DropdownPrefixProps extends Omit<
  BaseSelect.Label.Props,
  'ref' | 'render' | 'onPointerDown'
> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
  /** A plain React handler; it replaces Base UI's label handler. */
  readonly onPointerDown?: PointerEventHandler<HTMLSpanElement> | undefined;
}
export type DropdownTriggerDensity = 'compact' | 'default';
export type DropdownTriggerVariant = 'default' | 'ghost';

export interface DropdownTriggerProps extends BaseSelect.Trigger.Props {
  /** `compact` removes block padding but keeps the default target height. */
  readonly density?: DropdownTriggerDensity;
  /** `ghost` has no fill or border until hovered or open, and fits its content. */
  readonly variant?: DropdownTriggerVariant;
}
export type DropdownIconProps = BaseSelect.Icon.Props;
export type DropdownPositionerProps = BaseSelect.Positioner.Props;
export type DropdownPopupProps = BaseSelect.Popup.Props;
export interface DropdownScrollUpArrowProps extends BaseSelect.ScrollUpArrow.Props {
  /** The chevron by default. */
  readonly children?: ReactNode;
}
export interface DropdownScrollDownArrowProps extends BaseSelect.ScrollDownArrow.Props {
  /** The chevron by default. */
  readonly children?: ReactNode;
}
export type DropdownListProps = BaseSelect.List.Props;
export type DropdownItemProps = ComponentPropsWithRef<typeof BaseSelect.Item>;
export interface DropdownItemIndicatorProps extends BaseSelect.ItemIndicator.Props {
  /** The check by default. `null` renders nothing; the item keeps its room. */
  readonly children?: ReactNode;
}
export type DropdownGroupProps = BaseSelect.Group.Props;
export type DropdownGroupLabelProps = BaseSelect.GroupLabel.Props;
export interface DropdownSeparatorProps extends Omit<BaseSelect.Separator.Props, 'orientation'> {
  /** Only horizontal is supported. */
  readonly orientation?: 'horizontal';
}

export function DropdownRoot<Value, Multiple extends boolean | undefined = false>({
  value: valueProp,
  defaultValue,
  clearValue,
  onValueChange,
  ...props
}: DropdownRootProps<Value, Multiple>): React.JSX.Element {
  const multiple = props.multiple ?? false;
  const {value, changeValue, context} = useClearableValue({
    value: valueProp,
    defaultValue,
    // SAFETY: `multiple` is the runtime value of the `Multiple` type parameter, so the empty
    // value has the shape `onValueChange` expects.
    emptyValue: (multiple ? [] : null) as DropdownRootChangedValue<Value, Multiple>,
    clearValue,
    isItemEqualToValue: props.isItemEqualToValue,
    disabled: Boolean(props.disabled || props.readOnly),
    onValueChange,
  });

  return (
    <ClearContext value={context}>
      <BaseSelect.Root<Value, Multiple> {...props} value={value} onValueChange={changeValue} />
    </ClearContext>
  );
}

export function DropdownLabel({ref, className, ...props}: DropdownLabelProps) {
  return (
    <BaseSelect.Label
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.Label.State>(triggerStyles.label, className)}
    />
  );
}

/** A label inside the trigger, before the value. Use it instead of `Label`. */
export function DropdownPrefix({ref, className, onPointerDown, ...props}: DropdownPrefixProps) {
  return (
    // The trigger is named by `aria-labelledby`, so its content hides the prefix to read as the
    // value alone. The colon is drawn on this wrapper, outside the name.
    <span className={triggerStyles.prefix} aria-hidden="true">
      <BaseSelect.Label
        {...props}
        // Base UI's label cancels `pointerdown`, which stops the trigger from opening.
        // `preventBaseUIHandler()` would skip the trigger's handler too.
        render={(labelProps) => <span {...labelProps} ref={ref} onPointerDown={onPointerDown} />}
        className={className}
      />
    </span>
  );
}

/** The button that opens the list. Renders `data-density` and `data-variant`. */
export function DropdownTrigger({
  ref,
  density = 'default',
  variant = 'default',
  className,
  ...props
}: DropdownTriggerProps) {
  const {triggerRef} = useClearContext('Trigger');
  const mergedRef = useMergedRef(triggerRef, ref);
  return (
    <BaseSelect.Trigger
      {...props}
      ref={mergedRef}
      data-density={density}
      data-variant={variant}
      className={mergeClassName<BaseSelect.Trigger.State>(triggerStyles.trigger, className)}
    />
  );
}

export function DropdownIcon({ref, className, children, ...props}: DropdownIconProps) {
  return (
    <BaseSelect.Icon
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.Icon.State>(triggerStyles.icon, className)}
    >
      {children ?? defaultDownArrow}
    </BaseSelect.Icon>
  );
}

export function DropdownPositioner({
  ref,
  alignItemWithTrigger = false,
  align = 'start',
  sideOffset = POPUP_SIDE_OFFSET,
  ...props
}: DropdownPositionerProps) {
  return (
    <BaseSelect.Positioner
      {...props}
      ref={ref}
      align={align}
      alignItemWithTrigger={alignItemWithTrigger}
      sideOffset={sideOffset}
    />
  );
}

export function DropdownPopup({ref, className, ...props}: DropdownPopupProps) {
  return (
    <BaseSelect.Popup
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.Popup.State>(
        classes(styles.popup, listStyles.capped),
        className,
      )}
    />
  );
}

/** Shows while there's more to scroll up, and scrolls the list up while hovered. Not for touch. */
export function DropdownScrollUpArrow({
  ref,
  className,
  children = defaultUpArrow,
  ...props
}: DropdownScrollUpArrowProps) {
  return (
    <BaseSelect.ScrollUpArrow
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.ScrollUpArrow.State>(styles.scrollArrow, className)}
    >
      {children}
    </BaseSelect.ScrollUpArrow>
  );
}

/** Shows while there's more to scroll down, and scrolls the list down while hovered. Not for touch. */
export function DropdownScrollDownArrow({
  ref,
  className,
  children = defaultDownArrow,
  ...props
}: DropdownScrollDownArrowProps) {
  return (
    <BaseSelect.ScrollDownArrow
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.ScrollDownArrow.State>(styles.scrollArrow, className)}
    >
      {children}
    </BaseSelect.ScrollDownArrow>
  );
}

export function DropdownList({ref, className, ...props}: DropdownListProps) {
  return (
    <BaseSelect.List
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.List.State>(
        classes(listStyles.list, styles.list),
        className,
      )}
    />
  );
}

export function DropdownItem({ref, className, ...props}: DropdownItemProps) {
  return (
    <BaseSelect.Item
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.Item.State>(listStyles.item, className)}
    />
  );
}

/** A check at the end of the selected item. */
export function DropdownItemIndicator({
  ref,
  className,
  children = defaultCheck,
  ...props
}: DropdownItemIndicatorProps) {
  return (
    <span className={listStyles.check}>
      <BaseSelect.ItemIndicator
        {...props}
        ref={ref}
        className={mergeClassName<BaseSelect.ItemIndicator.State>(
          listStyles.itemIndicator,
          className,
        )}
      >
        {children}
      </BaseSelect.ItemIndicator>
    </span>
  );
}

export function DropdownGroup({ref, className, ...props}: DropdownGroupProps) {
  return (
    <BaseSelect.Group
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.Group.State>(listStyles.group, className)}
    />
  );
}

export function DropdownGroupLabel({ref, className, ...props}: DropdownGroupLabelProps) {
  return (
    <BaseSelect.GroupLabel
      {...props}
      ref={ref}
      className={mergeClassName<BaseSelect.GroupLabel.State>(listStyles.groupLabel, className)}
    />
  );
}

export function DropdownSeparator({ref, className, ...props}: DropdownSeparatorProps) {
  return (
    <BaseSelect.Separator
      {...props}
      ref={ref}
      orientation="horizontal"
      className={mergeClassName<BaseSelect.Separator.State>(listStyles.separator, className)}
    />
  );
}
