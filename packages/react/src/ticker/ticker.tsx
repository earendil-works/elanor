import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {
  Children,
  isValidElement,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react';

import {announce, announcedWords} from '../announce/announce.ts';
import * as ScrollArea from '../scroll-area/index.ts';
import type {ScrollAreaRootProps} from '../scroll-area/scroll-area.tsx';
import {classes, mergeClassName, resolveClassName} from '../utils/class-names.ts';
import {useMergedRef} from '../utils/refs.ts';
import {
  TickerContext,
  TickerItemsContext,
  useTickerContext,
  useTickerItemsContext,
  type TickerContextValue,
  type TickerValueChangeReason,
} from './context.ts';
import {createDrum, trackTransform, type Drum, type DrumTurnReason} from './gestures.ts';

import styles from './ticker.module.css';

export type {TickerValueChangeReason} from './context.ts';

export interface TickerValueChangeDetails {
  /**
   * `drag`, `wheel` or `keyboard` when a person turned the Ticker; `new-item` when a new item
   * rolled in.
   */
  readonly reason: TickerValueChangeReason;
}

export type TickerItemSemantic = 'neutral' | 'negative';

function subscribeToNothing(): () => void {
  return () => {};
}

type ItemElement = ReactElement<TickerItemProps>;

function itemsOf(children: ReactNode): ItemElement[] {
  return Children.toArray(children).filter((child): child is ItemElement =>
    isValidElement<TickerItemProps>(child),
  );
}

/** The pinned item while it's rendered, else the newest. */
function inFront(values: readonly string[], pinned: string | null): string {
  return pinned !== null && values.includes(pinned) ? pinned : (values.at(-1) ?? '');
}

/** Whether `next` only appends to `previous`. */
function grew(previous: readonly string[], next: readonly string[]): boolean {
  return previous.length <= next.length && previous.every((value, index) => value === next[index]);
}

export interface TickerRootState {
  /** The Root's `active`. */
  readonly active: boolean;
}

export interface TickerRootProps extends useRender.ComponentProps<'div', TickerRootState> {
  /**
   * Whether the newest item is still going on, such as a step an agent runs. Its item breathes
   * while it is. Set it to `false` on the same Ticker when it's over, in the update that renders
   * its last item, such as a summary.
   */
  readonly active?: boolean | undefined;
  /**
   * Whether new items arrive while the person watches. With `false`, such as for history or a
   * conversation opened again, new items take their place at once, without rolling.
   */
  readonly live?: boolean | undefined;
  /**
   * Called when the item in front changes: when a person turns the Ticker, and when a new item
   * rolls in. Not on mount, and not when new items take their place at once.
   */
  readonly onValueChange?: ((value: string, details: TickerValueChangeDetails) => void) | undefined;
}

/**
 * A line whose newest item rolls in from below, such as the step an agent is on, and that a
 * person can turn back. Holds a `Ticker.Line` and, below it, an optional `Ticker.Detail`. Renders
 * a `div` with `data-active`.
 *
 * Ticker announces the newest item's words politely, without a trailing "…": when it mounts
 * active, and when `active` changes. It says nothing when it mounts inactive or while the page hydrates,
 * when only its items change, or when it unmounts. Keep one element, with the same `key`, for a
 * whole run. Don't put it in a live region, such as a `role="log"`.
 */
export function TickerRoot({
  ref = null,
  render,
  active = false,
  live = true,
  onValueChange,
  ...props
}: TickerRootProps) {
  const root = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const firstCommit = useRef(false);
  const [pinned, setPinned] = useState<string | null>(null);
  // All items render once it has been active or reached for, so a finished run's summary can roll
  // in over its steps.
  const [reached, setReached] = useState(active);
  if (active && !reached) setReached(true);
  // True while hydrating (the server snapshot): a page that opens on a running ticker stays silent.
  const hydrating = useSyncExternalStore(
    subscribeToNothing,
    () => false,
    () => true,
  );
  // Not memoized: consumers re-render with the Root anyway; the drum reaches `turn` and `pin`
  // through effect events.
  const context: TickerContextValue = {
    state: {active, live, pinned},
    actions: {
      turn: (value, reason) => {
        setPinned(value);
        onValueChange?.(value, {reason});
      },
      rolled: (value) => onValueChange?.(value, {reason: 'new-item'}),
      pin: setPinned,
    },
    meta: {firstCommit, reached, setReached: () => setReached(true), line},
  };

  useEffect(() => {
    firstCommit.current = true;
    return () => {
      firstCommit.current = false;
    };
  }, []);

  const wasActive = useRef<boolean>(undefined);
  useEffect(() => {
    const previous = wasActive.current;
    wasActive.current = active;
    // Announce only a ticker that mounts active after hydration, or a change of `active`.
    const news = previous === undefined ? active && !hydrating : active !== previous;
    const current = root.current?.querySelector(`.${styles.item}[data-current]`);
    if (!news || !root.current || !current) return;
    const words = announcedWords(current.textContent ?? '');
    announce(words, root.current, 'polite');
  }, [active, hydrating]);

  const element = useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, root],
    state: {active},
    props: mergeProps<'div'>({className: styles.root}, props),
  });
  return <TickerContext value={context}>{element}</TickerContext>;
}

export interface TickerLineState {
  /** The `value` of the item in front. */
  readonly value: string;
  /** The Root's `active`. */
  readonly active: boolean;
  /** Whether there's more than one item to turn to. */
  readonly turnable: boolean;
}

export interface TickerLineProps extends Omit<
  useRender.ComponentProps<'div', TickerLineState>,
  'className'
> {
  /** A class name, or a function of the Line's state that returns one. */
  readonly className?: string | ((state: TickerLineState) => string | undefined) | undefined;
}

let warnedViewport = false;

/**
 * The line a person turns, `semantic.dimension.size.large` tall: by dragging, with the wheel, and
 * with ↑ and ↓ when it has focus. Holds a `Ticker.Viewport` as a direct child, then an optional
 * `Ticker.End`. Renders a `div` with `data-value`, `data-active` and `data-turnable`.
 *
 * A `div` can't take focus, so only a pointer turns it. To make it pressable and focusable,
 * render your `button` with `render`: its state's `value` is the item in front, so your click
 * handler knows which one the person pressed. Where turning back matters, have it open every
 * item, such as your steps view. The line shows a fill under the pointer and while pressed or
 * `aria-expanded`, `semantic.dimension.space.padding.xLarge` past each end: leave that room around
 * it. It drops the click that ends a drag.
 */
export function TickerLine({ref = null, render, className, children, ...props}: TickerLineProps) {
  const {state, meta} = useTickerContext('Ticker.Line');
  // Read from the Viewport's items, so the value and count are right in this render and in the
  // server HTML.
  const viewport = Children.toArray(children).find(
    (child): child is ReactElement<TickerViewportProps> =>
      isValidElement(child) && child.type === TickerViewport,
  );
  const values = viewport ? itemsOf(viewport.props.children).map((item) => item.props.value) : [];
  const lineState = {
    value: inFront(values, state.pinned),
    active: state.active,
    turnable: values.length > 1,
  };

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' || viewport !== undefined || warnedViewport) return;
    if ((meta.line.current?.querySelectorAll(`.${styles.item}`).length ?? 0) < 2) return;
    warnedViewport = true;
    console.warn(
      'Elanor: Ticker.Viewport must be a direct child of Ticker.Line, or the line has no value and does not turn on touch.',
    );
  });

  const reach = meta.reached ? undefined : meta.setReached;
  return useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, meta.line],
    state: lineState,
    props: mergeProps<'div'>(
      {
        className: classes(styles.line, resolveClassName(className, lineState)),
        onPointerEnter: reach,
        onPointerDown: reach,
        onFocus: reach,
        onTouchStart: reach,
        children,
      },
      props,
    ),
  });
}

export interface TickerViewportProps extends useRender.ComponentProps<'span'> {}

/**
 * Shows the item in front; the ones before and after fade out at the line's edges. Holds the
 * `Ticker.Item`s, oldest first: the last is the newest. Must be a direct child of `Ticker.Line`.
 * Renders a `span`.
 *
 * A new item rolls in from below, and two at once roll in slower. It takes its place at once,
 * without rolling, when the Root isn't `live`, the page is hidden, the person prefers reduced
 * motion, or more than two arrive at once. When the newest item's `value` changes, the old one
 * rolls out above the new one and then leaves, so a placeholder such as "Working…" isn't turned
 * back to. A Ticker that hasn't been active renders only its newest item until a person points
 * at, presses or focuses the line.
 */
export function TickerViewport({ref, render, children, ...props}: TickerViewportProps) {
  const {state, actions, meta} = useTickerContext('Ticker.Viewport');
  const items = itemsOf(children);
  const newest = items.at(-1);
  const lazy = !meta.reached;

  // The previous render's newest item and values: when a new value replaces the newest item, the
  // old element rolls out above it with its last words.
  const itemValues = items.map((item) => item.props.value);
  const [seen, setSeen] = useState({newest, values: itemValues});
  const [leaving, setLeaving] = useState<{readonly element: ItemElement; readonly index: number}>();
  // Compare props, not elements: `Children.toArray` returns new element objects each render.
  if (newest?.props !== seen.newest?.props) {
    setSeen({newest, values: itemValues});
    const old = seen.newest;
    const kept = seen.values.slice(0, -1);
    if (
      old &&
      newest?.props.value !== old.props.value &&
      state.live &&
      !lazy &&
      !itemValues.includes(old.props.value) &&
      kept.length < itemValues.length &&
      grew(kept, itemValues)
    ) {
      setLeaving({element: old, index: kept.length});
    }
  }

  const rendered = lazy
    ? items.slice(-1)
    : leaving
      ? [...items.slice(0, leaving.index), leaving.element, ...items.slice(leaving.index)]
      : items;
  const values = rendered.map((item) => item.props.value);
  // While pinned, a replaced item rolling out is still the one in front.
  const front = inFront(values, state.pinned);
  const frontIndex = values.indexOf(front);
  const current = newest?.props.value ?? '';
  const itemsValue = useMemo(() => ({current, front}), [current, front]);
  // The initial position only, also in the server HTML; the drum moves the track after mount.
  const [placed] = useState(() =>
    frontIndex > 0 ? {transform: trackTransform(frontIndex)} : undefined,
  );

  const track = useRef<HTMLSpanElement>(null);
  const drum = useRef<Drum>(null);
  const committed = useRef<readonly string[]>(undefined);
  const turned = useEffectEvent((index: number, reason: DrumTurnReason) => {
    const value = values[index];
    if (value !== undefined) actions.turn(value, reason);
  });
  const pin = useEffectEvent((index: number | null) =>
    actions.pin(index === null ? null : (values[index] ?? null)),
  );
  useLayoutEffect(() => {
    drum.current ??= createDrum({
      track: () => track.current,
      turned,
      pin,
      release: () => pin(null),
      settled: () => setLeaving(undefined),
    });
    const previous = committed.current;
    committed.current = values;
    const rolled = drum.current.update({
      front: frontIndex,
      last: values.length - 1,
      grew: previous === undefined || grew(previous, values),
      live: state.live,
    });
    if (rolled) actions.rolled(front);
  });

  useEffect(() => {
    const element = meta.line.current;
    return element && drum.current ? drum.current.attach(element) : undefined;
  }, [meta.line]);

  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>(
      {
        className: styles.viewport,
        children: (
          <span ref={track} className={styles.track} style={placed}>
            <TickerItemsContext value={itemsValue}>{rendered}</TickerItemsContext>
          </span>
        ),
      },
      props,
    ),
  });
}

export interface TickerItemProps extends useRender.ComponentProps<'span'> {
  /** Identifies the item, unique in its Ticker. `onValueChange` and the Line's state give it. */
  readonly value: string;
  /** `negative` colors the item `semantic.color.text.negative`, such as a failed step. */
  readonly semantic?: TickerItemSemantic | undefined;
}

/**
 * One item: an optional icon, then its words, on one line that ends in an ellipsis. The newest
 * gets `data-current` and breathes while the Root is `active`, unless it's `negative`. Screen
 * readers read only the item in front, as the line's name. Renders a `span` with `data-semantic`.
 */
export function TickerItem({ref, render, value, semantic = 'neutral', ...props}: TickerItemProps) {
  const items = useTickerItemsContext();
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    state: {semantic, current: value === items.current},
    props: mergeProps<'span'>(
      {className: styles.item, ...(value !== items.front && {'aria-hidden': true as const})},
      props,
    ),
  });
}

export interface TickerEndProps extends useRender.ComponentProps<'span'> {}

/**
 * Small things at the line's end, such as the time a run took and a chevron, in the secondary
 * color and with tabular figures. Ticker doesn't format time: write it here, and hide it from
 * screen readers with `aria-hidden` when the item names the line. Renders a `span`.
 */
export function TickerEnd({ref, render, ...props}: TickerEndProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>({className: styles.end}, props),
  });
}

export interface TickerDetailProps extends Omit<ScrollAreaRootProps, 'children'> {
  /** The text, such as a thought. Ticker keeps its line breaks and breaks long words anywhere. */
  readonly children?: ReactNode;
}

/**
 * A few lines below the line about what goes on, such as an agent's newest thought. Grows a line
 * at a time up to five, then scrolls, its last line fading while there's more. Hidden from screen
 * readers. Fades in when it appears after the Ticker mounted. Renders a
 * [ScrollArea](/components/scroll-area/).
 */
export function TickerDetail({ref, className, children, ...props}: TickerDetailProps) {
  const {meta} = useTickerContext('Ticker.Detail');
  const root = useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRef(ref, root);
  useLayoutEffect(() => {
    if (meta.firstCommit.current) root.current?.setAttribute('data-entering', '');
  }, [meta.firstCommit]);
  return (
    <ScrollArea.Root
      {...props}
      ref={mergedRef}
      aria-hidden
      className={mergeClassName(styles.detail, className)}
    >
      <ScrollArea.Viewport tabIndex={-1} className={styles.detailViewport}>
        <ScrollArea.Content className={styles.detailContent}>{children}</ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar visibility="scrolling">
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  );
}
