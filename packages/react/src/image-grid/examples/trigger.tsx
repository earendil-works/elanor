import {ContextMenu, ImageGrid, ImageViewer, Stack, Text} from '@earendil-works/elanor-react';
import {useId, useState} from 'react';

import {openLabel, trip, type Picture} from './hero/pictures.ts';

const viewer = ImageViewer.createHandle<Picture>();

const shown = trip.slice(0, 4);

export default function ImageGridTrigger() {
  const id = useId();
  const thumbnailId = (index: number) => `${id}-${index}`;
  const [pressed, setPressed] = useState<{index: number; thumbnail: Element}>();
  const [action, setAction] = useState('No action yet.');
  return (
    <Stack gap="small">
      <ContextMenu.Root
        onOpenChange={(open, details) => {
          if (!open) return;
          const target = details.event.target;
          const item = target instanceof Element ? target.closest('[data-image-grid-item]') : null;
          const index = shown.findIndex((_, at) => thumbnailId(at) === item?.id);
          // A press between the thumbnails opens no menu.
          if (!item || index === -1) details.cancel();
          else setPressed({index, thumbnail: item});
        }}
      >
        <ContextMenu.Trigger render={<ImageGrid.Root />}>
          {shown.map((picture, index) => (
            <ImageGrid.Item
              key={picture.id}
              id={thumbnailId(index)}
              aria-label={openLabel(picture, index, shown.length)}
              render={<ImageViewer.Trigger handle={viewer} pictures={shown} index={index} />}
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
              {pressed ? (
                <>
                  {/* Passing the thumbnail: the picture grows from it, and focus returns to it. */}
                  <ContextMenu.Item
                    onClick={() =>
                      viewer.open({pictures: shown, index: pressed.index}, pressed.thumbnail)
                    }
                  >
                    Open
                  </ContextMenu.Item>
                  <ContextMenu.Item
                    onClick={() => setAction(`Downloading image ${pressed.index + 1}.`)}
                  >
                    Download
                  </ContextMenu.Item>
                </>
              ) : null}
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
      <ImageViewer.Root handle={viewer}>
        <ImageViewer.Popup>
          <ImageViewer.Picture />
          <ImageViewer.Count />
          <ImageViewer.Close />
          <ImageViewer.Previous />
          <ImageViewer.Next />
        </ImageViewer.Popup>
      </ImageViewer.Root>
      <Text role="status">{action}</Text>
    </Stack>
  );
}
