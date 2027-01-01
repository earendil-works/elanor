import {KeyboardArrowDownIcon} from '@earendil-works/elanor-icons-react/keyboard-arrow-down';

import type {
  CollapsibleStaticPanelProps,
  CollapsibleStaticRootProps,
  CollapsibleStaticTriggerProps,
} from '../collapsible/collapsible-static.tsx';
import * as Collapsible from '../collapsible/index.ts';
import {classes} from '../utils/class-names.ts';
import {SideNavigationRoot, type SideNavigationRootProps} from './side-navigation.tsx';

import styles from './side-navigation.module.css';

export interface SideNavigationStaticRootProps extends SideNavigationRootProps {
  /**
   * Session storage key for the scroll position and the open state of sections with `persist`.
   */
  readonly persist?: string;
  /** More `enhance` names for this element, space-separated; they run after the component's own. */
  readonly 'data-elanor'?: string;
}

/**
 * A side navigation for static pages; `createSideNavigation` restores it and scrolls the current
 * page into view.
 */
export function SideNavigationStaticRoot({
  persist,
  'data-elanor': pageBehaviors,
  ...props
}: SideNavigationStaticRootProps) {
  return (
    <SideNavigationRoot
      {...props}
      data-elanor={pageBehaviors ? `side-navigation ${pageBehaviors}` : 'side-navigation'}
      data-elanor-persist={persist}
    />
  );
}

export interface SideNavigationStaticCollapsibleProps extends CollapsibleStaticRootProps {
  /** Remembers whether the section is open under this name, with the root's `persist`. */
  readonly persist?: string;
}

export function SideNavigationStaticCollapsible({
  persist,
  className,
  ...props
}: SideNavigationStaticCollapsibleProps) {
  return (
    <Collapsible.StaticRoot
      {...props}
      data-elanor-section={persist}
      className={classes(styles.collapsible, className)}
    />
  );
}

export type SideNavigationStaticCollapsibleTriggerProps = CollapsibleStaticTriggerProps;

/** Renders `data-side-navigation-collapsible-trigger`. */
export function SideNavigationStaticCollapsibleTrigger({
  className,
  children,
  ...props
}: SideNavigationStaticCollapsibleTriggerProps) {
  return (
    <Collapsible.StaticTrigger
      {...props}
      data-side-navigation-collapsible-trigger=""
      className={classes(styles.link, styles.trigger, className)}
    >
      <span className={styles.label}>{children}</span>
      <span className={classes(styles.icon, styles.chevron)} aria-hidden="true">
        <KeyboardArrowDownIcon />
      </span>
    </Collapsible.StaticTrigger>
  );
}

export type SideNavigationStaticCollapsiblePanelProps = CollapsibleStaticPanelProps;

/** Renders `data-side-navigation-collapsible-panel`. */
export function SideNavigationStaticCollapsiblePanel({
  className,
  ...props
}: SideNavigationStaticCollapsiblePanelProps) {
  return (
    <Collapsible.StaticPanel
      {...props}
      data-side-navigation-collapsible-panel=""
      className={classes(styles.panel, className)}
    />
  );
}
