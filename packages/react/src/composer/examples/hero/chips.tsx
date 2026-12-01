import {
  ContentPasteIcon,
  DescriptionIcon,
  TerminalIcon,
  UploadIcon,
} from '@earendil-works/elanor-icons-react';
import {Chip, Composer, Mention, Tooltip, type ComposerValue} from '@earendil-works/elanor-react';
import type {ReactElement, ReactNode} from 'react';

import {useUpload} from './uploads.tsx';

import styles from '../composer.module.css';

/** What a chip in the message stands for. */
export type MessageChip =
  | {
      readonly kind: 'mention';
      readonly id: string;
      /** Without the @, such as `ann`. */
      readonly label: string;
      readonly name: string;
      readonly agent: boolean;
    }
  | {readonly kind: 'file'; readonly id: string; readonly label: string; readonly path: string}
  | {
      readonly kind: 'command';
      readonly id: string;
      readonly label: string;
      readonly description: string;
    }
  | {
      readonly kind: 'upload';
      readonly id: string;
      readonly label: string;
      readonly uploadId: string;
    }
  | {readonly kind: 'paste'; readonly id: string; readonly label: string; readonly text: string};

export type Message = ComposerValue<MessageChip>;

export const chipText = (chip: MessageChip) => {
  switch (chip.kind) {
    case 'mention':
      return `@${chip.label}`;
    case 'file':
      return `@${chip.path}`;
    case 'command':
      return `/${chip.label}`;
    case 'upload':
      return `@uploads/${chip.label}`;
    case 'paste':
      return chip.text;
  }
};

// Root calls `toText` when it renders, not when an upload changes, so it reads only the chips.
export const toText = (value: Message) => Composer.valueToText(value, chipText);

/** More lines than the prompt shows at once. */
const MAX_LINES = 10;

export const getPastedValue = (text: string): Message => {
  const lines = text.split('\n').length;
  if (lines <= MAX_LINES) return [text];
  return [{kind: 'paste', id: crypto.randomUUID(), label: `${lines} lines`, text}];
};

// A pasted text is costly to lose: the first Backspace selects it. A mention or a file turns back
// into its text, where the suggestions list opens on it again.
export const chipDeletion = (chip: MessageChip) =>
  chip.kind === 'paste'
    ? 'select'
    : chip.kind === 'mention' || chip.kind === 'file'
      ? 'revert'
      : 'whole';

// A mention is quick to type again, so it's never selected: the caret moves past it in one press.
export const chipSelectable = (chip: MessageChip) => chip.kind !== 'mention';

// What a chip is, for screen readers: tooltips open for a pointer only.
export const describeChip = (chip: MessageChip) => {
  switch (chip.kind) {
    case 'mention':
      return chip.agent ? 'agent' : 'person';
    case 'file':
      return `file, ${chip.path}`;
    case 'command':
      return `command, ${chip.description}`;
    case 'upload':
      return 'file';
    case 'paste':
      return 'pasted text';
  }
};

interface TooltipChipProps {
  readonly tooltip: ReactNode;
  /** The chip, a soft, compact `Chip.Root` unless you pass another, such as a `Mention`. */
  readonly render?: ReactElement;
  readonly children: ReactNode;
}

/** A chip with a tooltip, for a pointer: the prompt shows no chip's text on hover. */
function TooltipChip({
  tooltip,
  render = <Chip.Root variant="soft" density="compact" />,
  children,
}: TooltipChipProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={render}>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner>
          <Tooltip.Popup className={styles.lines}>{tooltip}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** Renders again only when its own upload changes, such as a progress tick. */
function UploadChip({chip}: {chip: Extract<MessageChip, {kind: 'upload'}>}) {
  const upload = useUpload(chip.uploadId);
  const content = (
    <>
      <Chip.Icon>
        <UploadIcon />
      </Chip.Icon>
      <Chip.Label>Upload</Chip.Label>
      <Chip.Separator />
      <Chip.Label>{chip.label}</Chip.Label>
      {upload?.state === 'uploading' ? (
        <Chip.Progress value={upload.progress} aria-label={`Uploading ${chip.label}`} />
      ) : null}
      {upload?.state === 'failed' ? (
        // Here, not in `getChipDescription`: the prompt reads that when it places the chip in the
        // text, which a failure doesn't do.
        <span className={styles.visuallyHidden}>{`, ${upload.error}`}</span>
      ) : null}
    </>
  );
  return upload?.state === 'failed' ? (
    <TooltipChip
      tooltip={upload.error}
      render={<Chip.Root variant="soft" density="compact" semantic="negative" />}
    >
      {content}
    </TooltipChip>
  ) : (
    <Chip.Root variant="soft" density="compact">
      {content}
    </Chip.Root>
  );
}

const mentionTooltip = (chip: Extract<MessageChip, {kind: 'mention'}>) =>
  `${chip.name} · ${chip.agent ? 'agent' : 'in the session now'}`;

// Outside a component, so it stays one function and the chips don't render again.
export const renderChip = (chip: MessageChip) => {
  switch (chip.kind) {
    case 'mention':
      return (
        <TooltipChip tooltip={mentionTooltip(chip)} render={<Mention />}>
          {`@${chip.label}`}
        </TooltipChip>
      );
    case 'file':
      return (
        <TooltipChip tooltip={chip.path}>
          <Chip.Icon>
            <DescriptionIcon />
          </Chip.Icon>
          <Chip.Label>{chip.label}</Chip.Label>
        </TooltipChip>
      );
    case 'command':
      return (
        <TooltipChip tooltip={chip.description}>
          <Chip.Icon>
            <TerminalIcon />
          </Chip.Icon>
          <Chip.Label>{`/${chip.label}`}</Chip.Label>
        </TooltipChip>
      );
    case 'upload':
      return <UploadChip chip={chip} />;
    case 'paste':
      return (
        <TooltipChip tooltip={chip.text.split('\n').slice(0, 3).join('\n')}>
          <Chip.Icon>
            <ContentPasteIcon />
          </Chip.Icon>
          <Chip.Label>Pasted</Chip.Label>
          <Chip.Separator />
          <Chip.Label>{chip.label}</Chip.Label>
        </TooltipChip>
      );
  }
};
