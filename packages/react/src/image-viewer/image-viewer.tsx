import type {Button as BaseButton} from '@base-ui/react/button';
import {Dialog as BaseDialog} from '@base-ui/react/dialog';
import type {DialogRootChangeEventReason} from '@base-ui/react/dialog';
import {mergeProps} from '@base-ui/react/merge-props';
import type {BaseUIChangeEventDetails} from '@base-ui/react/types';
import {useRender} from '@base-ui/react/use-render';
import {BrokenImageIcon} from '@earendil-works/elanor-icons-react/broken-image';
import {ChevronLeftIcon} from '@earendil-works/elanor-icons-react/chevron-left';
import {ChevronRightIcon} from '@earendil-works/elanor-icons-react/chevron-right';
import {CloseIcon} from '@earendil-works/elanor-icons-react/close';
import {
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react';
import {flushSync} from 'react-dom';

import {announce} from '../announce/announce.ts';
import {IconButton, type IconButtonProps} from '../icon-button/icon-button.tsx';
import {createChangeEventDetails} from '../utils/change-event-details.ts';
import {mergeClassName} from '../utils/class-names.ts';
import {useMergedRef} from '../utils/refs.ts';
import {
  ImageViewerContext,
  ImageViewerPopupContext,
  ImageViewerZoomContext,
  useImageViewerContext,
  useImageViewerPopupContext,
  type ImageViewerContextValue,
  type ImageViewerPopupContextValue,
  type ImageViewerStepReason,
  type ImageViewerZoomContextValue,
  type Placeholder,
} from './context.ts';
import {aim, focusable, landing, placeholderOf} from './flight.ts';
import {attachGestures, type Gestures, type ZoomLevel} from './gestures.ts';
import {
  connect,
  stateOf,
  type ImageViewerHandle,
  type ImageViewerItem,
  type RootLink,
} from './handle.ts';
import type {ImageViewerZoomOption} from './zoom.ts';

import styles from './image-viewer.module.css';

/** Base UI Dialog's reasons, plus `swipe` for a vertical swipe. */
export type ImageViewerRootChangeEventReason = DialogRootChangeEventReason | 'swipe';
export type ImageViewerRootChangeEventDetails =
  BaseUIChangeEventDetails<ImageViewerRootChangeEventReason>;

/**
 * `swipe` (touch), `keyboard` (arrow keys), `increment-press` (Next), `decrement-press`
 * (Previous), `trigger-press` (a Trigger opened it), `imperative-action` (the handle's `open()`),
 * `none` (Root clamped your `index`).
 */
export type ImageViewerRootIndexChangeEventReason =
  | ImageViewerStepReason
  | 'trigger-press'
  | 'imperative-action'
  | 'none';
export type ImageViewerRootIndexChangeEventDetails =
  BaseUIChangeEventDetails<ImageViewerRootIndexChangeEventReason>;

const wrap = (position: number, count: number) => ((position % count) + count) % count;

const clampIndex = (index: number, count: number) =>
  Math.min(count - 1, Math.max(0, Math.trunc(index) || 0));

interface Opened {
  readonly pictures: readonly ImageViewerItem[];
  readonly origin: Element | null;
  readonly placeholder: Placeholder | undefined;
}

export interface ImageViewerRootProps<Item extends ImageViewerItem = ImageViewerItem> {
  /** From `ImageViewer.createHandle()`. Triggers and your code open the viewer through it. */
  readonly handle: ImageViewerHandle<Item>;
  /**
   * Controls whether the viewer is open. Supply pictures through a trigger or `handle.open()`.
   */
  readonly open?: boolean | undefined;
  /** Called when a trigger, your code, or a person requests a change to `open`. */
  readonly onOpenChange?:
    | ((open: boolean, details: ImageViewerRootChangeEventDetails) => void)
    | undefined;
  /** Zero-based index of the current picture. Root clamps it to the available range. */
  readonly index?: number | undefined;
  /**
   * Reports the initial index, each requested step, and corrections to an out-of-range `index`.
   * Call `eventDetails.cancel()` to prevent a step.
   */
  readonly onIndexChange?:
    | ((index: number, eventDetails: ImageViewerRootIndexChangeEventDetails) => void)
    | undefined;
  /**
   * Return a focus target for when both the current thumbnail and opener are gone.
   * Return `null` to let Base UI choose.
   */
  readonly finalFocus?: (() => HTMLElement | null) | undefined;
  readonly children?: ReactNode;
}

/**
 * Tracks the pictures, current index, and open state. Render one `Root` outside the list
 * with a `Popup` inside. Renders no element and does not change browser history.
 */
export function ImageViewerRoot<Item extends ImageViewerItem>({
  handle,
  open: openProp,
  onOpenChange,
  index: indexProp,
  onIndexChange,
  finalFocus,
  children,
}: ImageViewerRootProps<Item>) {
  const [ownOpen, setOwnOpen] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  // Not wrapped to the count, so the slots keep their keys when stepping round the end.
  const [position, setPosition] = useState(0);
  const pictures = opened?.pictures ?? [];
  const count = pictures.length;
  if (indexProp !== undefined && count > 0) {
    // The nearest position that shows `index`, so the slots keep their keys.
    const want = clampIndex(indexProp, count);
    const ahead = wrap(want - wrap(position, count), count);
    if (ahead !== 0) setPosition(position + (ahead > count / 2 ? ahead - count : ahead));
  }
  const index = count > 0 ? wrap(position, count) : 0;
  const picture = pictures[index];
  const open = (openProp ?? ownOpen) && picture !== undefined;

  const surface = useRef<HTMLDivElement>(null);

  const change = (next: boolean, details: ImageViewerRootChangeEventDetails) => {
    // On touch the picture's menu doesn't take focus, so its Escape reaches the dialog too.
    if (details.reason === 'escape-key' && surface.current?.hasAttribute('data-popup-open')) {
      return;
    }
    onOpenChange?.(next, details);
    if (!details.isCanceled && openProp === undefined) setOwnOpen(next);
  };

  // Rewired after each render, so the handle reaches the current props.
  useLayoutEffect(() => {
    const link: RootLink = {
      isOpen: open,
      open: (payload, origin, reason, event) => {
        if (payload.pictures.length === 0) return;
        // A cancelled open must change nothing.
        const details = createChangeEventDetails(reason, event, origin ?? undefined);
        change(true, details);
        if (details.isCanceled) return;
        const at = clampIndex(payload.index, payload.pictures.length);
        const src = placeholderOf(origin);
        setOpened({
          pictures: payload.pictures,
          origin,
          placeholder: src === undefined ? undefined : {position: at, src},
        });
        setPosition(at);
        onIndexChange?.(at, createChangeEventDetails(reason, event, origin ?? undefined));
      },
      close: () => change(false, createChangeEventDetails('imperative-action', undefined)),
    };
    return connect(handle, link);
  });

  // Tell the app which picture an out-of-range `index` shows.
  const reportClamped = useEffectEvent((clamped: number) =>
    onIndexChange?.(clamped, createChangeEventDetails('none', undefined)),
  );
  useLayoutEffect(() => {
    if (!open || indexProp === undefined || count === 0) return;
    const clamped = clampIndex(indexProp, count);
    if (clamped !== indexProp) reportClamped(clamped);
  }, [indexProp, count, open]);

  const value: ImageViewerContextValue | null =
    picture === undefined || opened === null
      ? null
      : {
          state: {open, pictures, picture, index, count, position, placeholder: opened.placeholder},
          actions: {
            step: (direction, reason, event) => {
              const details = createChangeEventDetails(reason, event);
              onIndexChange?.(wrap(position + direction, count), details);
              if (details.isCanceled) return false;
              setPosition(position + direction);
              return true;
            },
            close: (reason, event) => change(false, createChangeEventDetails(reason, event)),
          },
          meta: {
            origin: opened.origin,
            landing: () =>
              landing(stateOf(handle).thumbnails.get(picture)) ?? landing(opened.origin),
            focusTarget: () =>
              focusable(stateOf(handle).thumbnails.get(picture)) ??
              focusable(opened.origin) ??
              finalFocus?.() ??
              null,
            surface,
          },
        };

  return (
    <ImageViewerContext value={value}>
      <BaseDialog.Root
        open={open}
        onOpenChange={change}
        // Don't keep the opener, which may be an unmounted row, after closing.
        onOpenChangeComplete={(isOpen) => {
          if (!isOpen) setOpened((last) => last && {...last, origin: null});
        }}
      >
        {children}
      </BaseDialog.Root>
    </ImageViewerContext>
  );
}

export interface ImageViewerTriggerProps<
  Item extends ImageViewerItem = ImageViewerItem,
> extends useRender.ComponentProps<'button'> {
  /** The handle of the Root to open. */
  readonly handle: ImageViewerHandle<Item>;
  /** All pictures to browse, including those without visible thumbnails. */
  readonly pictures: readonly Item[];
  /** Zero-based index of the picture to show first. */
  readonly index: number;
}

/**
 * Opens `pictures[index]` and registers the thumbnail for the closing animation and focus return.
 * Pass it to `ImageGrid.Item` as `render`. Renders a `button` with `type="button"` and
 * `aria-haspopup="dialog"`.
 */
export function ImageViewerTrigger<Item extends ImageViewerItem>({
  ref = null,
  render,
  handle,
  pictures,
  index,
  ...props
}: ImageViewerTriggerProps<Item>) {
  const picture = pictures[index];
  const register = useCallback(
    (element: HTMLButtonElement | null) => {
      if (!element || picture === undefined) return undefined;
      const {thumbnails} = stateOf(handle);
      thumbnails.set(picture, element);
      return () => {
        // Another Trigger of the same picture may have taken over.
        if (thumbnails.get(picture) === element) thumbnails.delete(picture);
      };
    },
    [handle, picture],
  );
  return useRender({
    defaultTagName: 'button',
    render,
    ref: [ref, register],
    props: mergeProps<'button'>(
      {
        // Only on the default element: even `type: undefined` overrides a `render` element's.
        ...(render === undefined && {type: 'button' as const}),
        'aria-haspopup': 'dialog',
        onClick: (event) =>
          stateOf(handle).root?.open(
            {pictures, index},
            event.currentTarget,
            'trigger-press',
            event.nativeEvent,
          ),
      },
      props,
    ),
  });
}

export interface ImageViewerPopupProps extends Omit<BaseDialog.Popup.Props, 'finalFocus'> {
  /**
   * Formats the position, such as "Image 2 of 5", from a zero-based index and count.
   * Starts each announcement and names the dialog when `alt` is empty.
   */
  readonly label?: ((index: number, count: number) => string) | undefined;
  /**
   * Defaults to `"off"` for touch gestures only. Pass `{}` for mouse, trackpad, keyboard, and
   * button zoom. Set `max` as a multiple of the fitted size.
   */
  readonly zoom?: ImageViewerZoomOption | undefined;
}

const defaultLabel = (index: number, count: number) => `Image ${index + 1} of ${count}`;

const FIT: ZoomLevel = {scale: 1, min: 1, max: 1};

/** Whether keys there type, as in a field of yours: they're then the field's, not the viewer's. */
const editable = (target: EventTarget) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches('input, textarea, select'));

/** = is + without Shift. */
const zoomKeys = new Map<string, 'in' | 'out' | 'fit'>([
  ['+', 'in'],
  ['=', 'in'],
  ['-', 'out'],
  ['0', 'fit'],
]);

const panKeys = new Map<string, readonly [-1 | 0 | 1, -1 | 0 | 1]>([
  ['ArrowLeft', [-1, 0]],
  ['ArrowRight', [1, 0]],
  ['ArrowUp', [0, -1]],
  ['ArrowDown', [0, 1]],
]);

/**
 * Full-screen modal dialog for `Picture` and the controls. Uses `alt` or `label` as its name.
 * Focus starts on `Close` unless you pass `initialFocus`. Escape closes the viewer. Arrow keys
 * change pictures or pan a zoomed picture. Renders a `div`.
 */
export function ImageViewerPopup({
  ref,
  label = defaultLabel,
  zoom = 'off',
  initialFocus,
  className,
  onKeyDown,
  children,
  ...props
}: ImageViewerPopupProps) {
  const viewer = use(ImageViewerContext);
  const popup = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const popupRef = useMergedRef(ref, popup);
  const zoomOption = useRef(zoom);
  useLayoutEffect(() => {
    zoomOption.current = zoom;
  });
  const gestures = useRef<Gestures>(undefined);
  const close = useRef<HTMLButtonElement>(null);
  // Only a settled zoom: no render per frame of a pinch or a wheel.
  const [level, setLevel] = useState(FIT);
  // Each frame's zoom, for ZoomLevel, outside React.
  const [frames] = useState(() => {
    const listeners = new Set<(scale: number) => void>();
    return {
      drew: (scale: number) => {
        for (const listener of listeners) listener(scale);
      },
      subscribe: (listener: (scale: number) => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    };
  });
  const [elements] = useState((): ImageViewerPopupContextValue => ({
    popup: () => popup.current,
    backdrop: () => backdrop.current,
    zoomOption: () => zoomOption.current,
    close,
    connect: (attached) => {
      gestures.current = attached;
      return () => {
        if (gestures.current === attached) gestures.current = undefined;
      };
    },
    settled: (next) =>
      setLevel((last) =>
        last.scale === next.scale && last.min === next.min && last.max === next.max ? last : next,
      ),
    drew: frames.drew,
  }));
  // Undefined while closed, so opening and closing aren't announced as steps.
  const shown = useRef<number>(undefined);
  useEffect(() => {
    const previous = shown.current;
    shown.current = viewer?.state.open ? viewer.state.index : undefined;
    const element = popup.current;
    if (!viewer?.state.open || previous === undefined || previous === viewer.state.index) return;
    if (!element) return;
    const {state} = viewer;
    const place = label(state.index, state.count);
    announce(state.picture.alt ? `${place}, ${state.picture.alt}` : place, element);
  });
  const zoomOn = zoom !== 'off';
  // Its parts render only when the settled zoom changes, not when the Popup does.
  const zoomContext = useMemo(
    (): ImageViewerZoomContextValue | null =>
      zoomOn
        ? {
            state: level,
            actions: {zoom: (to) => gestures.current?.zoom(to)},
            meta: {subscribe: frames.subscribe},
          }
        : null,
    [zoomOn, level, frames],
  );
  if (!viewer) return null;
  const {state, actions, meta} = viewer;
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop ref={backdrop} className={styles.backdrop} />
      <BaseDialog.Popup
        aria-label={state.picture.alt || label(state.index, state.count)}
        {...props}
        ref={popupRef}
        className={mergeClassName<BaseDialog.Popup.State>(
          zoom === 'off' ? styles.popup : `${styles.popup} ${styles.zoomable}`,
          className,
        )}
        // Close, also when Actions come before it; else Base UI's first tabbable element.
        initialFocus={initialFocus ?? (() => close.current ?? true)}
        finalFocus={() => meta.focusTarget() ?? true}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          // React bubbles keys from a portaled menu through here.
          const inside = event.target instanceof Node && event.currentTarget.contains(event.target);
          // Keys typed in a field of yours are the field's.
          if (!inside || editable(event.target)) return;
          if (zoom !== 'off' && !event.altKey && !event.ctrlKey && !event.metaKey) {
            const to = zoomKeys.get(event.key);
            const pan = panKeys.get(event.key);
            if (to) gestures.current?.zoom(to);
            if (to || (pan && gestures.current?.pan(...pan))) {
              event.preventDefault();
              return;
            }
          }
          if (state.count < 2) return;
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
          actions.step(
            (event.key === 'ArrowRight') !== rtl ? 1 : -1,
            'keyboard',
            event.nativeEvent,
          );
        }}
      >
        <ImageViewerPopupContext value={elements}>
          <ImageViewerZoomContext value={zoomContext}>{children}</ImageViewerZoomContext>
        </ImageViewerPopupContext>
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  );
}

export interface ImageViewerPictureProps<
  Item extends ImageViewerItem = ImageViewerItem,
> extends Omit<useRender.ComponentProps<'div'>, 'children'> {
  /**
   * Renders the current item and its neighbors. Fill the box sized by `width` and `height`.
   * Set `alt` to name the drawing. Return `undefined` or `null` for the default `img`.
   */
  readonly renderItem?: ((item: Item) => ReactNode) | undefined;
}

/**
 * Fits the current picture without enlarging it. Handles swipes, zoom, and clicks outside the
 * picture. Renders a `div` with `data-zoomed` while zoomed. Each image or custom drawing has
 * `data-image-viewer-picture`. For a context menu, pass this part to `ContextMenu.Trigger`
 * as `render` so a long press leaves the picture in place and Escape closes only the menu.
 */
export function ImageViewerPicture<Item extends ImageViewerItem>({
  ref = null,
  render,
  renderItem,
  ...props
}: ImageViewerPictureProps<Item>) {
  const {state, actions, meta} = useImageViewerContext('ImageViewer.Picture');
  const {popup, backdrop, zoomOption, connect, settled, drew} =
    useImageViewerPopupContext('ImageViewer.Picture');
  const {surface} = meta;
  const track = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const zoom = useRef<HTMLDivElement>(null);
  const flight = useRef<HTMLDivElement>(null);
  const gestures = useRef<Gestures>(undefined);
  const count = useEffectEvent(() => state.count);
  const ownWidth = useEffectEvent(() => state.picture.width);
  // Synchronous, as the gestures require.
  const step = useEffectEvent((direction: 1 | -1, event: PointerEvent) => {
    let stepped = false;
    flushSync(() => {
      stepped = actions.step(direction, 'swipe', event);
    });
    return stepped;
  });
  const close = useEffectEvent(actions.close);

  useLayoutEffect(() => {
    const element = surface.current;
    if (!element) return undefined;
    const attached = attachGestures(element, {
      track: () => track.current,
      zoom: () => zoom.current,
      box: () => flight.current,
      backdrop,
      popup,
      count,
      step,
      close,
      zoomOption,
      ownWidth,
      settled,
      drew,
    });
    gestures.current = attached;
    const disconnect = connect(attached);
    return () => {
      disconnect();
      attached.detach();
    };
  }, [backdrop, popup, surface, zoomOption, connect, settled, drew]);

  useLayoutEffect(() => gestures.current?.reset(), [state.position]);

  // Opens from the opener; closes into the current picture's thumbnail.
  const aimFlight = useEffectEvent((open: boolean) => {
    if (!slot.current || !flight.current) return;
    if (open) {
      aim(slot.current, flight.current, landing(meta.origin));
      return;
    }
    aim(slot.current, flight.current, meta.landing());
    // Let the stage fade out from where a swipe down left it.
    const stage = backdrop();
    stage?.style.removeProperty('opacity');
    stage?.removeAttribute('data-dragging');
  });
  useLayoutEffect(() => aimFlight(state.open), [state.open]);

  const offsets = state.count > 1 ? [-1, 0, 1] : [0];
  return useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, surface],
    props: mergeProps<'div'>(
      {
        className: styles.picture,
        children: (
          <div ref={track} className={styles.track}>
            {offsets.map((offset) => {
              const position = state.position + offset;
              const picture = state.pictures[wrap(position, state.count)];
              if (picture === undefined) return null;
              const current = offset === 0;
              const placeholder =
                state.placeholder?.position === position ? state.placeholder.src : undefined;
              return (
                <Slot
                  // With `src`, so a new picture at the same position starts with a fresh status.
                  key={`${position} ${picture.src}`}
                  picture={picture}
                  // SAFETY: Root only holds pictures passed to its handle's `open`, which are
                  // `Item`s; context can't carry the type parameter.
                  drawn={renderItem?.(picture as Item) ?? undefined}
                  offset={offset}
                  placeholder={placeholder}
                  slotRef={current ? slot : undefined}
                  zoomRef={current ? zoom : undefined}
                  flightRef={current ? flight : undefined}
                />
              );
            })}
          </div>
        ),
      },
      props,
    ),
  });
}

type SlotStatus = 'loading' | 'loaded' | 'error';

interface SlotProps {
  readonly picture: ImageViewerItem;
  /** What `renderItem` drew in place of the `img`. */
  readonly drawn: ReactNode;
  /** -1 before the current picture, 0 for it, 1 after it. */
  readonly offset: number;
  readonly placeholder: string | undefined;
  readonly slotRef: Ref<HTMLDivElement> | undefined;
  readonly zoomRef: Ref<HTMLDivElement> | undefined;
  readonly flightRef: Ref<HTMLDivElement> | undefined;
}

/** The zoom layer wraps the flight's box, so the flight's clip scales with the zoom. */
function Slot({picture, drawn, offset, placeholder, slotRef, zoomRef, flightRef}: SlotProps) {
  const [status, setStatus] = useState<SlotStatus>(drawn === undefined ? 'loading' : 'loaded');
  const current = offset === 0;
  const slotStyle: CSSProperties & {'--image-viewer-offset': number} = {
    '--image-viewer-offset': offset,
  };
  const boxStyle: CSSProperties & {
    '--image-viewer-width': number;
    '--image-viewer-height': number;
  } = {'--image-viewer-width': picture.width, '--image-viewer-height': picture.height};
  return (
    <div
      ref={slotRef}
      className={styles.slot}
      style={slotStyle}
      data-current={current ? '' : undefined}
      data-status={status}
      inert={!current}
    >
      {status === 'error' ? <BrokenImageIcon className={styles.broken} /> : null}
      <div ref={zoomRef} className={styles.zoom}>
        <div ref={flightRef} className={styles.flight} style={boxStyle}>
          {placeholder === undefined || drawn !== undefined ? null : (
            <img
              className={styles.placeholder}
              src={placeholder}
              alt=""
              draggable={false}
              data-image-viewer-picture=""
            />
          )}
          {drawn === undefined ? (
            <img
              className={styles.image}
              src={picture.src}
              srcSet={picture.srcSet}
              sizes={picture.sizes}
              width={picture.width}
              height={picture.height}
              alt={picture.alt}
              draggable={false}
              decoding="async"
              fetchPriority={current ? 'high' : 'low'}
              data-image-viewer-picture=""
              // Shown only once decoded, never half-decoded over the placeholder.
              onLoad={(event) => {
                void event.currentTarget
                  .decode()
                  .catch(() => undefined)
                  .then(() => setStatus('loaded'));
              }}
              onError={() => setStatus('error')}
            />
          ) : (
            <div
              className={styles.drawn}
              role={picture.alt ? 'img' : undefined}
              aria-label={picture.alt || undefined}
              data-image-viewer-picture=""
            >
              {drawn}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface ImageViewerCountProps extends Omit<useRender.ComponentProps<'span'>, 'children'> {
  /** Formats a zero-based index and count as a position, such as "2 of 5". */
  readonly children?: ((index: number, count: number) => ReactNode) | undefined;
}

const defaultCount = (index: number, count: number) => `${index + 1} of ${count}`;

/** The current picture's place, such as "2 of 5". Renders a `span`, or nothing with one picture. */
export function ImageViewerCount({
  ref,
  render,
  children = defaultCount,
  ...props
}: ImageViewerCountProps) {
  const {state} = useImageViewerContext('ImageViewer.Count');
  const element = useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>(
      {className: styles.count, children: children(state.index, state.count)},
      props,
    ),
  });
  return state.count > 1 ? element : null;
}

export interface ImageViewerCloseProps extends Omit<BaseDialog.Close.Props, 'render'> {}

/** Closes the viewer. Named "Close" unless you set `aria-label`. Renders an `IconButton`. */
export function ImageViewerClose({
  ref,
  className,
  children,
  'aria-label': ariaLabel = 'Close',
  ...props
}: ImageViewerCloseProps) {
  const closeRef = useMergedRef(ref, use(ImageViewerPopupContext)?.close);
  return (
    <BaseDialog.Close
      {...props}
      ref={closeRef}
      aria-label={ariaLabel}
      className={mergeClassName<BaseDialog.Close.State>(
        `${styles.control} ${styles.close}`,
        className,
      )}
      render={<IconButton />}
    >
      {children ?? <CloseIcon />}
    </BaseDialog.Close>
  );
}

export interface ImageViewerStepProps extends Omit<IconButtonProps, 'density' | 'hierarchy'> {}

interface StepProps extends ImageViewerStepProps {
  readonly direction: 1 | -1;
}

function Step({direction, ref, className, children, ...props}: StepProps) {
  const {state, actions} = useImageViewerContext(
    direction === 1 ? 'ImageViewer.Next' : 'ImageViewer.Previous',
  );
  if (state.count < 2) return null;
  return (
    <IconButton
      {...mergeProps<typeof BaseButton>(
        {
          onClick: (event) =>
            actions.step(
              direction,
              direction === 1 ? 'increment-press' : 'decrement-press',
              event.nativeEvent,
            ),
        },
        props,
      )}
      ref={ref}
      data-direction={direction === 1 ? 'next' : 'previous'}
      className={mergeClassName<BaseButton.State>(`${styles.control} ${styles.step}`, className)}
    >
      {children ?? (direction === 1 ? <ChevronRightIcon /> : <ChevronLeftIcon />)}
    </IconButton>
  );
}

/**
 * Shows the previous picture, wrapping at the start. Named "Previous image" unless you set
 * `aria-label`. Visually hidden on touch screens, shown while focused from a keyboard. Renders
 * an `IconButton`, or nothing with one picture.
 */
export function ImageViewerPrevious({
  'aria-label': ariaLabel = 'Previous image',
  ...props
}: ImageViewerStepProps) {
  return <Step {...props} aria-label={ariaLabel} direction={-1} />;
}

/**
 * Shows the next picture, wrapping at the end. Named "Next image" unless you set `aria-label`.
 * Visually hidden on touch screens, shown while focused from a keyboard. Renders an
 * `IconButton`, or nothing with one picture.
 */
export function ImageViewerNext({
  'aria-label': ariaLabel = 'Next image',
  ...props
}: ImageViewerStepProps) {
  return <Step {...props} aria-label={ariaLabel} direction={1} />;
}

/** What `usePicture()` returns. */
export interface ImageViewerCurrent<Item extends ImageViewerItem = ImageViewerItem> {
  /** The picture shown. */
  readonly picture: Item;
  /** Its index in the pictures. */
  readonly index: number;
  /** How many pictures there are. */
  readonly count: number;
}

/**
 * Returns the current `picture`, `index`, and `count` inside `Popup`. Use the same `Item`
 * type as the handle to access your own fields.
 */
export function usePicture<
  Item extends ImageViewerItem = ImageViewerItem,
>(): ImageViewerCurrent<Item> {
  const {state} = useImageViewerContext('ImageViewer.usePicture');
  // SAFETY: Root only holds pictures passed to its handle's `open`, which are `Item`s; context
  // can't carry the type parameter.
  return {picture: state.picture as Item, index: state.index, count: state.count};
}
