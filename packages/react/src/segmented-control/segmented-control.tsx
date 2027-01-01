import {Toggle} from '@base-ui/react/toggle';
import {ToggleGroup as BaseToggleGroup} from '@base-ui/react/toggle-group';

import {mergeClassName} from '../utils/class-names.ts';

import styles from './segmented-control.module.css';

export type SegmentedControlDensity = 'compact' | 'default';

export type SegmentedControlRootProps<Value extends string = string> =
  BaseToggleGroup.Props<Value> & {
    /** Only horizontal is supported. */
    readonly orientation?: 'horizontal';
    /** At most one item can be pressed. Pressing it again clears the selection. */
    readonly multiple?: false;
    /** `compact` removes the items' block padding but keeps their default target height. */
    readonly density?: SegmentedControlDensity;
  };
export type SegmentedControlState = BaseToggleGroup.State;
export type SegmentedControlChangeEventDetails = BaseToggleGroup.ChangeEventDetails;
export type SegmentedControlChangeEventReason = BaseToggleGroup.ChangeEventReason;
export type SegmentedControlItemProps = Toggle.Props;
export type SegmentedControlItemState = Toggle.State;
export type SegmentedControlItemChangeEventDetails = Toggle.ChangeEventDetails;
export type SegmentedControlItemChangeEventReason = Toggle.ChangeEventReason;

/** Renders `data-segmented-control`. */
export function SegmentedControl<Value extends string = string>({
  ref,
  density = 'default',
  className,
  ...props
}: SegmentedControlRootProps<Value>): React.JSX.Element {
  return (
    <BaseToggleGroup<Value>
      {...props}
      orientation="horizontal"
      multiple={false}
      ref={ref}
      data-segmented-control=""
      data-density={density}
      className={mergeClassName<BaseToggleGroup.State>(styles.root, className)}
    />
  );
}

/** Renders `data-segmented-control-item`. */
export function SegmentedControlItem({
  ref,
  className,
  type = 'button',
  ...props
}: SegmentedControlItemProps) {
  return (
    <Toggle
      {...props}
      ref={ref}
      type={type}
      data-segmented-control-item=""
      className={mergeClassName<Toggle.State>(styles.item, className)}
    />
  );
}
