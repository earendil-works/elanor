import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {BrokenImageIcon} from '@earendil-works/elanor-icons-react';
import {useLayoutEffect, useMemo, useRef, useState, type ImgHTMLAttributes, type Ref} from 'react';

import {useMergedRef} from '../utils/refs.ts';
import {
  ImageGridItemContext,
  useImageGridItemContext,
  type ImageGridItemContextValue,
  type ImageGridStatus,
} from './context.ts';

import styles from './image-grid.module.css';

export interface ImageGridRootProps extends useRender.ComponentProps<'div'> {}

/**
 * The frame of the thumbnails, in two columns: `semantic.dimension.size.maxWidth.imageGrid` wide,
 * or as wide as a narrower container. It lays out its Items by how many
 * there are: one at its own shape, two side by side, three with the first two rows tall, more in
 * rows of two. Renders a `div`.
 */
export function ImageGridRoot({ref, render, ...props}: ImageGridRootProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.root}, props),
  });
}

export interface ImageGridItemState {
  /** The status its Image reported; `undefined` on the server and without an Image. */
  readonly status: ImageGridStatus | undefined;
}

export interface ImageGridItemProps extends useRender.ComponentProps<
  'button',
  ImageGridItemState
> {}

const brokenIcon = <BrokenImageIcon className={styles.broken} />;

/**
 * One cell, with an `ImageGrid.Image` and an optional `ImageGrid.Overlay`. Renders a
 * `button` with `type="button"`; use `render` for a dialog trigger, an `a` with an `href`, or a
 * `div` when there's nothing to press. A `render` element gets no `type`: set `type="button"` on
 * your own `button`. Only a button, a link or `role="button"` shows the shade
 * on hover and press. It's named by its content, the Image's `alt` and the Overlay's text, unless you set
 * `aria-label`. Renders `data-image-grid-item`, which a shared menu can look for, and
 * `data-status` (`loading`, `loaded` or `error`) once its Image reports.
 */
export function ImageGridItem({ref, render, children, ...props}: ImageGridItemProps) {
  const [status, setStatus] = useState<ImageGridStatus>();
  const context = useMemo<ImageGridItemContextValue>(
    () => ({state: {status}, actions: {setStatus}}),
    [status],
  );
  const element = useRender({
    defaultTagName: 'button',
    render,
    ref,
    state: {status},
    props: {
      ...mergeProps<'button'>(
        {
          // Only on the default element: a `type` key, even `undefined`, would override the one
          // a `render` element sets, such as a dialog trigger's.
          ...(render === undefined && {type: 'button' as const}),
          className: styles.item,
          children: (
            <>
              {status === 'error' ? brokenIcon : null}
              {children}
            </>
          ),
        },
        props,
      ),
      'data-image-grid-item': '',
    },
  });
  return <ImageGridItemContext value={context}>{element}</ImageGridItemContext>;
}

export interface ImageGridImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  readonly ref?: Ref<HTMLImageElement> | undefined;
  /** Describe the picture, or pass an empty string when the Item has an `aria-label`. */
  readonly alt: string;
}

/**
 * The picture, cropped to fill its cell. Renders an `img` with `data-status`, and reports to its
 * Item whether the picture is loading, loaded or failed. It decodes off the main thread and isn't
 * draggable unless you pass `decoding` or `draggable`. Pass `width` and `height`: one picture
 * takes its shape from them before it loads.
 */
export function ImageGridImage({ref, alt, ...props}: ImageGridImageProps) {
  const {state, actions} = useImageGridItemContext('ImageGrid.Image');
  const {setStatus} = actions;
  const image = useRef<HTMLImageElement>(null);
  const mergedRef = useMergedRef(ref, image);
  const {src, srcSet, sizes, crossOrigin, referrerPolicy} = props;

  // After Base UI's `Avatar.Image keepMounted`: the server renders the real `img`, which may have
  // loaded or failed before hydration, so its `complete` decides. A broken picture is complete too,
  // without a width. Without `src`, the `img` is complete at once: an error.
  useLayoutEffect(() => {
    const element = image.current;
    if (!element) return;
    if (!element.complete) setStatus('loading');
    else setStatus(element.naturalWidth > 0 ? 'loaded' : 'error');
  }, [src, srcSet, sizes, crossOrigin, referrerPolicy, setStatus]);

  // An Item without its Image has no status, as on the server.
  useLayoutEffect(() => () => setStatus(undefined), [setStatus]);

  return (
    <img
      {...mergeProps<'img'>(
        {
          className: styles.image,
          decoding: 'async',
          draggable: false,
          onLoad: () => setStatus('loaded'),
          onError: () => setStatus('error'),
        },
        props,
      )}
      ref={mergedRef}
      alt={alt}
      data-status={state.status}
    />
  );
}

export interface ImageGridOverlayProps extends useRender.ComponentProps<'span'> {}

/**
 * Content over the whole cell, centered on `semantic.color.background.scrim`, such as "+2" for
 * pictures your code doesn't show. It's part of the Item's name unless the Item has an
 * `aria-label`. Renders a `span`.
 */
export function ImageGridOverlay({ref, render, ...props}: ImageGridOverlayProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>({className: styles.overlay}, props),
  });
}
