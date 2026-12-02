import {ImageGrid, Modal} from '@earendil-works/elanor-react';

import {openLabel, pictures} from './pictures.ts';
import {ViewerPopup, type ViewerPayload} from './viewer.tsx';

// One viewer for every thumbnail. Each Item is a trigger that hands it the pictures and its place.
const viewer = Modal.createHandle<ViewerPayload>();

const shown = pictures.slice(0, 4);

export default function ImageGridDemo() {
  return (
    <>
      <ImageGrid.Root>
        {shown.map((picture, index) => (
          <ImageGrid.Item
            key={picture.id}
            aria-label={openLabel(picture, index, shown.length)}
            render={<Modal.Trigger handle={viewer} payload={{pictures: shown, index}} />}
          >
            <ImageGrid.Image
              src={picture.src}
              width={picture.width}
              height={picture.height}
              alt=""
            />
          </ImageGrid.Item>
        ))}
      </ImageGrid.Root>
      <Modal.Root handle={viewer}>
        {({payload}) => (payload ? <ViewerPopup {...payload} /> : null)}
      </Modal.Root>
    </>
  );
}
