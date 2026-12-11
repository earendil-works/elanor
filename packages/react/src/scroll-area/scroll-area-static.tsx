import type {ScrollArea as BaseScrollArea} from '@base-ui/react/scroll-area';
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type Ref,
} from 'react';

import {classes} from '../utils/class-names.ts';
import {useMergedRef, useStableRef} from '../utils/refs.ts';
import {useHydrating} from '../utils/use-hydrating.ts';
import {createScrollArea, updateScrollAreaViewport} from './scroll-area-driver.ts';

import styles from './scroll-area.module.css';

export interface ScrollAreaStaticPartProps extends HTMLAttributes<HTMLDivElement> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
}

export interface ScrollAreaStaticRootProps extends ScrollAreaStaticPartProps {
  /** More `enhance` names for this element, space-separated; they run after the component's own. */
  readonly 'data-elanor'?: string;
}

interface RootElementProps extends ScrollAreaStaticPartProps {
  /** The element's `data-elanor`, if any. */
  readonly behaviors: string | undefined;
}

function RootElement({behaviors, ref, className, style, ...props}: RootElementProps) {
  const rootStyle: CSSProperties &
    Record<'--scroll-area-corner-height' | '--scroll-area-corner-width', string> = {
    position: 'relative',
    '--scroll-area-corner-height': '0px',
    '--scroll-area-corner-width': '0px',
    ...style,
  };
  return (
    <div
      role="presentation"
      {...props}
      ref={ref}
      className={classes(styles.root, className)}
      style={rootStyle}
      data-elanor={behaviors}
    />
  );
}

/** A scroll area for static pages; `createScrollArea` makes it work. */
export function ScrollAreaStaticRoot({
  'data-elanor': pageBehaviors,
  ...props
}: ScrollAreaStaticRootProps) {
  return (
    <RootElement
      {...props}
      behaviors={pageBehaviors ? `scroll-area ${pageBehaviors}` : 'scroll-area'}
    />
  );
}

const drive = (root: HTMLDivElement) => {
  const driven = createScrollArea(root);
  return () => driven.destroy();
};

/**
 * The static Root, which drives itself in the browser as `createScrollArea` does, without React
 * state. It names the behavior only while it hydrates, matching the server's markup, so `enhance`
 * doesn't bind it a second time.
 */
export function ScrollAreaDrivenRoot({ref, ...props}: ScrollAreaStaticPartProps) {
  const hydrating = useHydrating();
  const mergedRef = useMergedRef(useStableRef(ref), drive);
  return (
    <RootElement {...props} ref={mergedRef} behaviors={hydrating ? 'scroll-area' : undefined} />
  );
}

export interface ScrollAreaStaticViewportProps extends ScrollAreaStaticPartProps {
  /** Fades the content out as `ScrollArea.Viewport`'s `fade` does, once `createScrollArea` runs. */
  readonly fade?: boolean | undefined;
}

/**
 * Named with `aria-label` or `aria-labelledby`, it renders as a `region` landmark with that name;
 * once `createScrollArea` runs, only while its content overflows, as `ScrollArea.Viewport`.
 */
export function ScrollAreaStaticViewport({
  ref,
  fade,
  className,
  style,
  role,
  ...props
}: ScrollAreaStaticViewportProps) {
  const named = Boolean(props['aria-label'] || props['aria-labelledby']);
  return (
    <div
      role={role ?? (named ? 'region' : undefined)}
      {...props}
      ref={ref}
      data-fade={fade ? '' : undefined}
      className={classes(styles.viewport, className)}
      style={{overflow: 'auto', ...style}}
    />
  );
}

/** React renders the native fallback once. From then on the driver combines prop changes with
 * the last measured overflow, so React never diffs against attributes the driver removed. */
export function ScrollAreaDrivenViewport({
  ref,
  role,
  'aria-label': label,
  'aria-labelledby': labelledBy,
  tabIndex,
  ...props
}: ScrollAreaStaticViewportProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRef(ref, viewport);
  const [native] = useState(() => ({
    role,
    'aria-label': label,
    'aria-labelledby': labelledBy,
    tabIndex,
  }));
  useLayoutEffect(() => {
    if (!viewport.current) return;
    updateScrollAreaViewport(viewport.current, {
      role: role ?? (label || labelledBy ? 'region' : null),
      'aria-label': label ?? null,
      'aria-labelledby': labelledBy ?? null,
      tabindex: tabIndex?.toString() ?? null,
    });
  }, [role, label, labelledBy, tabIndex]);
  return <ScrollAreaStaticViewport {...props} {...native} ref={mergedRef} />;
}

export function ScrollAreaStaticContent({
  ref,
  className,
  style,
  ...props
}: ScrollAreaStaticPartProps) {
  return (
    <div
      role="presentation"
      {...props}
      ref={ref}
      className={classes(styles.content, className)}
      style={{minWidth: 'fit-content', ...style}}
    />
  );
}

export interface ScrollAreaStaticScrollbarProps extends ScrollAreaStaticPartProps {
  readonly orientation?: BaseScrollArea.Scrollbar.Props['orientation'];
}

const OrientationContext = /* @__PURE__ */ createContext<'vertical' | 'horizontal'>('vertical');

export function ScrollAreaStaticScrollbar({
  ref,
  orientation = 'vertical',
  className,
  style,
  children,
  ...props
}: ScrollAreaStaticScrollbarProps) {
  const position =
    orientation === 'vertical'
      ? {top: 0, bottom: 'var(--scroll-area-corner-height)', insetInlineEnd: 0}
      : {insetInlineStart: 0, insetInlineEnd: 'var(--scroll-area-corner-width)', bottom: 0};
  return (
    <div
      aria-hidden="true"
      {...props}
      ref={ref}
      data-orientation={orientation}
      className={classes(styles.scrollbar, className)}
      // Hidden until the behavior finds overflowing content.
      style={{
        display: 'none',
        position: 'absolute',
        touchAction: 'none',
        userSelect: 'none',
        ...position,
        ...style,
      }}
    >
      <OrientationContext.Provider value={orientation}>{children}</OrientationContext.Provider>
    </div>
  );
}

export function ScrollAreaStaticThumb({
  ref,
  className,
  style,
  ...props
}: ScrollAreaStaticPartProps) {
  const orientation = useContext(OrientationContext);
  return (
    <div
      {...props}
      ref={ref}
      data-orientation={orientation}
      className={classes(styles.thumb, className)}
      style={
        orientation === 'vertical'
          ? {height: 'var(--scroll-area-thumb-height)', ...style}
          : {width: 'var(--scroll-area-thumb-width)', ...style}
      }
    />
  );
}

/** Where the two scrollbars meet, shown while both are. */
export function ScrollAreaStaticCorner({ref, style, ...props}: ScrollAreaStaticPartProps) {
  return (
    <div
      aria-hidden="true"
      {...props}
      ref={ref}
      data-elanor-scroll-area-corner=""
      style={{
        display: 'none',
        position: 'absolute',
        bottom: 0,
        insetInlineEnd: 0,
        width: 'var(--scroll-area-corner-width)',
        height: 'var(--scroll-area-corner-height)',
        ...style,
      }}
    />
  );
}
