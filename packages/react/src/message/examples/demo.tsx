import {
  DnsIcon,
  EditIcon,
  ReplyIcon,
  SmartToyIcon,
  UploadIcon,
} from '@earendil-works/elanor-icons-react';
import {
  Chip,
  CopyButton,
  IconButton,
  Mention,
  Message,
  Prose,
  Text,
  Tooltip,
} from '@earendil-works/elanor-react';
import {useState} from 'react';

import {
  conversation,
  plainText,
  senderColors,
  filesOf,
  type Block,
  type ChatMessage,
  type FilePart,
  type Inline,
} from './hero/conversation.ts';
import {MessageMenu} from './hero/message-menu.tsx';
import {messageTime} from './hero/time.ts';

import styles from './message.module.css';

// Demo only: a fixed clock and locale, so the page reads the same everywhere. Keep a clock of
// yours that ticks, outside the render.
const now = new Date('2026-11-30T14:40');
const locale = 'en-GB';

const colors = senderColors(conversation);

interface PartProps {
  readonly part: Inline;
  readonly onOpen: (file: FilePart) => void;
}

function Part({part, onOpen}: PartProps) {
  if (part.kind === 'text') return part.text;
  if (part.kind === 'mention') return <Mention>{part.name}</Mention>;
  if (part.uploading) {
    // Nothing to open until it's up: keep it a span.
    return (
      <Chip.Root variant="soft" density="compact">
        <Chip.Icon>
          <UploadIcon />
        </Chip.Icon>
        <Chip.Label>{part.place}</Chip.Label>
        <Chip.Separator />
        <Chip.Label>{part.name}</Chip.Label>
        <Chip.Progress value={null} aria-label={`Uploading ${part.name}`} />
      </Chip.Root>
    );
  }
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={
          <Chip.Root
            variant="soft"
            density="compact"
            render={<button type="button" />}
            // Not a Chip prop: the bubble's menu reads it to find the pressed file.
            data-file={part.id}
            aria-description={part.text}
            onClick={() => onOpen(part)}
          />
        }
      >
        <Chip.Icon>
          <DnsIcon />
        </Chip.Icon>
        <Chip.Label>{part.place}</Chip.Label>
        <Chip.Separator />
        <Chip.Label>{part.name}</Chip.Label>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner>
          <Tooltip.Popup>{part.text}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

// Blocks and parts have no identity but their place.
const content = (blocks: readonly Block[], onOpen: (file: FilePart) => void) =>
  blocks.map((block, index) => {
    if (block.kind === 'quote') return <Message.Quote key={index}>{block.text}</Message.Quote>;
    if (block.kind === 'list') {
      return (
        <ol key={index}>
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      );
    }
    return (
      <p key={index}>
        {block.parts.map((part, at) => (
          <Part key={at} part={part} onOpen={onOpen} />
        ))}
      </p>
    );
  });

interface ChatRowProps {
  readonly message: ChatMessage;
  /** Shows the queue's note: the last of a run queued the same way. */
  readonly note: boolean;
  readonly onAction: (action: string) => void;
}

function ChatRow({message, note, onAction}: ChatRowProps) {
  const time = message.queued ? undefined : messageTime(new Date(message.sent), now, locale);
  const own = !message.sender;
  const open = (file: FilePart) => onAction(`Opened ${file.name}.`);

  if (message.answer) {
    return (
      // No Sender shows its name: label it.
      <Message.Root aria-label={message.sender?.name} time={time}>
        <Prose>{content(message.blocks, open)}</Prose>
        <Message.Footer>
          <Message.Actions>
            <CopyButton value={plainText(message)} />
            <IconButton aria-label="Reply" onClick={() => onAction('Replying to the answer.')}>
              <ReplyIcon />
            </IconButton>
          </Message.Actions>
          <Message.Time dateTime={message.sent} />
        </Message.Footer>
      </Message.Root>
    );
  }

  return (
    <Message.Root
      // The reader's own have no Sender; the others are named by theirs.
      aria-label={own ? 'You' : undefined}
      align={own ? 'end' : 'start'}
      pending={message.queued !== undefined}
      time={time}
    >
      <MessageMenu
        text={plainText(message)}
        onQuote={(quote) => onAction(`Quoted: "${quote}"`)}
        onBranch={() => onAction('Branched from the message.')}
        files={filesOf(message)}
        onAddFile={(file) => onAction(`Added ${file.name} to your message.`)}
        onOpenFile={open}
      >
        {message.sender ? (
          <Message.Sender color={colors.get(message.sender.id)}>
            {message.sender.agent ? <SmartToyIcon aria-label="Agent" /> : null}
            {message.sender.name}
          </Message.Sender>
        ) : null}
        <Message.Text>{content(message.blocks, open)}</Message.Text>
        {time === undefined ? null : (
          <Message.Info>
            {message.unsent ? (
              <Message.Status label="Not sent yet: waiting for the connection">
                <Message.PendingIcon />
              </Message.Status>
            ) : own ? (
              <Message.Status />
            ) : null}
            <Message.Time dateTime={message.sent} />
          </Message.Info>
        )}
      </MessageMenu>
      {own && message.queued ? (
        <Message.Actions>
          <IconButton density="default" aria-label="Edit" onClick={() => onAction('Editing.')}>
            <EditIcon />
          </IconButton>
        </Message.Actions>
      ) : null}
      {note ? <Message.Footer>Queued ({message.queued})</Message.Footer> : null}
    </Message.Root>
  );
}

export default function MessageDemo() {
  const [action, setAction] = useState('No action yet.');
  return (
    <div className={styles.demo}>
      <div className={styles.transcript} role="log" aria-label="Conversation">
        {conversation.map((message, index) => {
          const next = conversation[index + 1];
          // Several in a row from one sender, queued the same way, share one note.
          const note =
            message.queued !== undefined &&
            (next?.queued !== message.queued || next.sender !== message.sender);
          return <ChatRow key={message.id} message={message} note={note} onAction={setAction} />;
        })}
      </div>
      <Text role="status">{action}</Text>
    </div>
  );
}
