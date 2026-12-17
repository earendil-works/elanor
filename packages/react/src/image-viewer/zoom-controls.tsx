import type {Button as BaseButton} from '@base-ui/react/button';
import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {FitScreenIcon} from '@earendil-works/elanor-icons-react/fit-screen';
import {ZoomInIcon} from '@earendil-works/elanor-icons-react/zoom-in';
import {ZoomOutIcon} from '@earendil-works/elanor-icons-react/zoom-out';
import {use, useLayoutEffect, useRef, type ReactNode} from 'react';

import {IconButton, type IconButtonProps} from '../icon-button/icon-button.tsx';
import {ImageViewerZoomContext} from './context.ts';
import {isFit} from './zoom.ts';

import styles from './image-viewer.module.css';

export interface ImageViewerZoomProps extends useRender.ComponentProps<'div'> {}

/**
 * The zoom buttons and readout, at the bottom center: `ZoomOut`, `ZoomLevel`, `ZoomIn` and
 * `ZoomReset`. A group named "Zoom" unless you set `aria-label`. Renders a `div`, or nothing while
 * Popup's `zoom` is `"off"`.
 */
export function ImageViewerZoom({ref, render, ...props}: ImageViewerZoomProps) {
  const zoom = use(ImageViewerZoomContext);
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>(
      {className: `${styles.group} ${styles.zoomBar}`, role: 'group', 'aria-label': 'Zoom'},
      props,
    ),
  });
  return zoom ? element : null;
}

export interface ImageViewerZoomButtonProps extends Omit<
  IconButtonProps,
  'density' | 'hierarchy'
> {}

interface ZoomButtonProps extends ImageViewerZoomButtonProps {
  readonly to: 'in' | 'out' | 'fit';
  readonly icon: ReactNode;
}

/** Disabled where it can't zoom further, and still focusable, so the focus stays on it. */
function ZoomButton({
  ref,
  to,
  icon,
  'aria-label': ariaLabel,
  title = ariaLabel,
  disabled,
  children,
  ...props
}: ZoomButtonProps) {
  const zoom = use(ImageViewerZoomContext);
  if (!zoom) return null;
  const {scale, min, max} = zoom.state;
  const limit = to === 'in' ? scale >= max : to === 'out' ? scale <= min : isFit(scale);
  return (
    <IconButton
      {...mergeProps<typeof BaseButton>({onClick: () => zoom.actions.zoom(to)}, props)}
      ref={ref}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled ?? limit}
      focusableWhenDisabled
    >
      {children ?? icon}
    </IconButton>
  );
}

/**
 * Zooms in a step: to 150%, 200%, 300%, 400%, 600% of the fitted size, as far as `max`. Named
 * "Zoom in" unless you set `aria-label`. Renders an `IconButton`, or nothing while zoom is off.
 */
export function ImageViewerZoomIn({
  'aria-label': ariaLabel = 'Zoom in',
  ...props
}: ImageViewerZoomButtonProps) {
  return <ZoomButton {...props} aria-label={ariaLabel} to="in" icon={<ZoomInIcon />} />;
}

/**
 * Zooms out a step, as far as half the fitted size. Named "Zoom out" unless you set
 * `aria-label`. Renders an `IconButton`, or nothing while zoom is off.
 */
export function ImageViewerZoomOut({
  'aria-label': ariaLabel = 'Zoom out',
  ...props
}: ImageViewerZoomButtonProps) {
  return <ZoomButton {...props} aria-label={ariaLabel} to="out" icon={<ZoomOutIcon />} />;
}

/**
 * Zooms back to the fitted size. Named "Reset zoom" unless you set `aria-label`. Renders an
 * `IconButton`, or nothing while zoom is off.
 */
export function ImageViewerZoomReset({
  'aria-label': ariaLabel = 'Reset zoom',
  ...props
}: ImageViewerZoomButtonProps) {
  return <ZoomButton {...props} aria-label={ariaLabel} to="fit" icon={<FitScreenIcon />} />;
}

export interface ImageViewerZoomLevelProps extends Omit<
  useRender.ComponentProps<'span'>,
  'children'
> {
  /**
   * Formats the zoom, a percentage of the fitted size. Defaults to "150%". Returns a string, not
   * elements: the viewer writes it as text in every frame of a zoom, outside React.
   */
  readonly children?: ((percent: number) => string) | undefined;
}

const defaultLevel = (percent: number) => `${percent}%`;

const percentOf = (scale: number) => Math.round(scale * 100);

/**
 * The zoom as a percentage of the fitted size, such as "150%". It follows a pinch or a wheel in
 * every frame, and screen readers read it, as a status, once the zoom has settled. Renders a
 * `span`, or nothing while zoom is off.
 */
export function ImageViewerZoomLevel({
  ref,
  render,
  children = defaultLevel,
  ...props
}: ImageViewerZoomLevelProps) {
  const zoom = use(ImageViewerZoomContext);
  const shown = useRef<HTMLSpanElement>(null);
  const scale = zoom?.state.scale ?? 1;
  const subscribe = zoom?.meta.subscribe;
  // Written outside React, so a frame renders nothing. Again with a new `children`, too.
  useLayoutEffect(() => {
    const write = (frame: number) => {
      if (shown.current) shown.current.textContent = children(percentOf(frame));
    };
    write(scale);
    return subscribe?.(write);
  }, [scale, subscribe, children]);
  const element = useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>(
      {
        className: styles.level,
        children: (
          <>
            <span ref={shown} aria-hidden="true" />
            <span role="status" className={styles.status}>
              {children(percentOf(scale))}
            </span>
          </>
        ),
      },
      props,
    ),
  });
  return zoom ? element : null;
}
