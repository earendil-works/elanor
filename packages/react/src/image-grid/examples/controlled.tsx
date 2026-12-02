import {ImageGrid, Modal} from '@earendil-works/elanor-react';
import {useRef, useState} from 'react';

import {openLabel, pictures} from './pictures.ts';
import {ViewerPopup} from './viewer.tsx';

const shown = pictures.slice(0, 4);

export default function ImageGridControlled() {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const thumbnails = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <>
      <ImageGrid.Root>
        {shown.map((picture, at) => (
          <ImageGrid.Item
            key={picture.id}
            ref={(element) => {
              thumbnails.current[at] = element;
            }}
            aria-label={openLabel(picture, at, shown.length)}
            onClick={() => {
              setIndex(at);
              setOpen(true);
            }}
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
      <Modal.Root open={open} onOpenChange={setOpen}>
        {/* Without a trigger, the focus would go back to whatever had it before, and Safari
            doesn't focus a button on click. */}
        <ViewerPopup pictures={shown} index={index} finalFocus={() => thumbnails.current[index]} />
      </Modal.Root>
    </>
  );
}
