import {Field as BaseField} from '@base-ui/react/field';
import {use, type ComponentPropsWithRef} from 'react';

import {mergeClassName} from '../utils/class-names.ts';
import {DisabledContext} from '../utils/disabled-context.ts';

import styles from './field.module.css';

export type {
  FieldValidityData,
  FieldRootActions,
  FieldRootState,
  FieldControlProps,
  FieldControlState,
  FieldControlChangeEventReason,
  FieldControlChangeEventDetails,
  FieldLabelState,
  FieldDescriptionState,
  FieldErrorState,
  FieldValidityState,
  FieldValidityProps,
  FieldItemState,
  FieldItemProps,
} from '@base-ui/react/field';

export type FieldRootProps = BaseField.Root.Props;
export type FieldLabelProps = ComponentPropsWithRef<typeof BaseField.Label>;
export type FieldDescriptionProps = BaseField.Description.Props;
export type FieldErrorProps = BaseField.Error.Props;

/** Renders `data-field`. */
export function FieldRoot({ref, className, ...props}: FieldRootProps) {
  const disabled = use(DisabledContext) || Boolean(props.disabled);
  return (
    <DisabledContext value={disabled}>
      <BaseField.Root
        {...props}
        ref={ref}
        data-field=""
        className={mergeClassName<BaseField.Root.State>(styles.root, className)}
      />
    </DisabledContext>
  );
}

/** Renders `data-field-label`. */
export function FieldLabel({ref, className, ...props}: FieldLabelProps) {
  return (
    <BaseField.Label
      {...props}
      ref={ref}
      data-field-label=""
      className={mergeClassName<BaseField.Label.State>(styles.label, className)}
    />
  );
}

/** Renders `data-field-description`. */
export function FieldDescription({ref, className, ...props}: FieldDescriptionProps) {
  return (
    <BaseField.Description
      {...props}
      ref={ref}
      data-field-description=""
      className={mergeClassName<BaseField.Description.State>(styles.description, className)}
    />
  );
}

/** Renders `data-field-error`. */
export function FieldError({ref, className, ...props}: FieldErrorProps) {
  return (
    <BaseField.Error
      {...props}
      ref={ref}
      data-field-error=""
      className={mergeClassName<BaseField.Error.State>(styles.error, className)}
    />
  );
}
