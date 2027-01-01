import {Button as BaseButton} from '@base-ui/react/button';
import {Collapsible as BaseCollapsible} from '@base-ui/react/collapsible';
import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {CloseIcon} from '@earendil-works/elanor-icons-react/close';
import {ErrorIcon} from '@earendil-works/elanor-icons-react/error';
import {ExpandMoreIcon} from '@earendil-works/elanor-icons-react/expand-more';
import {InfoIcon} from '@earendil-works/elanor-icons-react/info';
import {WarningIcon} from '@earendil-works/elanor-icons-react/warning';
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';

import {announce, announcedWords} from '../announce/announce.ts';
import {mergeClassName} from '../utils/class-names.ts';
import {useMergedRef} from '../utils/refs.ts';
import {useHydrating} from '../utils/use-hydrating.ts';
import {useTouchPress} from '../utils/use-touch-press.ts';

import styles from './notice.module.css';

export type NoticeSemantic = 'information' | 'warning' | 'negative';

interface NoticeContextValue {
  readonly state: {readonly live: boolean};
  readonly actions: {readonly close: () => void};
  readonly meta: {
    /**
     * Set by the Root's effect, which runs after its children's: a Count that mounts with the Root
     * leaves its words to the Root's announcement.
     */
    readonly committed: RefObject<boolean>;
  };
}

const NoticeContext = /* @__PURE__ */ createContext<NoticeContextValue | null>(null);

function useNoticeContext(part: string): NoticeContextValue {
  const value = use(NoticeContext);
  if (value === null) throw new Error(`${part} must be inside Notice.Root.`);
  return value;
}

/** Keeps the Trigger's arrow on the line of the title's last word. */
const wordJoiner = '\u2060';

function wordsOf(element: Element | null | undefined): string {
  return announcedWords(element?.textContent?.replaceAll(wordJoiner, '') ?? '');
}

/**
 * What a live notice says when it mounts: its title (not for `information`), then the Count's
 * words, as one message: "Overloaded. Trying again in 8s".
 */
function mountWords(root: Element, semantic: NoticeSemantic): string {
  const title = semantic === 'information' ? '' : wordsOf(root.querySelector(`.${styles.title}`));
  const count = wordsOf(root.querySelector(`.${styles.count}`));
  if (!title || !count) return title || count;
  return /[.!?。？！]$/u.test(title) ? `${title} ${count}` : `${title}. ${count}`;
}

/** The flex column's gap that leaves with `element`; 0 in other layouts, where it stays. */
function flexColumnGap(element: HTMLElement): number {
  const parent = element.parentElement;
  if (!parent) return 0;
  const layout = getComputedStyle(parent);
  if (!layout.display.endsWith('flex') || !layout.flexDirection.startsWith('column')) return 0;
  const inFlow = [...parent.children].some((sibling) => {
    if (sibling === element) return false;
    const style = getComputedStyle(sibling);
    return style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed';
  });
  // A percentage gap isn't pulled up: it depends on the container's size.
  return inFlow && layout.rowGap.endsWith('px') ? parseFloat(layout.rowGap) : 0;
}

/** Waits for the CSS transitions on `element` itself; not its animations, as the glint never ends. */
async function transitionsEnd(element: Element): Promise<void> {
  const transitions = element
    .getAnimations()
    .filter((animation) => animation instanceof CSSTransition);
  await Promise.allSettled(transitions.map((transition) => transition.finished));
}

export interface NoticeRootProps extends BaseCollapsible.Root.Props {
  /** Sets the colors and default icon. Defaults to `information`. */
  readonly semantic?: NoticeSemantic | undefined;
  /** Highlights work in progress and fades out `Notice.Progress`. Defaults to `false`. */
  readonly active?: boolean | undefined;
  /** Defaults to `true`. Set `false` for history to skip the fade-in and announcements. */
  readonly live?: boolean | undefined;
  /** Called once after the close animation. Remove the notice and move focus in this callback. */
  readonly onClose?: (() => void) | undefined;
}

/**
 * A conversation event with optional actions. Renders a `div` without a role. Keep live notices
 * outside live regions to avoid duplicate announcements. `open` controls `Notice.Detail`,
 * not dismissal. Renders `data-notice`, `data-semantic`, `data-active`, `data-live`,
 * `data-closing`, and `data-open` or `data-closed` for the detail.
 */
export function NoticeRoot({
  ref,
  semantic = 'information',
  active = false,
  live = true,
  onClose,
  className,
  children,
  ...props
}: NoticeRootProps) {
  const root = useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRef(ref, root);
  const committed = useRef(false);
  const [closing, setClosing] = useState(false);
  // A page that opens on a notice neither fades it in nor announces it.
  const hydrating = useHydrating();

  useEffect(() => {
    committed.current = true;
    return () => {
      committed.current = false;
    };
  }, []);

  const announceMount = useEffectEvent((element: Element) => {
    if (live) announce(mountWords(element, semantic), element, 'polite');
  });
  const wasActive = useRef<boolean>(undefined);
  useEffect(() => {
    const element = root.current;
    const previous = wasActive.current;
    wasActive.current = active;
    if (!element) return;
    if (previous === undefined) {
      if (!hydrating) announceMount(element);
    } else if (active !== previous && live) {
      const count = element.querySelector(`.${styles.count}`);
      // Without a Count, `active` turning off is the outcome.
      if (count || !active) {
        announce(wordsOf(count ?? element.querySelector(`.${styles.title}`)), element, 'polite');
      }
    }
  }, [active, hydrating, live]);

  const closed = useEffectEvent(() => onClose?.());
  useEffect(() => {
    const element = root.current;
    if (!closing || !element) return undefined;
    let cancelled = false;
    void (async () => {
      await transitionsEnd(element);
      if (cancelled) return;
      element.style.blockSize = getComputedStyle(element).blockSize;
      // Flushes style, so block-size transitions from the fixed height to 0.
      element.getBoundingClientRect();
      element.style.blockSize = '0px';
      element.style.paddingBlock = '0px';
      element.style.borderBlockWidth = '0px';
      element.style.marginBlockStart = '0px';
      element.style.marginBlockEnd = `${-flexColumnGap(element)}px`;
      await transitionsEnd(element);
      if (cancelled) return;
      element.inert = true;
      closed();
    })();
    return () => {
      cancelled = true;
    };
  }, [closing]);

  const context: NoticeContextValue = {
    state: {live},
    actions: {close: () => setClosing(true)},
    meta: {committed},
  };

  return (
    <NoticeContext value={context}>
      <BaseCollapsible.Root
        {...props}
        ref={mergedRef}
        data-semantic={semantic}
        data-active={active ? '' : undefined}
        data-live={live && !hydrating ? '' : undefined}
        data-closing={closing ? '' : undefined}
        data-notice=""
        className={mergeClassName<BaseCollapsible.Root.State>(styles.root, className)}
      >
        {children}
      </BaseCollapsible.Root>
    </NoticeContext>
  );
}

const signs = (
  <>
    <InfoIcon data-sign="information" />
    <WarningIcon data-sign="warning" />
    <ErrorIcon data-sign="negative" />
  </>
);

export interface NoticeIconProps extends useRender.ComponentProps<'span'> {}

/**
 * Shows the icon for `semantic` and cross-fades when it changes. Pass a child to override it.
 * Renders a `span` hidden from screen readers. Describe the event in the title. Renders
 * `data-notice-icon`.
 */
export function NoticeIcon({ref, render, children, ...props}: NoticeIconProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeProps<'span'>(
        {className: styles.icon, 'aria-hidden': true, children: children ?? signs},
        props,
      ),
      'data-notice-icon': '',
    },
  });
}

export interface NoticeTitleProps extends useRender.ComponentProps<'div'> {}

/**
 * A short explanation of what happened. Wraps without truncating. Renders a `div`.
 * Use `Notice.Trigger` instead if you include `Notice.Detail`. Renders `data-notice-title`.
 */
export function NoticeTitle({ref, render, ...props}: NoticeTitleProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {...mergeProps<'div'>({className: styles.title}, props), 'data-notice-title': ''},
  });
}

export interface NoticeTriggerProps extends BaseCollapsible.Trigger.Props {}

/**
 * Replaces `Notice.Title` with a button that toggles `Notice.Detail`. The arrow follows the last
 * word and rotates on open. A `div` wraps the button. Props, `ref`, and `render` go to the button.
 * Renders `data-notice-trigger`.
 */
export function NoticeTrigger({className, children, ...props}: NoticeTriggerProps) {
  return (
    <div className={styles.title}>
      <BaseCollapsible.Trigger
        {...props}
        data-notice-trigger=""
        className={mergeClassName<BaseCollapsible.Trigger.State>(styles.trigger, className)}
      >
        {children}
        <span className={styles.glue}>
          {wordJoiner}
          <ExpandMoreIcon className={styles.arrow} />
        </span>
      </BaseCollapsible.Trigger>
    </div>
  );
}

export interface NoticeActionsProps extends useRender.ComponentProps<'div'> {}

/**
 * Groups one or two `Notice.Action` buttons. They move below the title if it would have less
 * than `semantic.dimension.size.minWidth.notice.title` available. Renders a `div` with
 * `data-notice-actions`.
 */
export function NoticeActions({ref, render, ...props}: NoticeActionsProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {...mergeProps<'div'>({className: styles.actions}, props), 'data-notice-actions': ''},
  });
}

export interface NoticeActionProps extends BaseButton.Props {}

/**
 * Text button for an action such as retrying. Handle it in `onClick`. Renders a `button` with
 * `type="button"` and `data-touch-press` during a touch press. Renders `data-notice-action`.
 */
export function NoticeAction({ref, type = 'button', className, ...props}: NoticeActionProps) {
  const touchPress = useTouchPress({fill: 'root'});
  return (
    <BaseButton
      {...mergeProps<typeof BaseButton>({onPointerDown: touchPress.onPointerDown}, props)}
      ref={ref}
      type={type}
      data-touch-press={touchPress.touchPressed ? '' : undefined}
      data-notice-action=""
      className={mergeClassName<BaseButton.State>(styles.action, className)}
    />
  );
}

export interface NoticeCountProps extends useRender.ComponentProps<'span'> {
  /** Your words for the wait, such as "Trying again in 8s". Notice doesn't format time. */
  readonly children?: ReactNode;
}

/**
 * Countdown text in tabular numbers instead of `Notice.Actions`. Update the text yourself.
 * A live notice announces the count when it appears and when `active` changes, not on every
 * tick. Renders a `span` with `data-notice-count`.
 */
export function NoticeCount({ref = null, render, ...props}: NoticeCountProps) {
  const {state, meta} = useNoticeContext('Notice.Count');
  const count = useRef<HTMLSpanElement>(null);
  const appeared = useEffectEvent(() => {
    const element = count.current;
    if (meta.committed.current && state.live && element)
      announce(wordsOf(element), element, 'polite');
  });
  // Later words are the Root's to announce.
  useEffect(() => {
    appeared();
  }, []);
  return useRender({
    defaultTagName: 'span',
    render,
    ref: [ref, count],
    props: {...mergeProps<'span'>({className: styles.count}, props), 'data-notice-count': ''},
  });
}

export interface NoticeProgressProps extends useRender.ComponentProps<'span'> {
  /** When the wait started, in milliseconds since the epoch, as `Date.now()` gives it. */
  readonly start: number;
  /** When the wait ends, in milliseconds since the epoch, as `Date.now()` gives it. */
  readonly end: number;
}

/**
 * Shades the elapsed fraction of the wait between `start` and `end`. Fades out when `active`.
 * Hidden if `end` is at or before `start`, with reduced motion, or in forced colors. Renders
 * a `span` hidden from screen readers. Renders `data-notice-progress`.
 */
export function NoticeProgress({ref = null, render, start, end, ...props}: NoticeProgressProps) {
  const shade = useRef<HTMLSpanElement>(null);
  // Before paint: the server can't know the time, so it renders the shade empty.
  useLayoutEffect(() => {
    const element = shade.current;
    if (!element) return undefined;
    const growth = element.animate([{scale: '0 1'}, {scale: '1 1'}], {
      duration: end - start,
      delay: start - Date.now(),
      easing: 'linear',
      fill: 'both',
    });
    return () => growth.cancel();
  }, [start, end]);
  const element = useRender({
    defaultTagName: 'span',
    render,
    ref: [ref, shade],
    props: {
      ...mergeProps<'span'>({className: styles.progress, 'aria-hidden': true}, props),
      'data-notice-progress': '',
    },
  });
  return end > start ? element : null;
}

export interface NoticeCloseProps extends BaseButton.Props {}

/**
 * Hides the notice, then calls `Root`'s `onClose`. Remove the notice and restore focus there.
 * Renders a `button` with `type="button"` and `data-touch-press` during a touch press.
 * Set `aria-label` to replace the default name, "Close". Renders `data-notice-close`.
 */
export function NoticeClose({
  ref,
  type = 'button',
  className,
  children,
  'aria-label': ariaLabel = 'Close',
  ...props
}: NoticeCloseProps) {
  const {actions} = useNoticeContext('Notice.Close');
  // `::before`: the fill is as large as the icon, smaller than the button.
  const touchPress = useTouchPress({fill: '::before'});
  return (
    <BaseButton
      {...mergeProps<typeof BaseButton>(
        {onPointerDown: touchPress.onPointerDown, onClick: actions.close},
        props,
      )}
      ref={ref}
      type={type}
      aria-label={ariaLabel}
      data-touch-press={touchPress.touchPressed ? '' : undefined}
      data-notice-close=""
      className={mergeClassName<BaseButton.State>(styles.close, className)}
    >
      {children ?? <CloseIcon />}
    </BaseButton>
  );
}

export interface NoticeDetailProps extends BaseCollapsible.Panel.Props {}

/**
 * Extra information below the title. Use `Notice.Trigger` to toggle it. Put error codes in
 * `code`. Renders a `Collapsible.Panel` with a `div` inside. Unmounts when closed by default.
 * Renders `data-notice-detail`.
 */
export function NoticeDetail({className, children, ...props}: NoticeDetailProps) {
  return (
    <BaseCollapsible.Panel
      {...props}
      data-notice-detail=""
      className={mergeClassName<BaseCollapsible.Panel.State>(styles.detail, className)}
    >
      <div className={styles.detailContent}>{children}</div>
    </BaseCollapsible.Panel>
  );
}
