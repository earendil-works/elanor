import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {useId, useMemo, type CSSProperties, type ReactNode} from 'react';

import {SkeletonText} from '../skeleton/skeleton.tsx';
import {classes} from '../utils/class-names.ts';
import {useTouchPress} from '../utils/use-touch-press.ts';
import {MessageContext, useMessageContext, type MessageContextValue} from './context.ts';

import styles from './message.module.css';

export type MessageAlign = 'start' | 'end';

export interface MessageRootState {
  readonly align: MessageAlign;
  readonly pending: boolean;
}

export interface MessageRootProps extends useRender.ComponentProps<'article', MessageRootState> {
  /** Defaults to `start`. Use `end` for the current person's messages. */
  readonly align?: MessageAlign | undefined;
  /** Fades the bubble for queued messages. Defaults to `false`. */
  readonly pending?: boolean | undefined;
  /**
   * Formatted time, such as `"14:32"`. `Message.Time` displays it and `Message.Text` reserves
   * space for it on the last line.
   */
  readonly time?: string | undefined;
}

function cssString(text: string): string {
  return `"${text.replaceAll(/[\\"]/g, '\\$&').replaceAll(/\r\n|[\n\r\f]/g, '\\a ')}"`;
}

/**
 * An `article` for one message. Use `Message.Bubble` for prompts or render replies directly.
 * `Message.Sender` names the article unless you set `aria-label` or `aria-labelledby`.
 * Translate the default `aria-roledescription`, "message". Renders `data-align`,
 * `data-pending` when pending, and `data-time` when you supply `time`.
 */
export function MessageRoot({
  ref,
  render,
  align = 'start',
  pending = false,
  time,
  ...props
}: MessageRootProps) {
  const senderId = useId();
  const context = useMemo<MessageContextValue>(() => ({senderId, time}), [senderId, time]);
  const named = props['aria-label'] !== undefined || props['aria-labelledby'] !== undefined;
  const style: (CSSProperties & {'--message-time': string}) | undefined =
    time === undefined ? undefined : {'--message-time': cssString(time)};
  const element = useRender({
    defaultTagName: 'article',
    render,
    ref,
    state: {align, pending},
    props: {
      ...mergeProps<'article'>(
        {
          className: styles.root,
          'aria-roledescription': 'message',
          'aria-labelledby': named ? undefined : senderId,
          style,
        },
        props,
      ),
      'data-time': time === undefined ? undefined : '',
    },
  });
  return <MessageContext value={context}>{element}</MessageContext>;
}

export interface MessageBubbleProps extends useRender.ComponentProps<'div'> {}

/**
 * Fits its content up to 85% of the row and `semantic.dimension.size.maxWidth.content.small`.
 * Prose uses the UI typeface. Renders a `div`. Pass it to `ContextMenu.Trigger` as `render`
 * for a message menu. Touch presses set `data-touch-press` and an open menu sets
 * `data-popup-open`. Presses on nested controls leave the bubble still.
 */
export function MessageBubble({ref, render, ...props}: MessageBubbleProps) {
  const touchPress = useTouchPress({fill: 'root'});
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeProps<'div'>(
        {className: styles.bubble, onPointerDown: touchPress.onPointerDown},
        props,
      ),
      'data-touch-press': touchPress.touchPressed ? '' : undefined,
    },
  });
}

/** One of the six sender colors, `semantic.color.text.message.sender.1` to `.6`. */
export type MessageSenderColor = 1 | 2 | 3 | 4 | 5 | 6;

export interface MessageSenderState {
  readonly color: MessageSenderColor | undefined;
}

export interface MessageSenderProps extends Omit<
  useRender.ComponentProps<'div', MessageSenderState>,
  'color' | 'id'
> {
  /** The sender's color. Without it, the name is in the secondary text color. */
  readonly color?: MessageSenderColor | undefined;
}

/**
 * Names `Message.Root` using an ID that Root generates. Long names end in an ellipsis.
 * Renders a `div` with `data-color`. If the name opens something, pass
 * `render={<button type="button" />}`.
 */
export function MessageSender({ref, render, color, ...props}: MessageSenderProps) {
  const {senderId} = useMessageContext('Message.Sender');
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    state: {color},
    props: mergeProps<'div'>({className: styles.sender, id: senderId}, props),
  });
}

export interface MessageQuoteProps extends useRender.ComponentProps<'blockquote'> {}

/** What the message answers, as plain text, cut to two lines. Renders a `blockquote`. */
export function MessageQuote({ref, render, children, ...props}: MessageQuoteProps) {
  return useRender({
    defaultTagName: 'blockquote',
    render,
    ref,
    props: mergeProps<'blockquote'>(
      {className: styles.quote, children: <div className={styles.quoteText}>{children}</div>},
      props,
    ),
  });
}

export interface MessageInfoProps extends useRender.ComponentProps<'div'> {}

/**
 * Put `Message.Status` and `Message.Time` here immediately after `Message.Text`. Renders a
 * `div` on the last line of text or beside the disclosure button. Uses a separate line without
 * `Root`'s `time`, with custom `Time` children, or alongside other content.
 */
export function MessageInfo({ref, render, ...props}: MessageInfoProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.info}, props),
  });
}

export interface MessagePendingIconProps extends Omit<
  useRender.ComponentProps<'span'>,
  'children'
> {}

/** The clock's drawing: a 12px view box, 1.5px round strokes in the current color. */
const clockSvg = {
  viewBox: '0 0 12 12',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
} as const;

const clock = (
  <>
    <svg {...clockSvg}>
      <circle cx="6" cy="6" r="5.25" />
      <line x1="6" y1="6" x2="6" y2="3.75" />
    </svg>
    <svg {...clockSvg} className={styles.hand}>
      <line x1="6" y1="6" x2="6" y2="2.5" />
    </svg>
  </>
);

/**
 * Decorative 12px clock for an unsent message. Put it in `Message.Status` with a `label`.
 * The hand turns once per `semantic.transition.spin` unless the person prefers reduced motion.
 */
export function MessagePendingIcon({ref, render, ...props}: MessagePendingIconProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>(
      {
        className: styles.pendingIcon,
        'aria-hidden': true,
        children: clock,
      },
      props,
    ),
  });
}

/** Whether children render anything: `null`, `undefined` and booleans render nothing. */
function rendersChildren(children: ReactNode): boolean {
  return children !== undefined && children !== null && children !== true && children !== false;
}

export interface MessageTimeProps extends useRender.ComponentProps<'time'> {}

/**
 * Displays `Root`'s `time` in tabular numbers. Pass `dateTime` for the native `time` element.
 * Children override `time`, set `data-children`, and move `Info` to a separate line.
 */
export function MessageTime({ref, render, children, ...props}: MessageTimeProps) {
  const {time} = useMessageContext('Message.Time');
  const own = rendersChildren(children);
  return useRender({
    defaultTagName: 'time',
    render,
    ref,
    props: {
      ...mergeProps<'time'>({className: styles.time, children: own ? children : time}, props),
      'data-children': own ? '' : undefined,
    },
  });
}

export interface MessageActionsProps extends useRender.ComponentProps<'div'> {}

/**
 * Groups icon buttons beside the bubble or at the start of `Message.Footer`. Use
 * `density="default"` beside the bubble. Footer icons are 16px wide. Renders a `div`.
 */
export function MessageActions({ref, render, ...props}: MessageActionsProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.actions}, props),
  });
}

export interface MessageFooterProps extends useRender.ComponentProps<'div'> {}

/**
 * Renders a `div` below the message. Use it for a note below a bubble or for `Message.Actions`
 * and `Message.Time` below a reply.
 */
export function MessageFooter({ref, render, ...props}: MessageFooterProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.footer}, props),
  });
}

export interface MessageSkeletonProps extends Omit<MessageBubbleProps, 'children'> {
  /** Aligns the placeholder like `Message.Root`. Defaults to `start`. */
  readonly align?: MessageAlign | undefined;
  /** Number of placeholder lines. Defaults to 2. The last line is shorter. */
  readonly lines?: number | undefined;
}

/**
 * A loading message: `Message.Root` and `Message.Bubble` with placeholder lines, as wide as a bubble
 * can be. `className`, `style` and `ref` go to the bubble. Hidden from assistive technology: set
 * `aria-busy` on the conversation.
 */
export function MessageSkeleton({align, lines = 2, className, ...props}: MessageSkeletonProps) {
  return (
    <MessageRoot align={align} aria-hidden>
      <MessageBubble className={classes(styles.skeleton, className)} {...props}>
        <SkeletonText lines={lines} />
      </MessageBubble>
    </MessageRoot>
  );
}
