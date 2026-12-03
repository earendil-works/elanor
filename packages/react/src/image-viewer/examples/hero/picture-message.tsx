import {UploadIcon} from '@earendil-works/elanor-icons-react';
import {
  Chip,
  ImageGrid,
  ImageViewer,
  Message,
  Tooltip,
  type ImageViewerHandle,
} from '@earendil-works/elanor-react';
import {Fragment} from 'react';

import {openLabel, type Picture} from './pictures.ts';

export interface PictureMessageData {
  readonly id: string;
  /** Who sent it; none on the reader's own messages. */
  readonly sender?: string;
  readonly text: string;
  readonly time: string;
  readonly sent: string;
  readonly pictures: readonly Picture[];
  /** Shown as chips in the text, rather than as thumbnails. */
  readonly chips?: boolean;
}

interface PictureMessageProps {
  readonly message: PictureMessageData;
  readonly viewer: ImageViewerHandle<Picture>;
}

interface PictureChipProps {
  readonly picture: Picture;
  readonly onOpen: (chip: HTMLButtonElement) => void;
}

/** An uploaded picture's chip; its path shows in a tooltip. */
function PictureChip({picture, onOpen}: PictureChipProps) {
  const path = `@uploads:${picture.name}`;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={
          <Chip.Root
            variant="soft"
            density="compact"
            render={<button type="button" />}
            aria-haspopup="dialog"
            aria-description={path}
            onClick={(event) => onOpen(event.currentTarget)}
          />
        }
      >
        <Chip.Icon>
          <UploadIcon />
        </Chip.Icon>
        <Chip.Label>Upload</Chip.Label>
        <Chip.Separator />
        <Chip.Label>{picture.name}</Chip.Label>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner>
          <Tooltip.Popup>{path}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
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
          <p>
            {message.text}
            {message.chips
              ? message.pictures.map((picture, index) => (
                  <Fragment key={picture.id}>
                    {' '}
                    <PictureChip
                      picture={picture}
                      // No picture to grow from: the viewer fades in from the chip.
                      onOpen={(chip) => viewer.open({pictures: message.pictures, index}, chip)}
                    />
                  </Fragment>
                ))
              : null}
          </p>
        </Message.Text>
        <Message.Info>
          {own ? <Message.Status /> : null}
          <Message.Time dateTime={message.sent} />
        </Message.Info>
      </Message.Bubble>
    </Message.Root>
  );
}
