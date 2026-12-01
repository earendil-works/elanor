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
} from '@earendil-works/elanor-react';
import {useState} from 'react';

import {
  conversation,
  plainText,
  senderColors,
  type Block,
  type ChatMessage,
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

function Part({part}: {readonly part: Inline}) {
  if (part.kind === 'text') return part.text;
  if (part.kind === 'mention') return <Mention>{part.name}</Mention>;
  return (
    <Chip.Root variant="soft" density="compact">
      <Chip.Icon>{part.uploading ? <UploadIcon /> : <DnsIcon />}</Chip.Icon>
      <Chip.Label>{part.place}</Chip.Label>
      <Chip.Separator />
      <Chip.Label>{part.name}</Chip.Label>
      {part.uploading ? <Chip.Progress value={null} aria-label={`Uploading ${part.name}`} /> : null}
    </Chip.Root>
  );
}

// Blocks and parts have no identity but their place.
const content = (blocks: readonly Block[]) =>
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
          <Part key={at} part={part} />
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

  if (message.answer) {
    return (
      // No Sender shows its name: label it.
      <Message.Root aria-label={message.sender?.name} time={time}>
        <Prose>{content(message.blocks)}</Prose>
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
      >
        {message.sender ? (
          <Message.Sender color={colors.get(message.sender.id)}>
            {message.sender.agent ? <SmartToyIcon aria-label="Agent" /> : null}
            {message.sender.name}
          </Message.Sender>
        ) : null}
        <Message.Text>{content(message.blocks)}</Message.Text>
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
