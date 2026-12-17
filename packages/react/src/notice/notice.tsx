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
  /**
   * The kind of event: `information`, `warning` or `negative`. Sets the fill, the colors and the
   * Icon's sign. A change blends the colors.
   */
  readonly semantic?: NoticeSemantic | undefined;
  /**
   * Whether what the notice is about still goes on, such as a request trying again. A glint
   * drifts across the fill while it is, and the Progress fades out.
   */
  readonly active?: boolean | undefined;
  /**
   * Whether the notice reaches the page while the person watches. With `false`, such as for
   * history or a conversation opened again, it doesn't fade in and announces nothing.
   */
  readonly live?: boolean | undefined;
  /**
   * Called once after a person presses `Notice.Close` and the notice has faded out and closed its
   * space. Stop rendering the notice here and move focus, such as to your composer.
   */
  readonly onClose?: (() => void) | undefined;
}

/**
 * A tinted callout about an event in a conversation that a person may act on, such as an error
 * with Try again. Holds, in this order, a `Notice.Icon`, a `Notice.Title` or `Notice.Trigger`,
 * optional `Notice.Actions` or a `Notice.Count`, an optional `Notice.Close` and an optional
 * `Notice.Detail`. Renders a Base UI Collapsible root, a `div` without a role, with
 * `data-semantic`, `data-active`, `data-live` while it can fade in, `data-closing` while it fades
 * out and closes its space, and Collapsible's `data-open` or `data-closed` for the Detail.
 *
 * While `live`, announces politely what changes, with words from the page; the docs page's History
 * section lists when. Don't put notices in a live region: they would be read twice.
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
 * The sign before the title, hidden from screen readers: the title tells it. Without children,
 * the sign of the Root's `semantic` (information, warning or error), which cross-fades when it
 * changes. Pass an icon as its child to show another, such as `SyncIcon` while a request tries
 * again. Renders a `span`.
 */
export function NoticeIcon({ref, render, children, ...props}: NoticeIconProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeProps<'span'>(
      {className: styles.icon, 'aria-hidden': true, children: children ?? signs},
      props,
    ),
  });
}

export interface NoticeTitleProps extends useRender.ComponentProps<'div'> {}

/**
 * What happened, in a few words, such as "Overloaded". Wraps onto more lines and is never cut
 * short. Use `Notice.Trigger` instead when the notice has a `Notice.Detail`. Renders a `div`.
 */
export function NoticeTitle({ref, render, ...props}: NoticeTitleProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.title}, props),
  });
}

export interface NoticeTriggerProps extends BaseCollapsible.Trigger.Props {}

/**
 * The title as a button that opens and closes the `Notice.Detail`, with an arrow after its last
 * word that turns while the Detail is open. Use it instead of `Notice.Title`. Renders a `div` that
 * lays out the title, holding a Base UI `Collapsible.Trigger`: a `button` that gets your props,
 * `ref` and `render`.
 */
export function NoticeTrigger({className, children, ...props}: NoticeTriggerProps) {
  return (
    <div className={styles.title}>
      <BaseCollapsible.Trigger
        {...props}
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
 * Holds one or two `Notice.Action`s at the end of the title's first line. When less than
 * `semantic.dimension.size.minWidth.notice.title` is left for the title beside them, they move to
 * a row below it, lined up with its words. Renders a `div`.
 */
export function NoticeActions({ref, render, ...props}: NoticeActionsProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.actions}, props),
  });
}

export interface NoticeActionProps extends BaseButton.Props {}

/**
 * Something a person can do about the event, such as Try again: a text button in the notice's
 * colors that fills under the pointer and while pressed. Renders a `button` with `type="button"`
 * and `data-touch-press` while a finger is on it.
 */
export function NoticeAction({ref, type = 'button', className, ...props}: NoticeActionProps) {
  const touchPress = useTouchPress({fill: 'root'});
  return (
    <BaseButton
      {...mergeProps<typeof BaseButton>({onPointerDown: touchPress.onPointerDown}, props)}
      ref={ref}
      type={type}
      data-touch-press={touchPress.touchPressed ? '' : undefined}
      className={mergeClassName<BaseButton.State>(styles.action, className)}
    />
  );
}

export interface NoticeCountProps extends useRender.ComponentProps<'span'> {
  /** Your words for the wait, such as "Trying again in 8s". Notice doesn't format time. */
  readonly children?: ReactNode;
}

/**
 * How long until something happens, such as "Trying again in 8s", in place of the Actions, in
 * tabular figures. Announced when it appears on a mounted notice and when the Root's `active`
 * turns on or off, never as its number changes. Renders a `span`.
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
    props: mergeProps<'span'>({className: styles.count}, props),
  });
}

export interface NoticeProgressProps extends useRender.ComponentProps<'span'> {
  /** When the wait started, in milliseconds since the epoch, as `Date.now()` gives it. */
  readonly start: number;
  /** When the wait ends, in milliseconds since the epoch, as `Date.now()` gives it. */
  readonly end: number;
}

/**
 * A shade that grows across the fill from `start` to `end`, behind the content, hidden from
 * screen readers. Mounted during the wait, such as after a page opens, it starts at the share
 * that's over. Fades out when the Root turns `active`. Draws nothing when `end` isn't after
 * `start`, when a person prefers reduced motion, and in forced colors. Renders a `span`.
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
    props: mergeProps<'span'>({className: styles.progress, 'aria-hidden': true}, props),
  });
  return end > start ? element : null;
}

export interface NoticeCloseProps extends BaseButton.Props {}

/**
 * Closes the notice: it fades out, its space closes, then the Root calls `onClose`. Give the Root
 * an `onClose` that stops rendering the notice: Close only hides it. Sits at the end of the first
 * line. Named "Close" unless you set `aria-label`. Renders a `button` with
 * `type="button"` and `data-touch-press` while a finger is on it.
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
      className={mergeClassName<BaseButton.State>(styles.close, className)}
    >
      {children ?? <CloseIcon />}
    </BaseButton>
  );
}

export interface NoticeDetailProps extends BaseCollapsible.Panel.Props {}

/**
 * More about the event below the title, such as its cause and an error code, in smaller,
 * secondary text and lined up with the title. Opened by `Notice.Trigger`; grows and shrinks, and
 * isn't in the page while closed. Put paragraphs in it, and codes in `code`. Renders a Base UI
 * `Collapsible.Panel` holding a `div`.
 */
export function NoticeDetail({className, children, ...props}: NoticeDetailProps) {
  return (
    <BaseCollapsible.Panel
      {...props}
      className={mergeClassName<BaseCollapsible.Panel.State>(styles.detail, className)}
    >
      <div className={styles.detailContent}>{children}</div>
    </BaseCollapsible.Panel>
  );
}
