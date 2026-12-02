import {Modal, Stack, Text} from '@earendil-works/elanor-react';
import {useState} from 'react';

import {PictureMessage, type Opened, type PictureMessageData} from './hero/picture-message.tsx';
import {descent, lake, ridge, trip} from './hero/pictures.ts';
import {ViewerPopup} from './hero/viewer.tsx';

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

export default function ImageGridDemo() {
  const [action, setAction] = useState('No action yet.');
  // One viewer for the whole conversation, opened from your state: no trigger per thumbnail.
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const view = (next: Opened) => {
    setOpened(next);
    setOpen(true);
  };
  return (
    <Stack gap="large">
      <Stack gap="medium" role="log" aria-label="Conversation">
        {conversation.map((message) => (
          <PictureMessage key={message.id} message={message} onOpen={view} onAction={setAction} />
        ))}
      </Stack>
      <Modal.Root open={open} onOpenChange={setOpen}>
        {opened ? (
          // Back to the thumbnail: the focus would go back to what had it before, such as the
          // menu's Open, gone by then, and Safari doesn't focus a button on click.
          <ViewerPopup
            pictures={opened.pictures}
            index={opened.index}
            finalFocus={() => opened.thumbnail}
          />
        ) : null}
      </Modal.Root>
      <Text role="status">{action}</Text>
    </Stack>
  );
}
