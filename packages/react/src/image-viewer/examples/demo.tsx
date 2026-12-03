import {ImageViewer, Stack, Text} from '@earendil-works/elanor-react';
import {useState} from 'react';

import {PictureMessage, type PictureMessageData} from './hero/picture-message.tsx';
import {lake, ridge, trip, type Picture} from './hero/pictures.ts';
import {PictureViewer} from './hero/viewer.tsx';

// One handle and one viewer for the whole conversation, outside its list.
const viewer = ImageViewer.createHandle<Picture>();

const conversation: readonly PictureMessageData[] = [
  {
    id: 'ridge',
    sender: 'Ann',
    text: 'The view from the ridge this morning',
    time: '09:12',
    sent: '2026-11-30T09:12',
    pictures: [ridge],
  },
  {
    id: 'lake',
    text: 'Two from the lake:',
    time: '09:20',
    sent: '2026-11-30T09:20',
    pictures: lake,
    chips: true,
  },
  {
    id: 'trip',
    sender: 'Ann',
    text: 'All of my shots from the trip',
    time: '14:32',
    sent: '2026-11-30T14:32',
    pictures: trip,
  },
];

export default function ImageViewerDemo() {
  const [action, setAction] = useState('No action yet.');
  return (
    <Stack gap="large">
      <Stack gap="medium" role="log" aria-label="Conversation">
        {conversation.map((message) => (
          <PictureMessage key={message.id} message={message} viewer={viewer} />
        ))}
      </Stack>
      <PictureViewer handle={viewer} onAdd={(picture) => setAction(`Added ${picture.name}.`)} />
      <Text role="status">{action}</Text>
    </Stack>
  );
}
