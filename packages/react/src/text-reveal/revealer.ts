// TextReveal's loop: one animation frame loop per revealing Root that decides how much of the text
// that arrived shows, and paints the rest unseen. React renders the text as it arrives; the loop
// reads the DOM and paints over it, and never asks React for anything.
//
// - Hiding: the CSS Custom Highlight API. One range from the reveal point to the end is painted
//   `color: transparent`, so the text keeps its place in the layout: a word takes its whole width
//   from its first letter, and nothing moves. The letters shown in the last fade are six more
//   ranges, six steps of transparency.
// - Without highlights: a mask on the Root, over the lines above the reveal point and its own line
//   up to the point, fading out at its end. It adds no element to the text: wrapping letters would
//   split React's text nodes, and React's next update would write the text twice.
// - Finding new text: a MutationObserver, whose callback runs before the browser paints what React
//   added, so new text never shows before it's hidden.

import {durationMs} from '../utils/css.ts';
import {stateOf, type RevealState, type TextRevealHandle} from './handle.ts';
import {nextSpeed, type Pace} from './pace.ts';

/** Where the reveal starts: after the text there when it starts, or at the text's start. */
export type TextRevealFrom = 'now' | 'start';

/** One element of the reveal contract, where it starts and ends in the text's characters. */
interface Mark {
  readonly element: HTMLElement;
  readonly kind: 'whole' | 'with-next' | 'hold';
  readonly start: number;
  readonly end: number;
  /** A drawing (`data-state`), such as a formula or a picture: waited for while `loading`. */
  readonly drawing: boolean;
}

/** The page's highlights the reveal adds its ranges to: the hidden rest, then the fade's steps. */
const HIDDEN = 'elanor-reveal-hidden';
const FADES = [0, 1, 2, 3, 4, 5].map((step) => `elanor-reveal-fade-${step}`);
/** The longest step a frame takes, so the first frame after a pause doesn't jump. */
const LONGEST_FRAME = 100;
const reducedMotion = '(prefers-reduced-motion: reduce)';

/** Reveals the text in `root`, keeping its point in `handle`'s state. */
export class Revealer {
  readonly #root: HTMLElement;
  readonly #state: RevealState;
  readonly #highlights = globalThis.CSS?.highlights;
  readonly #reduced = matchMedia(reducedMotion);
  readonly #observer = new MutationObserver(() => this.#changed());
  readonly #pace: Pace;
  readonly #hidden = new Range();
  readonly #fades = FADES.map(() => new Range());
  /** The elements whose letters fade, given their own color (see `#tint`). */
  readonly #tinted = new Set<HTMLElement>();
  #texts: Text[] = [];
  #starts: number[] = [];
  #total = 0;
  #marks: Mark[] = [];
  /** The first mark that doesn't show yet. */
  #next = 0;
  /** Where the pace has reached, and what shows: past a whole element the cursor is in. */
  #cursor = 0;
  #visible = 0;
  #wholeEnd = 0;
  #speed: number;
  /** When the text that arrived last should show: its arrival plus the catch-up. */
  #deadline = 0;
  #complete: boolean;
  #last = 0;
  #frame = 0;
  /** The reveal point over the last fade, oldest first, for the letters fading in. */
  #history: {readonly time: number; readonly point: number}[] = [];
  #painted = -1;

  constructor(
    root: HTMLElement,
    handle: TextRevealHandle,
    from: TextRevealFrom,
    complete: boolean,
  ) {
    this.#root = root;
    this.#state = stateOf(handle);
    this.#complete = complete;
    this.#pace = paceOf(root);
    this.#speed = this.#pace.least;
    this.#index();
    this.#cursor = this.#state.point ?? (from === 'now' ? this.#total : 0);
    if (this.#reduced.matches) this.#cursor = this.#limit();
    this.#visible = this.#cursor;
    // What shows when the reveal starts shows without fading; a mark where it starts fades in.
    this.#passMarks(this.#complete && this.#visible >= this.#total);
    if (this.#over(performance.now())) {
      // Nothing to reveal, such as a complete text there before: it shows as it is.
      this.#state.finish();
      return;
    }
    this.#observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-state', 'data-reveal'],
    });
    if (this.#highlights) {
      addTo(this.#highlights, HIDDEN, this.#hidden);
      for (const [step, range] of this.#fades.entries())
        addTo(this.#highlights, FADES[step]!, range);
    }
    document.addEventListener('visibilitychange', this.#returned);
    root.setAttribute('data-revealing', '');
    this.#paint(performance.now());
    this.#schedule();
  }

  /** Whether the text is complete: once it is, the reveal ends when all of it shows. */
  complete(complete: boolean): void {
    if (complete === this.#complete || this.#state.done) return;
    this.#complete = complete;
    this.#schedule();
  }

  /** Stops, keeping the point in the handle, and takes back what it painted. */
  stop(): void {
    if (this.#state.done) return;
    this.#state.point = this.#visible;
    this.#detach();
  }

  /** React changed the text: index it again and paint before the browser paints the change. */
  #changed(): void {
    this.#index();
    this.#passMarks(false);
    this.#showMarks(this.#motion());
    this.#paint(performance.now());
    this.#schedule();
  }

  /** The page came back from the background: what arrived meanwhile shows at once. */
  readonly #returned = (): void => {
    if (document.visibilityState !== 'visible') return;
    this.#cursor = Math.max(this.#cursor, this.#limit());
    this.#schedule();
  };

  #schedule(): void {
    if (this.#frame !== 0 || this.#state.done) return;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#tick);
  }

  readonly #tick = (now: number): void => {
    this.#frame = 0;
    const elapsed = Math.min(Math.max(now - this.#last, 0), LONGEST_FRAME);
    this.#last = now;
    this.#advance(elapsed);
    this.#showMarks(this.#motion());
    this.#paint(now);
    if (this.#over(now)) this.#finish();
    else if (!this.#settled(now)) this.#frame = requestAnimationFrame(this.#tick);
  };

  /** `fade`, or `instant` when the person prefers reduced motion. */
  #motion(): 'fade' | 'instant' {
    return this.#reduced.matches ? 'instant' : 'fade';
  }

  /** Whether the cursor waits where it may go, and no letter is still fading in. */
  #settled(now: number): boolean {
    return this.#cursor >= this.#limit() && now - this.#lastMoved() >= this.#pace.fade;
  }

  /** Whether the reveal is over: the text is complete and all of it shows, settled. */
  #over(now: number): boolean {
    return (
      this.#complete &&
      this.#cursor >= this.#total &&
      this.#next >= this.#marks.length &&
      this.#settled(now)
    );
  }

  /**
   * How far the reveal may go now: what arrived, up to a hold while the text is written or a
   * drawing still loading. With reduced motion, nothing new until the text is complete.
   */
  #limit(): number {
    if (this.#reduced.matches && !this.#complete) return this.#cursor;
    for (let index = this.#next; index < this.#marks.length; index++) {
      const mark = this.#marks[index]!;
      if (this.#waits(mark)) return mark.start;
    }
    return this.#total;
  }

  #waits(mark: Mark): boolean {
    if (mark.kind === 'hold') return !this.#complete;
    return mark.drawing && mark.element.getAttribute('data-state') === 'loading';
  }

  /** Moves the cursor at the pace, or to where it may go with reduced motion. */
  #advance(elapsed: number): void {
    const limit = this.#limit();
    if (this.#reduced.matches) {
      this.#cursor = Math.max(this.#cursor, limit);
      return;
    }
    const left = this.#deadline - performance.now();
    this.#speed = nextSpeed(this.#pace, this.#speed, limit - this.#cursor, left, elapsed);
    this.#cursor = Math.max(
      this.#cursor,
      Math.min(limit, this.#cursor + (this.#speed * elapsed) / 1000),
    );
  }

  /**
   * Shows the marks the cursor reached, in order. A whole element shows at once: a drawing's
   * characters are passed at once, any other's at the pace.
   */
  #showMarks(how: 'fade' | 'instant'): void {
    while (this.#next < this.#marks.length) {
      const mark = this.#marks[this.#next]!;
      if (mark.start > this.#cursor || this.#waits(mark)) break;
      mark.element.setAttribute('data-reveal-shown', how);
      if (mark.kind === 'whole') {
        if (mark.drawing) this.#cursor = Math.max(this.#cursor, mark.end);
        else this.#wholeEnd = Math.max(this.#wholeEnd, mark.end);
      }
      this.#next += 1;
    }
    this.#visible = Math.max(this.#visible, this.#cursor, Math.min(this.#wholeEnd, this.#total));
  }

  /**
   * Shows the marks before what shows without fading, as they were, also an element React
   * rendered again; with `all`, every mark. The rest wait for the cursor.
   */
  #passMarks(all: boolean): void {
    let next = 0;
    while (next < this.#marks.length && (all || this.#marks[next]!.start < this.#visible)) {
      const element = this.#marks[next]!.element;
      if (!element.hasAttribute('data-reveal-shown')) {
        element.setAttribute('data-reveal-shown', 'instant');
      }
      next += 1;
    }
    this.#next = next;
  }

  /** The text's nodes, their offsets and the marks, walked again after each change. */
  #index(): void {
    const texts: Text[] = [];
    const starts: number[] = [];
    const marks: Mark[] = [];
    let offset = 0;
    const walker = document.createTreeWalker(
      this.#root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node instanceof Text) {
        if (node.length === 0) continue;
        texts.push(node);
        starts.push(offset);
        offset += node.length;
        continue;
      }
      if (!(node instanceof HTMLElement)) continue;
      // The reveal contract, read from markup anyone may render: other values are no mark.
      const kind = node.getAttribute('data-reveal');
      if (kind !== 'whole' && kind !== 'with-next' && kind !== 'hold') continue;
      const end = kind === 'whole' ? offset + (node.textContent?.length ?? 0) : offset;
      marks.push({
        element: node,
        kind,
        start: offset,
        end,
        drawing: node.hasAttribute('data-state'),
      });
    }
    this.#texts = texts;
    this.#starts = starts;
    if (offset > this.#total) this.#deadline = performance.now() + this.#pace.catchUp;
    this.#total = offset;
    this.#marks = marks;
    this.#painted = -1;
  }

  /** The time the reveal point last moved. */
  #lastMoved(): number {
    return this.#history.at(-1)?.time ?? Number.NEGATIVE_INFINITY;
  }

  /** Paints the reveal: highlights where the page has them, else the mask. */
  #paint(now: number): void {
    const history = this.#history;
    if (this.#reduced.matches) history.length = 0;
    else if (history.at(-1)?.point !== this.#visible)
      history.push({time: now, point: this.#visible});
    while (history.length > 1 && history[1]!.time <= now - this.#pace.fade) history.shift();
    if (this.#painted === this.#visible && now - this.#lastMoved() >= this.#pace.fade) return;
    this.#painted = this.#visible;
    if (this.#highlights) this.#ranges(now);
    else this.#mask(now);
  }

  /** The hidden rest, and a range for each step of the fade, newest letters first. */
  #ranges(now: number): void {
    this.#set(this.#hidden, this.#visible, this.#total);
    const step = this.#pace.fade / FADES.length;
    for (const [index, range] of this.#fades.entries()) {
      const from = this.#pointAt(now - (index + 1) * step);
      const to = this.#pointAt(now - index * step);
      this.#set(range, from, to);
      if (to > from) this.#tint(from, to);
    }
  }

  /** Sets `range` from text offset `from` to `to`. */
  #set(range: Range, from: number, to: number): void {
    if (from >= this.#total) {
      range.setStart(this.#root, this.#root.childNodes.length);
      range.collapse(true);
      return;
    }
    const start = this.#nodeAt(from);
    range.setStart(this.#texts[start]!, from - this.#starts[start]!);
    if (to >= this.#total) {
      range.setEnd(this.#root, this.#root.childNodes.length);
      return;
    }
    const end = this.#nodeAt(to);
    range.setEnd(this.#texts[end]!, to - this.#starts[end]!);
  }

  /**
   * Gives the elements whose letters between `from` and `to` fade their own color, which the
   * fade's steps mix with transparency: in Chromium, `currentColor` in a highlight is the
   * highlight's own color, not the text's.
   */
  #tint(from: number, to: number): void {
    for (let index = this.#nodeAt(from); index < this.#texts.length; index++) {
      if (this.#starts[index]! >= to) break;
      const element = this.#texts[index]!.parentElement;
      if (!element || this.#tinted.has(element)) continue;
      this.#tinted.add(element);
      element.style.setProperty('--text-reveal-color', getComputedStyle(element).color);
    }
  }

  /**
   * The mask where the page has no highlights: the lines above the reveal point, and its own line
   * up to the point, its last fade's letters fading out. It assumes left-to-right lines.
   */
  #mask(now: number): void {
    const style = this.#root.style;
    if (this.#visible >= this.#total) {
      style.removeProperty('mask');
      return;
    }
    const point = this.#charRect(this.#visible - 1);
    if (!point) {
      style.setProperty('mask', 'linear-gradient(transparent, transparent)');
      return;
    }
    const root = this.#root.getBoundingClientRect();
    const top = Math.max(point.top - root.top, 0);
    const fading = this.#charRect(this.#pointAt(now - this.#pace.fade) - 1);
    const start = fading && Math.abs(fading.top - point.top) < 1 ? fading.left - root.left : 0;
    style.setProperty(
      'mask',
      `linear-gradient(#000, #000) 0 0 / 100% ${top}px no-repeat, ` +
        `linear-gradient(to right, #000 ${start}px, transparent ${point.right - root.left}px) ` +
        `0 ${top}px / 100% ${point.height}px no-repeat`,
    );
  }

  /** The box of the character at text offset `offset`, if there is one. */
  #charRect(offset: number): DOMRect | undefined {
    if (offset < 0 || offset >= this.#total) return undefined;
    const index = this.#nodeAt(offset);
    const at = offset - this.#starts[index]!;
    const range = new Range();
    range.setStart(this.#texts[index]!, at);
    range.setEnd(this.#texts[index]!, at + 1);
    const rects = range.getClientRects();
    return rects[rects.length - 1];
  }

  /** The reveal point at `time`, from the points painted over the last fade. */
  #pointAt(time: number): number {
    let point = this.#history[0]?.point ?? this.#visible;
    for (const each of this.#history) {
      if (each.time > time) break;
      point = each.point;
    }
    return point;
  }

  /** The index of the text node that holds text offset `offset`. */
  #nodeAt(offset: number): number {
    let low = 0;
    let high = this.#texts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.#starts[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  /** All of the text shows and it's complete: the reveal is over, now and when shown again. */
  #finish(): void {
    this.#detach();
    this.#state.finish();
  }

  /** Stops the loop and takes back what it painted: ranges, tints, the mask and the attribute. */
  #detach(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#observer.disconnect();
    document.removeEventListener('visibilitychange', this.#returned);
    if (this.#highlights) {
      removeFrom(this.#highlights, HIDDEN, this.#hidden);
      for (const [step, range] of this.#fades.entries()) {
        removeFrom(this.#highlights, FADES[step]!, range);
      }
    }
    for (const element of this.#tinted) element.style.removeProperty('--text-reveal-color');
    this.#tinted.clear();
    this.#root.style.removeProperty('mask');
    this.#root.removeAttribute('data-revealing');
  }
}

/** The reveal's timing, from the tokens on `root`. */
function paceOf(root: HTMLElement): Pace {
  const style = getComputedStyle(root);
  return {
    least: Number.parseFloat(style.getPropertyValue('--semantic-number-transcript-reveal-pace')),
    catchUp: durationMs(style.getPropertyValue('--semantic-duration-transcript-reveal-catch-up')),
    fade: durationMs(style.getPropertyValue('--semantic-transition-fade-content-duration')),
  };
}

/** Adds `range` to the page's highlight `name`, making it if the page has none. */
function addTo(registry: HighlightRegistry, name: string, range: Range): void {
  const highlight = registry.get(name);
  if (highlight) highlight.add(range);
  else registry.set(name, new Highlight(range));
}

/** Takes `range` out of the page's highlight `name`, and the highlight once it holds none. */
function removeFrom(registry: HighlightRegistry, name: string, range: Range): void {
  const highlight = registry.get(name);
  if (!highlight) return;
  highlight.delete(range);
  if (highlight.size === 0) registry.delete(name);
}
