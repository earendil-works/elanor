import {ContextMenu, ImageGrid, Modal, Stack, Text} from '@earendil-works/elanor-react';
import {useId, useState} from 'react';

import {openLabel, pictures} from './pictures.ts';
import {ViewerPopup, type ViewerPayload} from './viewer.tsx';

const viewer = Modal.createHandle<ViewerPayload>();

const shown = pictures.slice(0, 4);

export default function ImageGridContextMenu() {
  const id = useId();
  const [pressed, setPressed] = useState(0);
  const [action, setAction] = useState('No action selected.');
  const thumbnailId = (index: number) => `${id}-${index}`;
  return (
    <Stack gap="small">
      {/* One menu for the whole grid. As it opens, find the thumbnail that was pressed. */}
      <ContextMenu.Root
        onOpenChange={(open, details) => {
          if (!open) return;
          const target = details.event.target;
          const item = target instanceof Element ? target.closest('[data-image-grid-item]') : null;
          const index = shown.findIndex((_, at) => thumbnailId(at) === item?.id);
          // A press between the thumbnails opens no menu.
          if (index === -1) details.cancel();
          else setPressed(index);
        }}
      >
        <ContextMenu.Trigger render={<ImageGrid.Root />}>
          {shown.map((picture, index) => (
            <ImageGrid.Item
              key={picture.id}
              id={thumbnailId(index)}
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
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              {/* The thumbnail's id ties the viewer to it, so the focus goes back to it. */}
              <ContextMenu.Item onClick={() => viewer.open(thumbnailId(pressed))}>
                Open
              </ContextMenu.Item>
              <ContextMenu.Item
                onClick={() => setAction(`Selected: Download image ${pressed + 1}.`)}
              >
                Download
              </ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
      <Modal.Root handle={viewer}>
        {({payload}) => (payload ? <ViewerPopup {...payload} /> : null)}
      </Modal.Root>
      <Text role="status">{action}</Text>
    </Stack>
  );
}
