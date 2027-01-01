import {Combobox as BaseCombobox} from '@base-ui/react/combobox';
import {KeyboardArrowDownIcon} from '@earendil-works/elanor-icons-react/keyboard-arrow-down';
import {SearchIcon} from '@earendil-works/elanor-icons-react/search';
import type {PointerEventHandler, ReactNode, Ref} from 'react';

import {classes, mergeClassName} from '../utils/class-names.ts';
import {useMergedRef, useStableRef} from '../utils/refs.ts';
import {
  ClearContext,
  useClearableValue,
  useClearContext,
  type DropdownRootChangedValue,
  type DropdownClearProps,
  type DropdownControlProps,
  type DropdownValueCountProps,
} from './dropdown-control.tsx';
import {defaultCheck, listStyles, POPUP_SIDE_OFFSET} from './dropdown-list.tsx';
import type {DropdownTriggerDensity, DropdownTriggerVariant} from './dropdown.tsx';

import triggerStyles from './dropdown-trigger.module.css';
import styles from './searchable-dropdown.module.css';

export type {
  ComboboxTriggerState as SearchableDropdownTriggerState,
  ComboboxPopupState as SearchableDropdownPopupState,
  ComboboxInputGroupState as SearchableDropdownInputGroupState,
  ComboboxInputState as SearchableDropdownInputState,
  ComboboxListState as SearchableDropdownListState,
  ComboboxItemState as SearchableDropdownItemState,
  ComboboxItemIndicatorState as SearchableDropdownItemIndicatorState,
  ComboboxSeparatorState as SearchableDropdownSeparatorState,
  ComboboxLabelState as SearchableDropdownLabelState,
  ComboboxValueProps as SearchableDropdownValueProps,
  ComboboxPortalProps as SearchableDropdownPortalProps,
  ComboboxPositionerState as SearchableDropdownPositionerState,
  ComboboxRootState as SearchableDropdownRootState,
  ComboboxRootActions as SearchableDropdownRootActions,
  ComboboxRootChangeEventReason as SearchableDropdownRootChangeEventReason,
  ComboboxRootChangeEventDetails as SearchableDropdownRootChangeEventDetails,
  ComboboxRootHighlightEventReason as SearchableDropdownRootHighlightEventReason,
  ComboboxRootHighlightEventDetails as SearchableDropdownRootHighlightEventDetails,
  ComboboxCollectionProps as SearchableDropdownCollectionProps,
  ComboboxFilter as SearchableDropdownFilter,
  ComboboxFilterOptions as SearchableDropdownFilterOptions,
  ComboboxPrimitiveValue as SearchableDropdownPrimitiveValue,
  ComboboxItemCollection as SearchableDropdownItemCollection,
  CreateComboboxItemsOptions as CreateSearchableDropdownItemsOptions,
} from '@base-ui/react/combobox';

export type SearchableDropdownRootProps<
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
> = BaseCombobox.Root.Props<Value, Multiple, Item> & {
  /** Use list navigation. `SearchableDropdown` doesn't support grids. */
  readonly grid?: false;
  /**
   * The value `Clear` restores. `Clear` hides when the selection matches this value.
   * Comparison uses `isItemEqualToValue` and ignores order with `multiple`.
   * @default null, or [] with `multiple`
   */
  readonly clearValue?: SearchableDropdownRootChangedValue<Value, Multiple> | undefined;
};

export type SearchableDropdownLabelProps = BaseCombobox.Label.Props;
export interface SearchableDropdownPrefixProps extends Omit<
  BaseCombobox.Label.Props,
  'ref' | 'render' | 'onPointerDown'
> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
  /** A plain React handler; it replaces Base UI's label handler. */
  readonly onPointerDown?: PointerEventHandler<HTMLSpanElement> | undefined;
}
/** What Root's `onValueChange` receives: an array with `multiple`, otherwise a value or `null`. */
export type SearchableDropdownRootChangedValue<
  Value,
  Multiple extends boolean | undefined,
> = DropdownRootChangedValue<Value, Multiple>;
export type SearchableDropdownControlProps = DropdownControlProps;
export type SearchableDropdownClearProps = DropdownClearProps;
export type SearchableDropdownValueCountProps = DropdownValueCountProps;
export type SearchableDropdownStatusProps = BaseCombobox.Status.Props;
export interface SearchableDropdownTriggerProps extends BaseCombobox.Trigger.Props {
  /** `compact` removes block padding but keeps the default target height. */
  readonly density?: DropdownTriggerDensity;
  /** `ghost` has no fill or border until hovered or open, and fits its content. */
  readonly variant?: DropdownTriggerVariant;
}
export type SearchableDropdownIconProps = BaseCombobox.Icon.Props;
export type SearchableDropdownPositionerProps = BaseCombobox.Positioner.Props;
export type SearchableDropdownPopupProps = BaseCombobox.Popup.Props;
export type SearchableDropdownInputGroupProps = BaseCombobox.InputGroup.Props;
const inputTypes = ['text', 'search'] as const;

export interface SearchableDropdownInputProps extends Omit<BaseCombobox.Input.Props, 'type'> {
  readonly type?: (typeof inputTypes)[number];
  /**
   * Shown after the search icon until the first character, such as "Search models". Without it, only
   * the icon shows.
   */
  readonly placeholder?: string;
}

export type SearchableDropdownListProps = BaseCombobox.List.Props;
export type SearchableDropdownItemProps = BaseCombobox.Item.Props;
export interface SearchableDropdownItemIndicatorProps extends BaseCombobox.ItemIndicator.Props {
  /** Defaults to a check. Pass `null` to hide the check but keep its space. */
  readonly children?: ReactNode;
}
export type SearchableDropdownGroupProps = BaseCombobox.Group.Props;
export type SearchableDropdownGroupLabelProps = BaseCombobox.GroupLabel.Props;
export interface SearchableDropdownSeparatorProps extends Omit<
  BaseCombobox.Separator.Props,
  'orientation'
> {
  /** Separators must be horizontal. */
  readonly orientation?: 'horizontal';
}
export type SearchableDropdownEmptyProps = BaseCombobox.Empty.Props;

export function SearchableDropdownRoot<
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
>({
  value: valueProp,
  defaultValue,
  clearValue,
  onValueChange,
  ...props
}: SearchableDropdownRootProps<Value, Multiple, Item>): React.JSX.Element {
  const multiple = props.multiple ?? false;
  const {value, changeValue, context} = useClearableValue({
    value: valueProp,
    defaultValue,
    // SAFETY: `multiple` is the runtime value of the `Multiple` type parameter, so the empty
    // value has the shape `onValueChange` expects.
    emptyValue: (multiple ? [] : null) as SearchableDropdownRootChangedValue<Value, Multiple>,
    clearValue,
    isItemEqualToValue: props.isItemEqualToValue,
    disabled: Boolean(props.disabled || props.readOnly),
    onValueChange,
  });

  return (
    <ClearContext value={context}>
      <BaseCombobox.Root<Value, Multiple, Item>
        {...props}
        value={value}
        onValueChange={changeValue}
        grid={false}
      />
    </ClearContext>
  );
}

/** Renders `data-dropdown-label`. */
export function SearchableDropdownLabel({ref, className, ...props}: SearchableDropdownLabelProps) {
  return (
    <BaseCombobox.Label
      {...props}
      ref={ref}
      data-dropdown-label=""
      className={mergeClassName<BaseCombobox.Label.State>(triggerStyles.label, className)}
    />
  );
}

/**
 * A label inside the trigger, before the value. Use it instead of `Label`. Renders
 * `data-dropdown-prefix`.
 */
export function SearchableDropdownPrefix({
  ref,
  className,
  onPointerDown,
  ...props
}: SearchableDropdownPrefixProps) {
  return (
    // As in Dropdown.Prefix: hidden from the value, with the colon outside the name.
    <span data-dropdown-prefix="" className={triggerStyles.prefix} aria-hidden="true">
      <BaseCombobox.Label
        {...props}
        // Base UI's label cancels `pointerdown`, which stops the trigger from opening.
        // `preventBaseUIHandler()` would skip the trigger's handler too.
        render={(labelProps) => <span {...labelProps} ref={ref} onPointerDown={onPointerDown} />}
        className={className}
      />
    </span>
  );
}

/**
 * The button that opens the list. Renders `data-dropdown-trigger`, `data-density`, and
 * `data-variant`.
 */
export function SearchableDropdownTrigger({
  ref,
  density = 'default',
  variant = 'default',
  className,
  ...props
}: SearchableDropdownTriggerProps) {
  const {triggerRef} = useClearContext('Trigger');
  const mergedRef = useMergedRef(triggerRef, ref);
  return (
    <BaseCombobox.Trigger
      {...props}
      ref={mergedRef}
      data-dropdown-trigger=""
      data-density={density}
      data-variant={variant}
      className={mergeClassName<BaseCombobox.Trigger.State>(triggerStyles.trigger, className)}
    />
  );
}

/** Renders `data-dropdown-icon`. */
export function SearchableDropdownIcon({
  ref,
  className,
  children,
  ...props
}: SearchableDropdownIconProps) {
  return (
    <BaseCombobox.Icon
      {...props}
      ref={ref}
      data-dropdown-icon=""
      className={mergeClassName<BaseCombobox.Icon.State>(triggerStyles.icon, className)}
    >
      {children ?? <KeyboardArrowDownIcon />}
    </BaseCombobox.Icon>
  );
}

/** Places the popup below the trigger, aligned to its start edge, as Dropdown's. */
export function SearchableDropdownPositioner({
  ref,
  align = 'start',
  sideOffset = POPUP_SIDE_OFFSET,
  ...props
}: SearchableDropdownPositionerProps) {
  return <BaseCombobox.Positioner {...props} ref={ref} align={align} sideOffset={sideOffset} />;
}

const OPENED_SIZE = {
  blockSize: '--searchable-dropdown-popup-block-size',
  inlineSize: '--searchable-dropdown-popup-inline-size',
} as const;
const DIMENSIONS = ['blockSize', 'inlineSize'] as const;

/**
 * Holds the popup at the largest size it has had while open. Otherwise a popup above its trigger,
 * as above a phone's keyboard, shrinks toward the trigger and moves the search while filtering.
 */
function keepOpenedSize(popup: HTMLDivElement) {
  const kept = {blockSize: 0, inlineSize: 0};
  const forget = () => {
    for (const dimension of DIMENSIONS) {
      kept[dimension] = 0;
      popup.style.removeProperty(OPENED_SIZE[dimension]);
    }
  };
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      for (const size of entry.borderBoxSize) {
        if (size.blockSize === 0) {
          forget();
          continue;
        }
        for (const dimension of DIMENSIONS) {
          if (size[dimension] <= kept[dimension]) continue;
          kept[dimension] = size[dimension];
          popup.style.setProperty(OPENED_SIZE[dimension], `${size[dimension]}px`);
        }
      }
    }
  });
  observer.observe(popup);
  return () => {
    observer.disconnect();
    forget();
  };
}

/**
 * Keeps its largest size while open, so it doesn't shrink as the search narrows the list. Renders
 * `data-dropdown-popup`.
 */
export function SearchableDropdownPopup({ref, className, ...props}: SearchableDropdownPopupProps) {
  // Stable, so an inline ref callback doesn't re-observe the popup and reset its kept size.
  const mergedRef = useMergedRef(useStableRef(ref), keepOpenedSize);
  return (
    <BaseCombobox.Popup
      {...props}
      ref={mergedRef}
      data-dropdown-popup=""
      className={mergeClassName<BaseCombobox.Popup.State>(styles.popup, className)}
    />
  );
}

/** Renders `data-dropdown-input-group`. */
export function SearchableDropdownInputGroup({
  ref,
  className,
  ...props
}: SearchableDropdownInputGroupProps) {
  return (
    <BaseCombobox.InputGroup
      {...props}
      ref={ref}
      data-dropdown-input-group=""
      className={mergeClassName<BaseCombobox.InputGroup.State>(styles.inputGroup, className)}
    />
  );
}

/**
 * Put the input directly inside `InputGroup` to align typed text with the items.
 * Give it a label or `aria-label`. The placeholder doesn't replace a label. Renders
 * `data-dropdown-input`.
 */
export function SearchableDropdownInput({
  ref,
  className,
  type = 'text',
  placeholder,
  ...props
}: SearchableDropdownInputProps) {
  if (!inputTypes.includes(type)) {
    throw new TypeError(
      `SearchableDropdown.Input does not support type="${type}". Use one of: ${inputTypes.join(', ')}.`,
    );
  }

  return (
    <>
      {/* Before the input so the caret paints above it. The native placeholder stays, transparent,
          for assistive technology and for `:placeholder-shown`, which Safari before 26.5 matches only
          for a non-empty placeholder, hence a blank one when none is given. */}
      <span className={styles.placeholder} aria-hidden="true">
        <span className={styles.searchIcon}>
          <SearchIcon />
        </span>
        {placeholder ? <span className={styles.placeholderText}>{placeholder}</span> : null}
      </span>
      <BaseCombobox.Input
        {...props}
        ref={ref}
        type={type}
        placeholder={placeholder || ' '}
        data-dropdown-input=""
        className={mergeClassName<BaseCombobox.Input.State>(styles.input, className)}
      />
    </>
  );
}

/** Renders `data-dropdown-list`. */
export function SearchableDropdownList({ref, className, ...props}: SearchableDropdownListProps) {
  return (
    <BaseCombobox.List
      {...props}
      ref={ref}
      data-dropdown-list=""
      className={mergeClassName<BaseCombobox.List.State>(
        classes(listStyles.list, listStyles.capped, styles.list),
        className,
      )}
    />
  );
}

/** Renders `data-dropdown-item`. */
export function SearchableDropdownItem({ref, className, ...props}: SearchableDropdownItemProps) {
  return (
    <BaseCombobox.Item
      {...props}
      ref={ref}
      data-dropdown-item=""
      className={mergeClassName<BaseCombobox.Item.State>(listStyles.item, className)}
    />
  );
}

/** A check at the end of the selected item. Renders `data-dropdown-item-indicator`. */
export function SearchableDropdownItemIndicator({
  ref,
  className,
  children = defaultCheck,
  ...props
}: SearchableDropdownItemIndicatorProps) {
  return (
    <span className={listStyles.check}>
      <BaseCombobox.ItemIndicator
        {...props}
        ref={ref}
        data-dropdown-item-indicator=""
        className={mergeClassName<BaseCombobox.ItemIndicator.State>(
          listStyles.itemIndicator,
          className,
        )}
      >
        {children}
      </BaseCombobox.ItemIndicator>
    </span>
  );
}

/** Renders `data-dropdown-group`. */
export function SearchableDropdownGroup({ref, className, ...props}: SearchableDropdownGroupProps) {
  return (
    <BaseCombobox.Group
      {...props}
      ref={ref}
      data-dropdown-group=""
      className={mergeClassName<BaseCombobox.Group.State>(listStyles.group, className)}
    />
  );
}

/** Renders `data-dropdown-group-label`. */
export function SearchableDropdownGroupLabel({
  ref,
  className,
  ...props
}: SearchableDropdownGroupLabelProps) {
  return (
    <BaseCombobox.GroupLabel
      {...props}
      ref={ref}
      data-dropdown-group-label=""
      className={mergeClassName<BaseCombobox.GroupLabel.State>(listStyles.groupLabel, className)}
    />
  );
}

/** Renders `data-dropdown-separator`. */
export function SearchableDropdownSeparator({
  ref,
  className,
  ...props
}: SearchableDropdownSeparatorProps) {
  return (
    <BaseCombobox.Separator
      {...props}
      ref={ref}
      orientation="horizontal"
      data-dropdown-separator=""
      className={mergeClassName<BaseCombobox.Separator.State>(listStyles.separator, className)}
    />
  );
}

/** Renders `data-dropdown-empty`. */
export function SearchableDropdownEmpty({ref, className, ...props}: SearchableDropdownEmptyProps) {
  return (
    <BaseCombobox.Empty
      {...props}
      ref={ref}
      data-dropdown-empty=""
      className={mergeClassName<BaseCombobox.Empty.State>(styles.empty, className)}
    />
  );
}

/** Renders `data-dropdown-status`. */
export function SearchableDropdownStatus({
  ref,
  className,
  ...props
}: SearchableDropdownStatusProps) {
  return (
    <BaseCombobox.Status
      {...props}
      ref={ref}
      data-dropdown-status=""
      className={mergeClassName<BaseCombobox.Status.State>(styles.status, className)}
    />
  );
}
