import {
  AddPhotoAlternateIcon,
  CallSplitIcon,
  ContentCopyIcon,
  FormatQuoteIcon,
  OpenInFullIcon,
} from '@earendil-works/elanor-icons-react';
import {
  ContextMenu,
  ImageGrid,
  ImageViewer,
  Message,
  type ImageViewerHandle,
  type MessageSenderColor,
} from '@earendil-works/elanor-react';
import {useId, useState} from 'react';

import {openLabel, type Picture} from './pictures.ts';

export interface PictureMessageData {
  readonly id: string;
  /** Who sent it; none on the reader's own messages. */
  readonly sender?: {readonly name: string; readonly color: MessageSenderColor};
  readonly text: string;
  readonly time: string;
  readonly sent: string;
  readonly pictures: readonly Picture[];
}

interface PictureMessageProps {
  readonly message: PictureMessageData;
  readonly viewer: ImageViewerHandle<Picture>;
  readonly onAction: (action: string) => void;
}

export function PictureMessage({message, viewer, onAction}: PictureMessageProps) {
  const id = useId();
  const [pressed, setPressed] = useState<{index: number; thumbnail: HTMLElement} | null>(null);
  const thumbnailId = (index: number) => `${id}-${index}`;
  // Four at most, the rest counted on the fourth; the viewer gets all of them.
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
          const item =
            target instanceof Element
              ? target.closest<HTMLElement>('[data-image-grid-item]')
              : null;
          const index = shown.findIndex((_, at) => thumbnailId(at) === item?.id);
          setPressed(item && index !== -1 ? {index, thumbnail: item} : null);
        }}
      >
        <ContextMenu.Trigger render={<Message.Bubble />}>
          {message.sender ? (
            <Message.Sender color={message.sender.color}>{message.sender.name}</Message.Sender>
          ) : null}
          <ImageGrid.Root>
            {shown.map((picture, index) => {
              const last = index === shown.length - 1 && more > 0;
              return (
                <ImageGrid.Item
                  key={picture.id}
                  id={thumbnailId(index)}
                  aria-label={openLabel(picture, index, message.pictures.length, last ? more : 0)}
                  render={
                    <ImageViewer.Trigger
                      handle={viewer}
                      pictures={message.pictures}
                      index={index}
                    />
                  }
                >
                  <ImageGrid.Image
                    src={picture.src}
                    width={picture.width}
                    height={picture.height}
                    alt=""
                    // A long conversation has most of its grids off screen. Leave it out for
                    // the newest messages, on screen as the page opens.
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
                    onClick={() => onAction(`Quoted: "${message.text}"`)}
                  >
                    Quote
                  </ContextMenu.Item>
                  <ContextMenu.Item
                    icon={<CallSplitIcon />}
                    onClick={() => onAction('Branched from the message.')}
                  >
                    Branch
                  </ContextMenu.Item>
                </>
              ) : (
                <>
                  <ContextMenu.Item
                    icon={<AddPhotoAlternateIcon />}
                    onClick={() => onAction(`Added image ${pressed.index + 1} to your message.`)}
                  >
                    Add to message
                  </ContextMenu.Item>
                  <ContextMenu.Item
                    icon={<OpenInFullIcon />}
                    onClick={() =>
                      viewer.open(
                        {pictures: message.pictures, index: pressed.index},
                        pressed.thumbnail,
                      )
                    }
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
