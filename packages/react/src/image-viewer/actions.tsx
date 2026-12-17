import type {Button as BaseButton} from '@base-ui/react/button';
import {Menu as BaseMenu} from '@base-ui/react/menu';
import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {DownloadIcon} from '@earendil-works/elanor-icons-react/download';
import type {MouseEvent} from 'react';

import {announce} from '../announce/announce.ts';
import {CopyButton, type CopyButtonProps} from '../copy-button/copy-button.tsx';
import {IconButton, type IconButtonProps} from '../icon-button/icon-button.tsx';
import {MenuItem, MenuPopup} from '../menu/menu.tsx';
import {useImageViewerContext} from './context.ts';
import {filesOf, save, type DownloadFile, type ImageViewerDownloadFormat} from './download.ts';

import styles from './image-viewer.module.css';

export interface ImageViewerActionsProps extends useRender.ComponentProps<'div'> {}

/**
 * The picture's buttons, at the top end beside Close: `Download`, `CopySource` and buttons of your
 * own, such as an `IconButton`, which get the viewer's look. A group named "Actions" unless you set
 * `aria-label`. Renders a `div`.
 */
export function ImageViewerActions({ref, render, ...props}: ImageViewerActionsProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>(
      {className: `${styles.group} ${styles.actions}`, role: 'group', 'aria-label': 'Actions'},
      props,
    ),
  });
}

export interface ImageViewerDownloadProps extends Omit<
  IconButtonProps,
  'density' | 'hierarchy' | 'children'
> {
  /**
   * What a person can download, in this order: `image`, the file at the picture's `src`; `png`,
   * the picture drawn as a PNG; `source`, its `source`. One shows a button, more a menu of their
   * filenames. Formats the picture doesn't have are left out. Defaults to `['image']`.
   */
  readonly formats?: readonly ImageViewerDownloadFormat[] | undefined;
  /** Announced when a download fails. */
  readonly errorLabel?: string | undefined;
}

const defaultFormats: readonly ImageViewerDownloadFormat[] = ['image'];

/**
 * Downloads the current picture. Named "Download" unless you set `aria-label`. A picture from
 * another origin needs its server to allow CORS: else `image` opens it in a new tab, or fails
 * when the server took so long that the browser no longer lets the click open one, and `png`
 * fails. A failure is announced. Renders an `IconButton`, or nothing when the picture has none
 * of the `formats`.
 */
export function ImageViewerDownload({
  ref,
  formats = defaultFormats,
  errorLabel = 'Could not download. Try again.',
  'aria-label': ariaLabel = 'Download',
  ...props
}: ImageViewerDownloadProps) {
  const title = props.title ?? ariaLabel;
  const {state} = useImageViewerContext('ImageViewer.Download');
  const files = filesOf(state.picture, formats);
  const download = (file: DownloadFile, event: MouseEvent<HTMLElement>) => {
    const from = event.currentTarget;
    save(file).catch(() => announce(errorLabel, from));
  };
  const [only, ...others] = files;
  if (only === undefined) return null;
  if (others.length === 0) {
    return (
      <IconButton
        {...mergeProps<typeof BaseButton>({onClick: (event) => download(only, event)}, props)}
        ref={ref}
        aria-label={ariaLabel}
        title={title}
      >
        <DownloadIcon />
      </IconButton>
    );
  }
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger
        render={
          <IconButton {...props} ref={ref} aria-label={ariaLabel} title={title}>
            <DownloadIcon />
          </IconButton>
        }
      />
      <BaseMenu.Portal>
        <BaseMenu.Positioner align="end" sideOffset={4}>
          <MenuPopup>
            {files.map((file) => (
              <MenuItem key={file.format} onClick={(event) => download(file, event)}>
                {file.filename}
              </MenuItem>
            ))}
          </MenuPopup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

export interface ImageViewerCopySourceProps extends Omit<
  CopyButtonProps,
  'value' | 'data-elanor' | 'data-elanor-copy-link'
> {}

/**
 * Copies the current picture's `source`, such as a diagram's Mermaid code. Named "Copy source"
 * unless you set `aria-label`. Renders a `CopyButton`, or nothing when the picture has no source.
 */
export function ImageViewerCopySource({
  'aria-label': ariaLabel = 'Copy source',
  ...props
}: ImageViewerCopySourceProps) {
  const {state} = useImageViewerContext('ImageViewer.CopySource');
  const {source} = state.picture;
  if (source === undefined) return null;
  return <CopyButton {...props} aria-label={ariaLabel} value={source.text} />;
}
