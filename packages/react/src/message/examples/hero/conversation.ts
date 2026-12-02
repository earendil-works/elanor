import type {MessageSenderColor} from '@earendil-works/elanor-react';

export interface Sender {
  readonly id: string;
  readonly name: string;
  readonly agent?: boolean;
}

export interface FilePart {
  readonly kind: 'file';
  readonly id: string;
  readonly place: string;
  readonly name: string;
  /** Where it is and its path, as the agent reads it: the chip's tooltip. */
  readonly text: string;
  readonly uploading?: boolean;
}

export type Inline =
  | {readonly kind: 'text'; readonly text: string}
  | FilePart
  | {readonly kind: 'mention'; readonly name: string};

export type Block =
  | {readonly kind: 'paragraph'; readonly parts: readonly Inline[]}
  | {readonly kind: 'quote'; readonly text: string}
  | {readonly kind: 'list'; readonly items: readonly string[]};

export interface ChatMessage {
  readonly id: string;
  /** Who sent it; the reader's own messages have none. */
  readonly sender?: Sender;
  /** An agent's answer, shown without a bubble. */
  readonly answer?: boolean;
  /** Local time, without a zone, so the server and the browser show the same. */
  readonly sent: string;
  readonly blocks: readonly Block[];
  /** Not sent yet: waiting for the connection. */
  readonly unsent?: boolean;
  /** Queued while the agent works. */
  readonly queued?: 'steer' | 'follow-up';
}

const ann: Sender = {id: 'ann', name: 'Ann'};
const scout: Sender = {id: 'scout', name: 'scout', agent: true};
const pi: Sender = {id: 'pi', name: 'Pi', agent: true};

const text = (value: string): Inline => ({kind: 'text', text: value});
const paragraph = (value: string): Block => ({kind: 'paragraph', parts: [text(value)]});

export const conversation: readonly ChatMessage[] = [
  {
    id: '1',
    sender: ann,
    sent: '2026-11-29T18:12',
    blocks: [paragraph('Is the docs build still failing on main?')],
  },
  {
    id: '2',
    sent: '2026-11-30T14:28',
    blocks: [
      {kind: 'quote', text: 'Is the docs build still failing on main?'},
      paragraph('Yes, since this morning. scout is looking into it.'),
    ],
  },
  {
    id: '3',
    sender: scout,
    sent: '2026-11-30T14:31',
    blocks: [
      {
        kind: 'paragraph',
        parts: [
          text("It can't resolve ./theme.css, which moved to src/ui/. The fix is in "),
          {
            kind: 'file',
            id: 'file-build',
            place: 'devbox',
            name: 'build.mjs',
            text: '@devbox:scripts/build.mjs',
          },
          text(', the log in '),
          {
            kind: 'file',
            id: 'file-crash',
            place: 'Upload',
            name: 'crash.log',
            text: '@uploads:crash.log',
            uploading: true,
          },
          text('. '),
          {kind: 'mention', name: '@ann'},
          text(' can you check it on your machine?'),
        ],
      },
    ],
  },
  {
    id: '4',
    sent: '2026-11-30T14:33',
    blocks: [
      paragraph('Here is what I found so far:'),
      {
        kind: 'list',
        items: [
          'The theme moved to src/ui/',
          'build.mjs still imports ./theme.css',
          "the bundler can't resolve it",
          'the error only shows in CI',
          'locally the old file is still there',
          'so nobody noticed',
          'the docs build imports it too',
          'and so does the storybook config',
          'the tests mock it',
          'the release script copies it',
          'the preview deploy reads it',
          'and the changelog still links it',
        ],
      },
      paragraph(
        'Can you fix the imports, remove the old file and check that nothing else uses it?',
      ),
    ],
  },
  {
    id: '5',
    sent: '2026-11-30T14:34',
    unsent: true,
    blocks: [paragraph('Also check the storybook config.')],
  },
  {
    id: '6',
    sender: pi,
    answer: true,
    sent: '2026-11-30T14:36',
    blocks: [paragraph('The import moved with the theme. I updated build.mjs and the docs build.')],
  },
  {id: '7', sent: '2026-11-30T14:37', queued: 'steer', blocks: [paragraph('Also run the tests')]},
  {id: '8', sent: '2026-11-30T14:37', queued: 'steer', blocks: [paragraph('And the linter')]},
];

/** The message's files, for its menu to find the one pressed. */
export function filesOf(message: ChatMessage): FilePart[] {
  return message.blocks.flatMap((block) =>
    block.kind === 'paragraph'
      ? block.parts.filter((part): part is FilePart => part.kind === 'file')
      : [],
  );
}

/** The message as plain text, for Copy message. */
export function plainText(message: ChatMessage): string {
  return message.blocks
    .map((block) => {
      if (block.kind === 'quote') return `> ${block.text}`;
      if (block.kind === 'list')
        return block.items.map((item, index) => `${index + 1}. ${item}`).join('\n');
      return block.parts.map((part) => (part.kind === 'text' ? part.text : part.name)).join('');
    })
    .join('\n\n');
}

const COLORS: readonly MessageSenderColor[] = [1, 2, 3, 4, 5, 6];

/**
 * Each sender's color: at their first message, the one fewest senders have so far, the first on a
 * tie. Pass the colors you kept for the conversation, so a sender keeps theirs after a reload.
 */
export function senderColors(
  messages: readonly ChatMessage[],
  kept: ReadonlyMap<string, MessageSenderColor> = new Map(),
): Map<string, MessageSenderColor> {
  const colors = new Map(kept);
  const count = (color: MessageSenderColor) =>
    [...colors.values()].filter((used) => used === color).length;
  for (const {sender} of messages) {
    if (!sender || colors.has(sender.id)) continue;
    const least = COLORS.reduce((best, color) => (count(color) < count(best) ? color : best));
    colors.set(sender.id, least);
  }
  return colors;
}
