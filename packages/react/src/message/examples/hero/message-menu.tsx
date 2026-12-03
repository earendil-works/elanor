import {
  AddCommentIcon,
  CallSplitIcon,
  ContentCopyIcon,
  FormatQuoteIcon,
  OpenInNewIcon,
} from '@earendil-works/elanor-icons-react';
import {ContextMenu, Message} from '@earendil-works/elanor-react';
import {useRef, useState, type ReactNode} from 'react';

import type {FilePart} from './conversation.ts';

/** The text selected inside `element`, or an empty string. */
function selectedText(element: HTMLElement | null): string {
  const selection = window.getSelection();
  if (!element || !selection || selection.isCollapsed) return '';
  const inside = element.contains(selection.anchorNode) && element.contains(selection.focusNode);
  return inside ? selection.toString() : '';
}

interface MessageMenuProps {
  /** The whole message as text, for Copy message. */
  readonly text: string;
  readonly onQuote: (text: string) => void;
  readonly onBranch: () => void;
  /** The message's files: a press on one's chip, by its `data-file`, gets its items. */
  readonly files: readonly FilePart[];
  readonly onAddFile: (file: FilePart) => void;
  readonly onOpenFile: (file: FilePart) => void;
  readonly children: ReactNode;
}

/** The bubble as the trigger of the message's menu, or of a file chip's in it. */
export function MessageMenu({
  text,
  onQuote,
  onBranch,
  files,
  onAddFile,
  onOpenFile,
  children,
}: MessageMenuProps) {
  const bubble = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState('');
  const [file, setFile] = useState<FilePart>();
  return (
    <ContextMenu.Root
      // Read the press and the selection as the menu opens: the items depend on them.
      onOpenChange={(open, {event}) => {
        if (!open) return;
        const chip =
          event.target instanceof Element ? event.target.closest<HTMLElement>('[data-file]') : null;
        setFile(files.find(({id}) => id === chip?.dataset.file));
        setSelection(selectedText(bubble.current));
      }}
    >
      <ContextMenu.Trigger render={<Message.Bubble ref={bubble} />}>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner>
          <ContextMenu.Popup>
            {file === undefined ? (
              <>
                <ContextMenu.Item
                  icon={<ContentCopyIcon />}
                  onClick={() => void navigator.clipboard.writeText(selection || text)}
                >
                  {selection ? 'Copy' : 'Copy message'}
                </ContextMenu.Item>
                <ContextMenu.Item
                  icon={<FormatQuoteIcon />}
                  onClick={() => onQuote(selection || text)}
                >
                  Quote
                </ContextMenu.Item>
                {selection ? null : (
                  <ContextMenu.Item icon={<CallSplitIcon />} onClick={onBranch}>
                    Branch
                  </ContextMenu.Item>
                )}
              </>
            ) : (
              <>
                <ContextMenu.Item icon={<AddCommentIcon />} onClick={() => onAddFile(file)}>
                  Add to message
                </ContextMenu.Item>
                <ContextMenu.Item icon={<OpenInNewIcon />} onClick={() => onOpenFile(file)}>
                  Open
                </ContextMenu.Item>
              </>
            )}
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
