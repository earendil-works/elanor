import {useLayoutEffect, useRef, useState, type HTMLAttributes, type Ref} from 'react';

import {classes} from '../utils/class-names.ts';
import {useMergedRef, useStableRef} from '../utils/refs.ts';
import {setScrollerAttributes, watchOverflow} from './overflow.ts';

import styles from './scroller.module.css';

export interface ScrollerProps extends HTMLAttributes<HTMLDivElement> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
  /** Fades the content out at each edge with more to scroll to. */
  readonly fade?: boolean | undefined;
  /** More `enhance` names for this element, space-separated; they run after `scroller`. */
  readonly 'data-elanor'?: string;
}

/**
 * The element that scrolls, natively, with the browser's scrollbar styled as Elanor's and, with
 * `fade`, a fade at each edge with more to scroll to while it overflows. Named with `aria-label` or
 * `aria-labelledby`, it renders as a `region`; in the browser, only while its content overflows.
 * Without a `tabIndex`, it's a tab stop while its content overflows. Renders
 * `data-elanor="scroller"`, so `createScroller` does the same on a static page.
 */
export function Scroller({
  ref,
  fade,
  className,
  role,
  'aria-label': label,
  'aria-labelledby': labelledBy,
  tabIndex,
  'data-elanor': pageBehaviors,
  ...props
}: ScrollerProps) {
  const element = useRef<HTMLDivElement>(null);
  const region = role ?? (label || labelledBy ? 'region' : undefined);
  // React renders these once, as the server did; the observer writes them after that.
  const [first] = useState(() => ({
    role: region,
    'aria-label': label,
    'aria-labelledby': labelledBy,
    tabIndex,
  }));
  const mergedRef = useMergedRef(useStableRef(ref), element, watchOverflow);
  useLayoutEffect(() => {
    if (!element.current) return;
    setScrollerAttributes(element.current, {
      role: region ?? null,
      'aria-label': label ?? null,
      'aria-labelledby': labelledBy ?? null,
      tabindex: tabIndex === undefined ? null : String(tabIndex),
    });
  }, [region, label, labelledBy, tabIndex]);
  return (
    <div
      {...props}
      {...first}
      ref={mergedRef}
      // `createScroller` may have written its attributes before React hydrates them.
      suppressHydrationWarning
      data-elanor={pageBehaviors ? `scroller ${pageBehaviors}` : 'scroller'}
      data-fade={fade ? '' : undefined}
      className={classes(styles.scroller, className)}
    />
  );
}
