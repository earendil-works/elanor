import {ImageIcon} from '@earendil-works/elanor-icons-react';
import {FileCard, ImageViewer, type ImageViewerItem} from '@earendil-works/elanor-react';
import {useRef} from 'react';

import styles from './file-card.module.css';

// One viewer for the whole conversation.
const viewer = ImageViewer.createHandle();

/** Demo only: a screenshot drawn as a data URL. Use your file's URL. */
const screenshot: ImageViewerItem = {
  src: `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="450"><rect width="1800" height="450" fill="#8fa9d6"/><rect x="140" y="60" width="900" height="56" rx="14" fill="#ffffff" opacity=".75"/><rect x="140" y="160" width="1520" height="230" rx="22" fill="#ffffff" opacity=".35"/></svg>',
  )}`,
  width: 1800,
  height: 450,
  alt: 'The settings page after the change',
};
const pictures = [screenshot];

export default function FileCardViewer() {
  const thumbnail = useRef<HTMLButtonElement>(null);
  return (
    <>
      <FileCard.Root>
        <FileCard.Icon>
          <ImageIcon />
        </FileCard.Icon>
        <FileCard.Title
          render={
            <button
              type="button"
              aria-haspopup="dialog"
              // The picture grows from the thumbnail, and the focus returns to it on close.
              onClick={() => viewer.open({pictures, index: 0}, thumbnail.current)}
            />
          }
        >
          settings-after.png
        </FileCard.Title>
        <FileCard.Description>PNG · 412 KB</FileCard.Description>
        <FileCard.Media>
          {/* Out of the Tab order: the Title already opens the picture. */}
          <ImageViewer.Trigger
            ref={thumbnail}
            className={styles.thumbnail}
            handle={viewer}
            pictures={pictures}
            index={0}
            tabIndex={-1}
          >
            <img
              src={screenshot.src}
              width={screenshot.width}
              height={screenshot.height}
              alt={screenshot.alt}
            />
          </ImageViewer.Trigger>
        </FileCard.Media>
      </FileCard.Root>
      <ImageViewer.Root handle={viewer}>
        <ImageViewer.Popup>
          <ImageViewer.Picture />
          <ImageViewer.Close />
        </ImageViewer.Popup>
      </ImageViewer.Root>
    </>
  );
}
