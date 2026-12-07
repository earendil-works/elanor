import {mergeProps} from '@base-ui/react/merge-props';
import {ScrollArea as BaseScrollArea} from '@base-ui/react/scroll-area';
import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactElement,
} from 'react';

import {mergeClassName} from '../utils/class-names.ts';
import {useMergedRef} from '../utils/refs.ts';

import styles from './scroll-area.module.css';

export type {
  ScrollAreaRootState,
  ScrollAreaViewportState,
  ScrollAreaContentState,
  ScrollAreaScrollbarState,
  ScrollAreaThumbState,
  ScrollAreaCornerProps,
} from '@base-ui/react/scroll-area';

export type ScrollAreaRootProps = BaseScrollArea.Root.Props;

export interface ScrollAreaViewportProps extends BaseScrollArea.Viewport.Props {
  /**
   * Fades the content out at each edge with more to scroll to; a fade shrinks as a person scrolls
   * to its edge. It adds to a visible Scrollbar, which doesn't fade. Root draws the focus ring.
   * Renders `data-fade`.
   */
  readonly fade?: boolean | undefined;
}

export type ScrollAreaContentProps = BaseScrollArea.Content.Props;
export type ScrollAreaScrollbarVisibility = 'always' | 'scrolling';

export interface ScrollAreaScrollbarProps extends BaseScrollArea.Scrollbar.Props {
  /** `always` while content overflows; `scrolling` only while a person scrolls or points at it. */
  readonly visibility?: ScrollAreaScrollbarVisibility;
}
export type ScrollAreaThumbProps = BaseScrollArea.Thumb.Props;

interface ViewportContextValue {
  readonly viewport: HTMLDivElement | null;
  readonly setViewport: (viewport: HTMLDivElement | null) => void;
}

/** Base UI's viewport ref is private. State, not a ref: the Scrollbar may mount first. */
const ViewportContext = /* @__PURE__ */ createContext<ViewportContextValue | null>(null);

function useViewportContext(): ViewportContextValue {
  const value = use(ViewportContext);
  if (value === null) throw new Error('ScrollArea parts must be inside ScrollArea.Root.');
  return value;
}

export function ScrollAreaRoot({ref, className, ...props}: ScrollAreaRootProps) {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const value = useMemo(() => ({viewport, setViewport}), [viewport]);
  return (
    <ViewportContext value={value}>
      <BaseScrollArea.Root
        {...props}
        ref={ref}
        className={mergeClassName<BaseScrollArea.Root.State>(styles.root, className)}
      />
    </ViewportContext>
  );
}

type ViewportRender = NonNullable<BaseScrollArea.Viewport.Props['render']>;
type ViewportRenderFunction = Extract<ViewportRender, (...args: never[]) => ReactElement>;
type ViewportRenderProps = Parameters<ViewportRenderFunction>[0];
type ViewportRenderElement = ReactElement<ViewportRenderProps>;

/** `render` as Base UI reads it. */
type ResolvedRender =
  | {readonly type: 'function'; readonly render: ViewportRenderFunction}
  | {readonly type: 'element'; readonly element: ViewportRenderElement};

interface RegionName {
  readonly 'aria-label': string | undefined;
  readonly 'aria-labelledby': string | undefined;
}

// The type React gives a lazy node, as Base UI checks it.
const reactLazy = Symbol.for('react.lazy');

/**
 * A function or an element; none for a falsy `render`, as in Base UI. A Server Component's element
 * arrives wrapped as a lazy node, which `Children.toArray` unwraps, as in Base UI. Only lazy nodes:
 * it rekeys an element, which would remount it when the name comes and goes.
 */
function resolveRender(render: ViewportRender | undefined): ResolvedRender | undefined {
  if (!render) return undefined;
  // The render union is only told apart at runtime; Base UI does the same.
  if (typeof render === 'function') return {type: 'function', render};
  const lazy = '$$typeof' in render && render.$$typeof === reactLazy;
  const element = lazy ? Children.toArray(render)[0] : render;
  if (!isValidElement<ViewportRenderProps>(element)) {
    throw new Error('ScrollArea.Viewport: `render` must be a React element or a function.');
  }
  return {type: 'element', element};
}

/** Renders the Viewport, or your `render`, as a region with `name` while it overflows. */
function renderRegion(
  render: ResolvedRender | undefined,
  name: RegionName,
): ViewportRenderFunction {
  const renderAsRegion: ViewportRenderFunction = (props, state) => {
    const overflowing = state.hasOverflowX || state.hasOverflowY;
    const viewportProps = overflowing ? {...props, role: 'region', ...name} : props;
    if (render === undefined) return <div {...viewportProps} />;
    if (render.type === 'function') return render.render(viewportProps, state);
    // As Base UI renders an element: its own props merge over the Viewport's.
    const {element} = render;
    return cloneElement(element, {...mergeProps(viewportProps, element.props), ref: props.ref});
  };
  // Base UI warns about a component passed as `render` by the function's name.
  if (render?.type === 'function') {
    Object.defineProperty(renderAsRegion, 'name', {value: render.render.name});
  }
  return renderAsRegion;
}

/**
 * A Viewport named with `aria-label` or `aria-labelledby` is a `region` landmark with that name
 * while its content overflows, and has no role or name while it fits. Another `role` keeps its role
 * and name.
 */
export function ScrollAreaViewport({
  ref,
  fade,
  className,
  render,
  role,
  'aria-label': label,
  'aria-labelledby': labelledBy,
  ...props
}: ScrollAreaViewportProps) {
  const {setViewport} = useViewportContext();
  const region = Boolean(label || labelledBy) && (role === undefined || role === 'region');
  const regionRender = region ? resolveRender(render) : undefined;
  // Base UI merges a `render` element's ref only when it renders the element itself.
  const elementRef = regionRender?.type === 'element' ? regionRender.element.props.ref : undefined;
  const mergedRef = useMergedRef(ref, setViewport, elementRef);
  return (
    <BaseScrollArea.Viewport
      {...props}
      {...(region
        ? {render: renderRegion(regionRender, {'aria-label': label, 'aria-labelledby': labelledBy})}
        : {render, role, 'aria-label': label, 'aria-labelledby': labelledBy})}
      ref={mergedRef}
      data-fade={fade ? '' : undefined}
      className={mergeClassName<BaseScrollArea.Viewport.State>(styles.viewport, className)}
    />
  );
}

export function ScrollAreaContent({ref, className, ...props}: ScrollAreaContentProps) {
  return (
    <BaseScrollArea.Content
      {...props}
      ref={ref}
      className={mergeClassName<BaseScrollArea.Content.State>(styles.content, className)}
    />
  );
}

/** Base UI's `data-scrolling` timeout. */
const HIDE_AFTER = 500;
/** The browser may animate a wheel or key scroll: scrolls this soon after (ms) are a person's. */
const WHEEL_INTENT = 250;
const KEY_INTENT = 500;
/** Momentum after a finger lifts (ms). A fixed deadline, so scrolls from code can't extend it. */
const MOMENTUM = 1500;
const SCROLL_KEYS = /^(?:Arrow(?:Up|Down|Left|Right)|Page(?:Up|Down)|Home|End| )$/;

/** Typing scrolls a field to its caret; that isn't a person scrolling. */
function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select'))
  );
}

/**
 * Base UI's `data-scrolling` also marks scrolls from code within 100ms of any keydown, pointer
 * move or wheel (each further scroll restarts that window), and every scroll in touch mode.
 */
function watchReaderScrolling(
  scrollbar: HTMLElement,
  viewport: HTMLElement,
  vertical: boolean,
): () => void {
  const position = () => (vertical ? viewport.scrollTop : viewport.scrollLeft);
  let last = position();
  let intentUntil = 0;
  let touching = false;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  const intend = (ms: number) => {
    intentUntil = Math.max(intentUntil, performance.now() + ms);
  };
  const onScroll = () => {
    const now = position();
    if (now === last) return;
    last = now;
    if (!touching && performance.now() >= intentUntil) return;
    scrollbar.toggleAttribute('data-reader-scrolling', true);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => scrollbar.removeAttribute('data-reader-scrolling'), HIDE_AFTER);
  };
  const onWheel = () => intend(WHEEL_INTENT);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || isEditable(event.target) || !SCROLL_KEYS.test(event.key)) return;
    intend(KEY_INTENT);
  };
  const onTouchStart = () => {
    touching = true;
  };
  const onTouchEnd = (event: TouchEvent) => {
    if (event.touches.length > 0) return;
    touching = false;
    intend(MOMENTUM);
  };
  const passive = {passive: true} as const;
  viewport.addEventListener('scroll', onScroll, passive);
  viewport.addEventListener('wheel', onWheel, passive);
  viewport.addEventListener('keydown', onKeyDown);
  viewport.addEventListener('touchstart', onTouchStart, passive);
  viewport.addEventListener('touchend', onTouchEnd, passive);
  viewport.addEventListener('touchcancel', onTouchEnd, passive);
  return () => {
    viewport.removeEventListener('scroll', onScroll);
    viewport.removeEventListener('wheel', onWheel);
    viewport.removeEventListener('keydown', onKeyDown);
    viewport.removeEventListener('touchstart', onTouchStart);
    viewport.removeEventListener('touchend', onTouchEnd);
    viewport.removeEventListener('touchcancel', onTouchEnd);
    clearTimeout(hideTimer);
    scrollbar.removeAttribute('data-reader-scrolling');
  };
}

/** Renders `data-visibility`, and `data-reader-scrolling` while a person scrolls. */
export function ScrollAreaScrollbar({
  ref,
  visibility = 'always',
  className,
  ...props
}: ScrollAreaScrollbarProps) {
  const {viewport} = useViewportContext();
  const vertical = props.orientation !== 'horizontal';
  // A ref callback, not an effect: Base UI mounts the element only once content overflows.
  const watch = useCallback(
    (scrollbar: HTMLDivElement | null) => {
      if (visibility !== 'scrolling' || scrollbar === null || viewport === null) return;
      return watchReaderScrolling(scrollbar, viewport, vertical);
    },
    [visibility, viewport, vertical],
  );
  const mergedRef = useMergedRef(ref, watch);
  return (
    <BaseScrollArea.Scrollbar
      {...props}
      ref={mergedRef}
      data-visibility={visibility}
      className={mergeClassName<BaseScrollArea.Scrollbar.State>(styles.scrollbar, className)}
    />
  );
}

export function ScrollAreaThumb({ref, className, ...props}: ScrollAreaThumbProps) {
  return (
    <BaseScrollArea.Thumb
      {...props}
      ref={ref}
      className={mergeClassName<BaseScrollArea.Thumb.State>(styles.thumb, className)}
    />
  );
}
