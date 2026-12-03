import {ImageIcon} from '@earendil-works/elanor-icons-react';
import {
  Button,
  ImageGrid,
  ImageViewer,
  Message,
  Stack,
  type ImageViewerHandle,
} from '@earendil-works/elanor-react';

import {openLabel, type Picture} from './pictures.ts';

export interface PictureMessageData {
  readonly id: string;
  /** Who sent it; none on the reader's own messages. */
  readonly sender?: string;
  readonly text: string;
  readonly time: string;
  readonly sent: string;
  readonly pictures: readonly Picture[];
  /** Shown as buttons with their names, rather than as thumbnails. */
  readonly chips?: boolean;
}

interface PictureMessageProps {
  readonly message: PictureMessageData;
  readonly viewer: ImageViewerHandle<Picture>;
}

export function PictureMessage({message, viewer}: PictureMessageProps) {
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
      <Message.Bubble>
        {message.sender ? <Message.Sender color={1}>{message.sender}</Message.Sender> : null}
        {message.chips ? null : (
          <ImageGrid.Root>
            {shown.map((picture, index) => {
              const last = index === shown.length - 1 && more > 0;
              return (
                <ImageGrid.Item
                  key={picture.id}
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
                  />
                  {last ? <ImageGrid.Overlay>+{more}</ImageGrid.Overlay> : null}
                </ImageGrid.Item>
              );
            })}
          </ImageGrid.Root>
        )}
        <Message.Text>
          <p>{message.text}</p>
          {message.chips ? (
            <Stack direction="row" gap="small">
              {message.pictures.map((picture, index) => (
                <Button
                  key={picture.id}
                  hierarchy="secondary"
                  density="compact"
                  iconStart={<ImageIcon />}
                  aria-haspopup="dialog"
                  // Opened from code. This button shows no picture, so the viewer fades in.
                  onClick={(event) =>
                    viewer.open({pictures: message.pictures, index}, event.currentTarget)
                  }
                >
                  {picture.name}
                </Button>
              ))}
            </Stack>
          ) : null}
        </Message.Text>
        <Message.Info>
          {own ? <Message.Status /> : null}
          <Message.Time dateTime={message.sent} />
        </Message.Info>
      </Message.Bubble>
    </Message.Root>
  );
}
