import {NavigationMenu as BaseNavigationMenu} from '@base-ui/react/navigation-menu';
import {KeyboardArrowDownIcon} from '@earendil-works/elanor-icons-react/keyboard-arrow-down';

import {mergeClassName} from '../utils/class-names.ts';

import styles from './navigation-menu.module.css';

export type {
  NavigationMenuRootState,
  NavigationMenuRootActions,
  NavigationMenuRootChangeEventReason,
  NavigationMenuRootChangeEventDetails,
  NavigationMenuTriggerState,
  NavigationMenuPortalProps,
  NavigationMenuPositionerState,
  NavigationMenuListState,
  NavigationMenuContentState,
  NavigationMenuPopupState,
  NavigationMenuLinkState,
  NavigationMenuIconState,
} from '@base-ui/react/navigation-menu';

export interface NavigationMenuRootProps<Value = any> extends Omit<
  BaseNavigationMenu.Root.Props<Value>,
  'orientation'
> {
  /** Navigation menus are always horizontal. */
  readonly orientation?: 'horizontal';
}

export type NavigationMenuListProps = BaseNavigationMenu.List.Props;
export type NavigationMenuItemProps = BaseNavigationMenu.Item.Props;
export type NavigationMenuLinkProps = BaseNavigationMenu.Link.Props;
export type NavigationMenuTriggerProps = BaseNavigationMenu.Trigger.Props;
export type NavigationMenuIconProps = BaseNavigationMenu.Icon.Props;
export type NavigationMenuPopupProps = BaseNavigationMenu.Popup.Props;
export type NavigationMenuContentProps = BaseNavigationMenu.Content.Props;

export function NavigationMenuRoot<Value = any>({ref, ...props}: NavigationMenuRootProps<Value>) {
  return <BaseNavigationMenu.Root {...props} ref={ref} orientation="horizontal" />;
}

export function NavigationMenuList({ref, className, ...props}: NavigationMenuListProps) {
  return (
    <BaseNavigationMenu.List
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.List.State>(styles.list, className)}
    />
  );
}

export function NavigationMenuItem({ref, className, ...props}: NavigationMenuItemProps) {
  return (
    <BaseNavigationMenu.Item
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.Item.State>(styles.listItem, className)}
    />
  );
}

export function NavigationMenuLink({ref, className, ...props}: NavigationMenuLinkProps) {
  return (
    <BaseNavigationMenu.Link
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.Link.State>(styles.navigationItem, className)}
    />
  );
}

export function NavigationMenuTrigger({ref, className, ...props}: NavigationMenuTriggerProps) {
  return (
    <BaseNavigationMenu.Trigger
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.Trigger.State>(styles.navigationItem, className)}
    />
  );
}

/** Shows a down arrow by default. Pass children to replace it. */
export function NavigationMenuIcon({ref, className, children, ...props}: NavigationMenuIconProps) {
  return (
    <BaseNavigationMenu.Icon
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.Icon.State>(styles.icon, className)}
    >
      {children ?? <KeyboardArrowDownIcon />}
    </BaseNavigationMenu.Icon>
  );
}

export type NavigationMenuPositionerProps = BaseNavigationMenu.Positioner.Props;
export type NavigationMenuViewportProps = BaseNavigationMenu.Viewport.Props;

export function NavigationMenuPositioner({
  ref,
  className,
  ...props
}: NavigationMenuPositionerProps) {
  return (
    <BaseNavigationMenu.Positioner
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.Positioner.State>(styles.positioner, className)}
    />
  );
}

export function NavigationMenuViewport({ref, className, ...props}: NavigationMenuViewportProps) {
  return (
    <BaseNavigationMenu.Viewport
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.Viewport.State>(styles.viewport, className)}
    />
  );
}

export function NavigationMenuPopup({ref, className, ...props}: NavigationMenuPopupProps) {
  return (
    <BaseNavigationMenu.Popup
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.Popup.State>(styles.popup, className)}
    />
  );
}

export function NavigationMenuContent({ref, className, ...props}: NavigationMenuContentProps) {
  return (
    <BaseNavigationMenu.Content
      {...props}
      ref={ref}
      className={mergeClassName<BaseNavigationMenu.Content.State>(styles.content, className)}
    />
  );
}
