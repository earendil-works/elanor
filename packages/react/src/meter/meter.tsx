import {Meter as BaseMeter} from '@base-ui/react/meter';
import type {ComponentPropsWithRef} from 'react';

import {mergeClassName} from '../utils/class-names.ts';

import styles from './meter.module.css';

export type MeterSemantic = 'neutral' | 'warning' | 'negative';

export interface MeterRootProps extends ComponentPropsWithRef<typeof BaseMeter.Root> {
  /** Indicator color. Defaults to `neutral`. Set `warning` or `negative` at your thresholds. */
  readonly semantic?: MeterSemantic;
}
export type MeterLabelProps = ComponentPropsWithRef<typeof BaseMeter.Label>;
export type MeterTrackProps = ComponentPropsWithRef<typeof BaseMeter.Track>;
export type MeterIndicatorProps = ComponentPropsWithRef<typeof BaseMeter.Indicator>;
export type MeterValueProps = ComponentPropsWithRef<typeof BaseMeter.Value>;

/** Renders `data-meter`. */
export function MeterRoot({ref, semantic = 'neutral', className, ...props}: MeterRootProps) {
  return (
    <BaseMeter.Root
      {...props}
      ref={ref}
      data-semantic={semantic}
      data-meter=""
      className={mergeClassName<BaseMeter.Root.State>(styles.root, className)}
    />
  );
}

/** Renders `data-meter-label`. */
export function MeterLabel({ref, className, ...props}: MeterLabelProps) {
  return (
    <BaseMeter.Label
      {...props}
      ref={ref}
      data-meter-label=""
      className={mergeClassName<BaseMeter.Label.State>(styles.label, className)}
    />
  );
}

/** Renders `data-meter-track`. */
export function MeterTrack({ref, className, ...props}: MeterTrackProps) {
  return (
    <BaseMeter.Track
      {...props}
      ref={ref}
      data-meter-track=""
      className={mergeClassName<BaseMeter.Track.State>(styles.track, className)}
    />
  );
}

/** Renders `data-meter-indicator`. */
export function MeterIndicator({ref, className, ...props}: MeterIndicatorProps) {
  return (
    <BaseMeter.Indicator
      {...props}
      ref={ref}
      data-meter-indicator=""
      className={mergeClassName<BaseMeter.Indicator.State>(styles.indicator, className)}
    />
  );
}

/** Renders `data-meter-value`. */
export function MeterValue({ref, className, ...props}: MeterValueProps) {
  return (
    <BaseMeter.Value
      {...props}
      ref={ref}
      data-meter-value=""
      className={mergeClassName<BaseMeter.Value.State>(styles.value, className)}
    />
  );
}
