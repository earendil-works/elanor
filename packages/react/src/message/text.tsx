import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {useId, useLayoutEffect, useRef, useState} from 'react';

import {durationMs} from '../utils/css.ts';

import styles from './message.module.css';

/** Matches the `12lh` clamp in message.module.css. */
const LINES = 12;

export interface MessageTextState {
  /** Longer than 12 lines. */
  readonly truncated: boolean;
  /** A cut text is shown whole. */
  readonly expanded: boolean;
}

export interface MessageTextProps extends useRender.ComponentProps<'div', MessageTextState> {
  /** The button that shows a cut text whole. */
  readonly showMoreLabel?: string | undefined;
  /** The button that cuts it again. */
  readonly showLessLabel?: string | undefined;
}

/** A toggle in progress: the heights it moves between, and Show less's place on screen. */
interface Toggle {
  readonly from: number;
  readonly to: number;
  readonly buttonTop: number | undefined;
}

/** A Text's last measured heights: the whole body, room included, and 12 lines. */
interface Heights {
  body: number;
  clip: number;
}

interface Measured {
  readonly heights: Heights;
  readonly decide: () => void;
}

/**
 * Whether the heights alone cut the text: where more than half a line of it is hidden. The room
 * adds at most a line, so in that band they can't tell (`undefined`), and the last line decides.
 */
function cutByHeights({body, clip}: Heights): boolean | undefined {
  // No reference yet, such as without `lh` or in a skipped subtree: decided again once it has a size.
  if (clip === 0) return false;
  const line = clip / LINES;
  const hidden = body - clip;
  if (hidden > line * 1.5) return true;
  if (hidden > line / 2) return undefined;
  return false;
}

const parts = new WeakMap<Element, {readonly measured: Measured; readonly part: keyof Heights}>();
let observer: ResizeObserver | undefined;

/**
 * Decides once per Text and batch, from the entries' sizes. At module level: created in observe(), it
 * would share that call's closure context with the cleanup and keep the first Text's elements alive.
 */
function onResize(entries: readonly ResizeObserverEntry[]): void {
  const changed = new Set<Measured>();
  for (const entry of entries) {
    const owner = parts.get(entry.target);
    const size = entry.borderBoxSize[0]?.blockSize;
    if (!owner || size === undefined) continue;
    const {measured, part} = owner;
    // Outside the band, a new width at the same heights changes nothing.
    if (measured.heights[part] === size && cutByHeights(measured.heights) !== undefined) continue;
    measured.heights[part] = size;
    changed.add(measured);
  }
  for (const measured of changed) measured.decide();
}

/** One observer for every Text. */
function observe(body: Element, clip: Element, measured: Measured): () => void {
  observer ??= new ResizeObserver(onResize);
  parts.set(body, {measured, part: 'body'});
  parts.set(clip, {measured, part: 'clip'});
  observer.observe(body);
  observer.observe(clip);
  return () => {
    observer?.unobserve(body);
    observer?.unobserve(clip);
    parts.delete(body);
    parts.delete(clip);
  };
}

/**
 * How far the box of the text's last line reaches past `clip`, from a Range on the last text
 * node: read-only, and unlike the body's height, without Info's room.
 */
function lastLineOverflow(
  body: HTMLElement,
  clip: HTMLElement,
  limit: number,
  line: number,
): number {
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  let last = walker.lastChild();
  while (last && !last.textContent?.trim()) last = walker.previousNode();
  if (!last) return 0;
  const range = document.createRange();
  range.selectNodeContents(last);
  const rects = range.getClientRects();
  const rect = rects[rects.length - 1];
  if (!rect) return 0;
  // The reference starts where the body does; rects are scaled with the bubble under a finger,
  // its measured height isn't.
  const box = clip.getBoundingClientRect();
  const scale = box.height / limit || 1;
  return ((rect.top + rect.bottom) / 2 - box.top) / scale + line / 2 - limit;
}

/**
 * Any content: text, Chips, Mentions, `Message.Quote`. Past 12 lines it shows 12, the last fading
 * out, with Show more below. Only the height is limited, so find in page, copying and assistive
 * technology get the whole text. Renders a `div` with `data-truncated` and `data-expanded`,
 * followed by the button.
 */
export function MessageText({
  ref = null,
  render,
  showMoreLabel = 'Show more',
  showLessLabel = 'Show less',
  id,
  children,
  ...props
}: MessageTextProps) {
  const generatedId = useId();
  const textId = id ?? generatedId;
  const textRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<HTMLSpanElement>(null);
  const measuredRef = useRef<Measured>(undefined);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const toggle = useRef<Toggle>(undefined);
  const [truncated, setTruncated] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const clip = clipRef.current;
    if (!body || !clip) return undefined;
    const measured: Measured = {
      // Read only, now, so the first paint is cut: with no writes between, every Text shares one
      // layout.
      heights: {
        body: body.getBoundingClientRect().height,
        clip: clip.getBoundingClientRect().height,
      },
      decide: () => {
        const {clip: limit} = measured.heights;
        const line = limit / LINES;
        const long =
          cutByHeights(measured.heights) ?? lastLineOverflow(body, clip, limit, line) > line / 2;
        setTruncated(long);
        if (!long) setExpanded(false);
      },
    };
    measuredRef.current = measured;
    measured.decide();
    // The observer's updates land a frame later: `flushSync` there would resize ancestors other
    // observers watch and fire "ResizeObserver loop completed" errors.
    return observe(body, clip, measured);
  }, []);

  const childrenSeen = useRef(false);
  useLayoutEffect(() => {
    // The mount effect has just decided for these children.
    if (!childrenSeen.current) {
      childrenSeen.current = true;
      return;
    }
    const measured = measuredRef.current;
    // New content at the same heights, which the observer doesn't report: only in the band near
    // the limit can it change the cut.
    if (measured && cutByHeights(measured.heights) === undefined) measured.decide();
  }, [children]);

  useLayoutEffect(() => {
    const text = textRef.current;
    const button = buttonRef.current;
    const started = toggle.current;
    toggle.current = undefined;
    if (!text || !button || !started) return undefined;
    const style = getComputedStyle(text);
    const animation = text.animate(
      {maxBlockSize: [`${started.from}px`, `${started.to}px`]},
      {
        duration: durationMs(
          style.getPropertyValue('--semantic-transition-movement-disclosure-duration'),
        ),
        easing: style.getPropertyValue('--semantic-transition-movement-disclosure-timing-function'),
      },
    );
    let frame = 0;
    const {buttonTop} = started;
    if (buttonTop !== undefined) {
      const scroller = scrollContainer(button);
      // Every frame of the movement, so Show less stays under the pointer as the text closes.
      const follow = () => {
        // Instant, also where the page scrolls smoothly.
        scroller.scrollBy({
          top: button.getBoundingClientRect().top - buttonTop,
          behavior: 'instant',
        });
        if (animation.playState === 'running') frame = requestAnimationFrame(follow);
      };
      follow();
    }
    return () => {
      cancelAnimationFrame(frame);
      animation.cancel();
    };
  }, [expanded]);

  const onToggle = () => {
    const {body, clip} = measuredRef.current?.heights ?? {body: 0, clip: 0};
    toggle.current = {
      from: expanded ? body : clip,
      to: expanded ? clip : body,
      buttonTop: expanded ? buttonRef.current?.getBoundingClientRect().top : undefined,
    };
    setExpanded(!expanded);
  };

  const element = useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, textRef],
    state: {truncated, expanded},
    props: mergeProps<'div'>(
      {
        className: styles.text,
        id: textId,
        children: (
          <>
            <span ref={clipRef} className={styles.clip} aria-hidden />
            <div ref={bodyRef} className={styles.body}>
              {children}
            </div>
          </>
        ),
      },
      props,
    ),
  });
  return (
    <>
      {element}
      {truncated ? (
        // A line in the text's type: the button shares Info's baseline, and the line keeps its room.
        <div className={styles.toggle}>
          <button
            ref={buttonRef}
            type="button"
            className={styles.more}
            aria-expanded={expanded}
            aria-controls={textId}
            onClick={onToggle}
          >
            {expanded ? showLessLabel : showMoreLabel}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** The nearest ancestor a person can scroll, or the page. */
function scrollContainer(element: Element): Element {
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (at.scrollHeight <= at.clientHeight) continue;
    const {overflowY} = getComputedStyle(at);
    if (overflowY === 'auto' || overflowY === 'scroll') return at;
  }
  return document.scrollingElement ?? document.documentElement;
}
