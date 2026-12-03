import {AddPhotoAlternateIcon} from '@earendil-works/elanor-icons-react';
import {ContextMenu, ImageViewer, type ImageViewerHandle} from '@earendil-works/elanor-react';

import type {Picture} from './pictures.ts';

interface PictureViewerProps {
  readonly handle: ImageViewerHandle<Picture>;
  /** Adds the picture to the message being written, such as its chip at the caret. */
  readonly onAdd: (picture: Picture) => void;
}

export function PictureViewer({handle, onAdd}: PictureViewerProps) {
  return (
    <ImageViewer.Root handle={handle}>
      <ImageViewer.Popup>
        <ContextMenu.Root
          // On the picture only: a press on the stage beside it opens no menu.
          onOpenChange={(open, details) => {
            const target = details.event.target;
            const onPicture =
              target instanceof Element && target.closest('[data-image-viewer-picture]');
            if (open && !onPicture) details.cancel();
          }}
        >
          <ContextMenu.Trigger render={<ImageViewer.Picture />} />
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup>
                <AddToMessage
                  onAdd={(picture) => {
                    onAdd(picture);
                    handle.close();
                  }}
                />
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
        <ImageViewer.Count />
        <ImageViewer.Close />
        <ImageViewer.Previous />
        <ImageViewer.Next />
      </ImageViewer.Popup>
    </ImageViewer.Root>
  );
}

function AddToMessage({onAdd}: {readonly onAdd: (picture: Picture) => void}) {
  const {picture} = ImageViewer.usePicture<Picture>();
  return (
    <ContextMenu.Item icon={<AddPhotoAlternateIcon />} onClick={() => onAdd(picture)}>
      Add to message
    </ContextMenu.Item>
  );
}
