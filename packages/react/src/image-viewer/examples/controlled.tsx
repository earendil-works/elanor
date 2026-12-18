import {ImageGrid, ImageViewer, Stack, Text} from '@earendil-works/elanor-react';
import {useState} from 'react';

import {trip} from './hero/pictures.ts';

const viewer = ImageViewer.createHandle();

const shown = trip.slice(0, 4);

export default function ImageViewerControlled() {
  // Demo only: state stands in for your history, such as an entry pushed on open.
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [log, setLog] = useState('Closed.');
  return (
    <Stack gap="small">
      <ImageGrid.Root>
        {shown.map((picture, at) => (
          <ImageGrid.Item
            key={picture.id}
            render={<ImageViewer.Trigger handle={viewer} pictures={trip} index={at} />}
          >
            <ImageGrid.Image
              src={picture.src}
              width={picture.width}
              height={picture.height}
              alt={picture.alt}
            />
            {at === shown.length - 1 ? (
              <ImageGrid.Overlay>+{trip.length - shown.length}</ImageGrid.Overlay>
            ) : null}
          </ImageGrid.Item>
        ))}
      </ImageGrid.Root>
      <ImageViewer.Root
        handle={viewer}
        open={open}
        onOpenChange={(next, details) => {
          // Demo only: accept every request. Check `details.reason` to decide which to allow.
          setOpen(next);
          setLog(`${next ? 'Opened' : 'Closed'} by ${details.reason}.`);
        }}
        index={index}
        onIndexChange={(next, details) => {
          // Add history entries for manual steps and replace them for programmatic changes.
          setIndex(next);
          setLog(`Picture ${next + 1} by ${details.reason}.`);
        }}
      >
        <ImageViewer.Popup>
          <ImageViewer.Picture />
          <ImageViewer.Count />
          <ImageViewer.Close />
          <ImageViewer.Previous />
          <ImageViewer.Next />
        </ImageViewer.Popup>
      </ImageViewer.Root>
      <Text role="status">{log}</Text>
    </Stack>
  );
}
