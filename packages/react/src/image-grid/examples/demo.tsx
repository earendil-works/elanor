import {Modal, Stack, Text} from '@earendil-works/elanor-react';
import {useState} from 'react';

import {PictureMessage, type PictureMessageData} from './hero/picture-message.tsx';
import {descent, lake, ridge, trip} from './hero/pictures.ts';
import {ViewerPopup, type ViewerPayload} from './hero/viewer.tsx';

const ann = {name: 'Ann', color: 1} as const;

const conversation: readonly PictureMessageData[] = [
  {
    id: 'ridge',
    sender: ann,
    text: 'The view from the ridge this morning',
    time: '09:12',
    sent: '2026-11-30T09:12',
    pictures: [ridge],
  },
  {
    id: 'lake',
    text: 'Two from the lake',
    time: '09:20',
    sent: '2026-11-30T09:20',
    pictures: lake,
  },
  {
    id: 'descent',
    sender: ann,
    text: 'And the way down to the village',
    time: '11:45',
    sent: '2026-11-30T11:45',
    pictures: descent,
  },
  {
    id: 'trip',
    text: 'All of my shots from the trip',
    time: '14:32',
    sent: '2026-11-30T14:32',
    pictures: trip,
  },
];

// One viewer for the whole conversation: each thumbnail is a trigger with its payload.
const viewer = Modal.createHandle<ViewerPayload>();

export default function ImageGridDemo() {
  const [action, setAction] = useState('No action yet.');
  return (
    <Stack gap="large">
      <Stack gap="medium" role="log" aria-label="Conversation">
        {conversation.map((message) => (
          <PictureMessage key={message.id} message={message} viewer={viewer} onAction={setAction} />
        ))}
      </Stack>
      <Modal.Root handle={viewer}>
        {({payload}) => (payload ? <ViewerPopup {...payload} /> : null)}
      </Modal.Root>
      <Text role="status">{action}</Text>
    </Stack>
  );
}
