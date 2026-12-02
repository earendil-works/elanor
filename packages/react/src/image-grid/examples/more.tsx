import {ImageGrid, Modal} from '@earendil-works/elanor-react';

import {openLabel, pictures} from './pictures.ts';
import {ViewerPopup, type ViewerPayload} from './viewer.tsx';

const viewer = Modal.createHandle<ViewerPayload>();

// Show four; the fourth says how many more there are, and the viewer has all of them.
const shown = pictures.slice(0, 4);
const more = pictures.length - shown.length;

export default function ImageGridMore() {
  return (
    <>
      <ImageGrid.Root>
        {shown.map((picture, index) => {
          const last = index === shown.length - 1 && more > 0;
          return (
            <ImageGrid.Item
              key={picture.id}
              aria-label={openLabel(picture, index, pictures.length, last ? more : 0)}
              render={<Modal.Trigger handle={viewer} payload={{pictures, index}} />}
            >
              <ImageGrid.Image
                src={picture.src}
                width={picture.width}
                height={picture.height}
                alt=""
              />
              {last ? <ImageGrid.Overlay>+{more}</ImageGrid.Overlay> : null}
            </ImageGrid.Item>
          );
        })}
      </ImageGrid.Root>
      <Modal.Root handle={viewer}>
        {({payload}) => (payload ? <ViewerPopup {...payload} /> : null)}
      </Modal.Root>
    </>
  );
}
