import {
  AddPhotoAlternateIcon,
  CallSplitIcon,
  ContentCopyIcon,
  FormatQuoteIcon,
  OpenInFullIcon,
} from '@earendil-works/elanor-icons-react';
import {ContextMenu, ImageGrid, Message, Modal, Stack, Text} from '@earendil-works/elanor-react';
import {useId, useState} from 'react';

import {openLabel, pictures, tall, type Picture} from './pictures.ts';
import {ViewerPopup, type ViewerPayload} from './viewer.tsx';

// One viewer for the whole transcript, opened by every thumbnail in it.
const viewer = Modal.createHandle<ViewerPayload>();

interface PictureMessageData {
  readonly id: string;
  /** Who sent it; none on the reader's own messages. */
  readonly sender?: string;
  readonly text: string;
  readonly time: string;
  readonly sent: string;
  readonly pictures: readonly Picture[];
}

const conversation: readonly PictureMessageData[] = [
  {
    id: 'ridge',
    sender: 'Ann',
    text: 'The view from the ridge this morning',
    time: '14:30',
    sent: '2026-11-30T14:30',
    pictures: [tall],
  },
  {
    id: 'shots',
    text: 'All of the shots from the trip',
    time: '14:32',
    sent: '2026-11-30T14:32',
    pictures,
  },
];

interface PictureMessageProps {
  readonly message: PictureMessageData;
  readonly onAction: (action: string) => void;
}

function PictureMessage({message, onAction}: PictureMessageProps) {
  const id = useId();
  const [pressed, setPressed] = useState<number | null>(null);
  const thumbnailId = (index: number) => `${id}-${index}`;
  // Four at most: the fourth says how many more there are, and the viewer has all of them.
  const shown = message.pictures.slice(0, 4);
  const more = message.pictures.length - shown.length;
  const own = message.sender === undefined;
  return (
    <Message.Root
      align={own ? 'end' : 'start'}
      aria-label={own ? 'You' : undefined}
      time={message.time}
    >
      <ContextMenu.Root
        // As it opens: a press on a thumbnail gets the picture's items, anywhere else the message's.
        onOpenChange={(open, {event}) => {
          if (!open) return;
          const target = event.target;
          const item = target instanceof Element ? target.closest('[data-image-grid-item]') : null;
          const index = shown.findIndex((_, at) => thumbnailId(at) === item?.id);
          setPressed(index === -1 ? null : index);
        }}
      >
        <ContextMenu.Trigger render={<Message.Bubble />}>
          {own ? null : <Message.Sender color={1}>{message.sender}</Message.Sender>}
          <ImageGrid.Root>
            {shown.map((picture, index) => {
              const last = index === shown.length - 1 && more > 0;
              return (
                <ImageGrid.Item
                  key={picture.id}
                  id={thumbnailId(index)}
                  aria-label={openLabel(picture, index, message.pictures.length, last ? more : 0)}
                  render={
                    <Modal.Trigger handle={viewer} payload={{pictures: message.pictures, index}} />
                  }
                >
                  <ImageGrid.Image
                    src={picture.src}
                    width={picture.width}
                    height={picture.height}
                    alt=""
                    loading="lazy"
                  />
                  {last ? <ImageGrid.Overlay>+{more}</ImageGrid.Overlay> : null}
                </ImageGrid.Item>
              );
            })}
          </ImageGrid.Root>
          <Message.Text>
            <p>{message.text}</p>
          </Message.Text>
          <Message.Info>
            {own ? <Message.Status /> : null}
            <Message.Time dateTime={message.sent} />
          </Message.Info>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              {pressed === null ? (
                <>
                  <ContextMenu.Item
                    icon={<ContentCopyIcon />}
                    onClick={() => void navigator.clipboard.writeText(message.text)}
                  >
                    Copy message
                  </ContextMenu.Item>
                  <ContextMenu.Item
                    icon={<FormatQuoteIcon />}
                    onClick={() => onAction(`Quoted: ${message.text}`)}
                  >
                    Quote
                  </ContextMenu.Item>
                  <ContextMenu.Item icon={<CallSplitIcon />} onClick={() => onAction('Branched.')}>
                    Branch
                  </ContextMenu.Item>
                </>
              ) : (
                <>
                  <ContextMenu.Item
                    icon={<AddPhotoAlternateIcon />}
                    onClick={() => onAction(`Added image ${pressed + 1} to your message.`)}
                  >
                    Add to message
                  </ContextMenu.Item>
                  {/* The thumbnail's id ties the viewer to it, so the focus goes back to it. */}
                  <ContextMenu.Item
                    icon={<OpenInFullIcon />}
                    onClick={() => viewer.open(thumbnailId(pressed))}
                  >
                    Open
                  </ContextMenu.Item>
                </>
              )}
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    </Message.Root>
  );
}

export default function ImageGridInAMessage() {
  const [action, setAction] = useState('No action selected.');
  return (
    <Stack gap="small">
      <Stack gap="small" role="log" aria-label="Conversation">
        {conversation.map((message) => (
          <PictureMessage key={message.id} message={message} onAction={setAction} />
        ))}
      </Stack>
      <Modal.Root handle={viewer}>
        {({payload}) => (payload ? <ViewerPopup {...payload} /> : null)}
      </Modal.Root>
      <Text role="status">{action}</Text>
    </Stack>
  );
}
