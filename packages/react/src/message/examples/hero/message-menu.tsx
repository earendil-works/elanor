import {CallSplitIcon, ContentCopyIcon, FormatQuoteIcon} from '@earendil-works/elanor-icons-react';
import {ContextMenu, Message} from '@earendil-works/elanor-react';
import {useRef, useState, type ReactNode} from 'react';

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
  readonly children: ReactNode;
}

/** The bubble as the trigger of the message's menu. */
export function MessageMenu({text, onQuote, onBranch, children}: MessageMenuProps) {
  const bubble = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState('');
  return (
    <ContextMenu.Root
      // Read the selection as the menu opens: the items depend on it.
      onOpenChange={(open) => {
        if (open) setSelection(selectedText(bubble.current));
      }}
    >
      <ContextMenu.Trigger render={<Message.Bubble ref={bubble} />}>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner>
          <ContextMenu.Popup>
            <ContextMenu.Item
              icon={<ContentCopyIcon />}
              onClick={() => void navigator.clipboard.writeText(selection || text)}
            >
              {selection ? 'Copy' : 'Copy message'}
            </ContextMenu.Item>
            <ContextMenu.Item icon={<FormatQuoteIcon />} onClick={() => onQuote(selection || text)}>
              Quote
            </ContextMenu.Item>
            {selection ? null : (
              <ContextMenu.Item icon={<CallSplitIcon />} onClick={onBranch}>
                Branch
              </ContextMenu.Item>
            )}
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
