import {mergeProps} from '@base-ui/react/merge-props';
import {Popover as BasePopover} from '@base-ui/react/popover';
import {useRender} from '@base-ui/react/use-render';
import {useState, type ReactNode} from 'react';

import tooltipStyles from '../tooltip/tooltip.module.css';
import styles from './message.module.css';

/** Base UI Tooltip's default delay. */
const HINT_DELAY_MS = 600;

interface MessageStatusOwnProps extends Omit<useRender.ComponentProps<'span'>, 'children'> {}

interface MessageStatusHintProps extends MessageStatusOwnProps {
  /** What the status means, also the button's name. */
  readonly label: string;
  /** The icon, such as `Message.PendingIcon`. */
  readonly children: ReactNode;
}

interface MessageStatusRoomProps extends MessageStatusOwnProps {
  readonly label?: undefined;
  readonly children?: undefined;
}

/** `label` and an icon together, or neither: the empty room. */
export type MessageStatusProps = MessageStatusHintProps | MessageStatusRoomProps;

/**
 * A 12px slot before the time, a `span`. With `label` and an icon it holds a button named by the
 * label, showing it as a hint on hover, focus and tap (a Popover, since a Tooltip ignores touch).
 * Without, it is empty and keeps the room, hidden from assistive technology.
 */
export function MessageStatus(props: MessageStatusProps) {
  return props.label === undefined ? (
    <MessageStatusRoom {...props} />
  ) : (
    <MessageStatusHint {...props} />
  );
}

function MessageStatusRoom({ref, render, ...props}: MessageStatusRoomProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>({className: styles.status, 'aria-hidden': true}, props),
  });
}

function MessageStatusHint({ref, render, label, children, ...props}: MessageStatusHintProps) {
  const [open, setOpen] = useState(false);
  // The slot holds the trigger, so what Base UI renders beside an open trigger (its focus guards)
  // stays inside it: Info's children remain Status and Time.
  const popover = (
    <BasePopover.Root open={open} onOpenChange={setOpen}>
      <BasePopover.Trigger
        openOnHover
        delay={HINT_DELAY_MS}
        className={styles.hint}
        aria-label={label}
        // A Tooltip opens on keyboard focus, not on the focus a press gives.
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
      >
        {children}
      </BasePopover.Trigger>
      <BasePopover.Portal>
        {/* As a Tooltip's: above, clear of the focus ring. */}
        <BasePopover.Positioner side="top" sideOffset={4}>
          <BasePopover.Popup
            className={tooltipStyles.popup}
            initialFocus={false}
            finalFocus={false}
          >
            {label}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>({className: styles.status, children: popover}, props),
  });
}
