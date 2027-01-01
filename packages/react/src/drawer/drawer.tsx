import {Drawer as BaseDrawer} from '@base-ui/react/drawer';

import {mergeClassName} from '../utils/class-names.ts';

import styles from './drawer.module.css';

export type {
  DrawerRootProps,
  DrawerRootActions,
  DrawerRootChangeEventReason,
  DrawerRootChangeEventDetails,
  DrawerRootSnapPointChangeEventReason,
  DrawerRootSnapPointChangeEventDetails,
  DrawerTriggerProps,
  DrawerTriggerState,
  DrawerPortalProps,
  DrawerCloseProps,
  DrawerCloseState,
  DrawerContentProps,
  DrawerVirtualKeyboardProviderProps,
} from '@base-ui/react/drawer';

export type DrawerHandle<Payload = unknown> = BaseDrawer.Handle<Payload>;
export type DrawerSnapPoint = BaseDrawer.Root.SnapPoint;

export type DrawerBackdropVariant = 'default' | 'blur';

export interface DrawerBackdropProps extends BaseDrawer.Backdrop.Props {
  /** `blur` blurs the page behind the backdrop. */
  readonly variant?: DrawerBackdropVariant | undefined;
}
export type DrawerBackdropState = BaseDrawer.Backdrop.State;

/** Renders `data-drawer-backdrop` and `data-variant`. */
export function DrawerBackdrop({
  ref,
  variant = 'default',
  className,
  ...props
}: DrawerBackdropProps) {
  return (
    <BaseDrawer.Backdrop
      {...props}
      ref={ref}
      data-variant={variant}
      data-drawer-backdrop=""
      className={mergeClassName<BaseDrawer.Backdrop.State>(styles.backdrop, className)}
    />
  );
}

export type DrawerViewportProps = BaseDrawer.Viewport.Props;
export type DrawerViewportState = BaseDrawer.Viewport.State;

/** Renders `data-drawer-viewport`. */
export function DrawerViewport({ref, className, ...props}: DrawerViewportProps) {
  return (
    <BaseDrawer.Viewport
      {...props}
      ref={ref}
      data-drawer-viewport=""
      className={mergeClassName<BaseDrawer.Viewport.State>(styles.viewport, className)}
    />
  );
}

export type DrawerPopupProps = BaseDrawer.Popup.Props;
export type DrawerPopupState = BaseDrawer.Popup.State;

/** Renders `data-drawer-popup`. */
export function DrawerPopup({ref, className, ...props}: DrawerPopupProps) {
  return (
    <BaseDrawer.Popup
      {...props}
      ref={ref}
      data-drawer-popup=""
      className={mergeClassName<BaseDrawer.Popup.State>(styles.popup, className)}
    />
  );
}

export type DrawerTitleProps = BaseDrawer.Title.Props;

/** Renders `data-drawer-title`. */
export function DrawerTitle({ref, className, ...props}: DrawerTitleProps) {
  return (
    <BaseDrawer.Title
      {...props}
      ref={ref}
      data-drawer-title=""
      className={mergeClassName<BaseDrawer.Title.State>(styles.title, className)}
    />
  );
}

export type DrawerDescriptionProps = BaseDrawer.Description.Props;

/** Renders `data-drawer-description`. */
export function DrawerDescription({ref, className, ...props}: DrawerDescriptionProps) {
  return (
    <BaseDrawer.Description
      {...props}
      ref={ref}
      data-drawer-description=""
      className={mergeClassName<BaseDrawer.Description.State>(styles.description, className)}
    />
  );
}
