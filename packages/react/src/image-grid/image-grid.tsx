import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {BrokenImageIcon} from '@earendil-works/elanor-icons-react/broken-image';
import {useLayoutEffect, useRef, useState, type ImgHTMLAttributes, type Ref} from 'react';

import {useMergedRef} from '../utils/refs.ts';
import {ImageGridItemContext, useImageGridItemContext, type ImageGridStatus} from './context.ts';

import styles from './image-grid.module.css';

export interface ImageGridRootProps extends useRender.ComponentProps<'div'> {}

/**
 * A `div` that arranges thumbnails by item count. One picture fills the width. Two or more
 * use two columns. With three, the first spans both rows. The width stops at
 * `semantic.dimension.size.maxWidth.imageGrid`.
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
 * A `button` with `type="button"`. Use `render` for a dialog trigger, a link, or a noninteractive
 * `div`. Set `type="button"` yourself on a custom button. The image's `alt` and overlay text
 * name the item unless you set `aria-label`. Renders `data-image-grid-item` and, after the
 * first image check, `data-status` (`loading`, `loaded`, or `error`).
 */
export function ImageGridItem({ref, render, children, ...props}: ImageGridItemProps) {
  const [status, setStatus] = useState<ImageGridStatus>();
  const element = useRender({
    defaultTagName: 'button',
    render,
    ref,
    state: {status},
    props: {
      ...mergeProps<'button'>(
        {
          // Only on the default element: even `type: undefined` overrides a `render` element's.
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
  return <ImageGridItemContext value={setStatus}>{element}</ImageGridItemContext>;
}

export interface ImageGridImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  readonly ref?: Ref<HTMLImageElement> | undefined;
  /** Describe the picture, or pass an empty string when the Item has an `aria-label`. */
  readonly alt: string;
}

/**
 * An `img` that fills the cell and reports load status to `ImageGrid.Item`. Defaults to
 * `decoding="async"` and `draggable={false}`. Pass `width` and `height` to reserve space.
 * If you change a `picture` source, also change `src`, `srcSet`, or `sizes` to recheck status.
 */
export function ImageGridImage({ref, alt, ...props}: ImageGridImageProps) {
  const setStatus = useImageGridItemContext('ImageGrid.Image');
  const image = useRef<HTMLImageElement>(null);
  const mergedRef = useMergedRef(ref, image);
  const {src, srcSet, sizes, crossOrigin, referrerPolicy} = props;

  // As in Base UI's `Avatar.Image keepMounted`: the `img` may have loaded or failed before
  // hydration, so `complete` decides. A broken or `src`-less `img` is complete with no width.
  useLayoutEffect(() => {
    const element = image.current;
    if (!element) return;
    if (!element.complete) setStatus('loading');
    else setStatus(element.naturalWidth > 0 ? 'loaded' : 'error');
  }, [src, srcSet, sizes, crossOrigin, referrerPolicy, setStatus]);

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
    />
  );
}

export interface ImageGridOverlayProps extends useRender.ComponentProps<'span'> {}

/**
 * Content over the whole cell, centered on `semantic.color.background.scrim`, such as "+2" for the
 * pictures you don't show. Part of the Item's name unless the Item has an `aria-label`. Renders a
 * `span`.
 */
export function ImageGridOverlay({ref, render, ...props}: ImageGridOverlayProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>({className: styles.overlay}, props),
  });
}
