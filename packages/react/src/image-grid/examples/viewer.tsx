import {CloseIcon} from '@earendil-works/elanor-icons-react';
import {IconButton, Image, Modal, Stack, type ModalPopupProps} from '@earendil-works/elanor-react';

import type {Picture} from './pictures.ts';

import styles from './image-grid.module.css';

/** What a thumbnail hands the viewer: all the pictures, and which one to show first. */
export interface ViewerPayload {
  readonly pictures: readonly Picture[];
  readonly index: number;
}

interface ViewerPopupProps extends ViewerPayload {
  /** Where the focus goes on close, when no trigger opened the viewer. */
  readonly finalFocus?: ModalPopupProps['finalFocus'];
}

/**
 * Demo only: a modal that shows one picture, standing in for a full-screen viewer that steps
 * through all of them. Use ImageViewer when it ships.
 */
export function ViewerPopup({pictures, index, finalFocus}: ViewerPopupProps) {
  const picture = pictures[index];
  return (
    <Modal.Portal>
      <Modal.Backdrop />
      <Modal.Viewport>
        <Modal.Popup finalFocus={finalFocus}>
          <Stack direction="row" align="start" gap="auto">
            <Modal.Title>
              Image {index + 1} of {pictures.length}
            </Modal.Title>
            <Modal.Close render={<IconButton aria-label="Close" />}>
              <CloseIcon />
            </Modal.Close>
          </Stack>
          <Image
            src={picture.src}
            width={picture.width}
            height={picture.height}
            alt={picture.alt}
            className={styles.picture}
          />
        </Modal.Popup>
      </Modal.Viewport>
    </Modal.Portal>
  );
}
