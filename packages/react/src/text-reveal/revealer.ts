// TextReveal's loop: one animation frame loop per revealing Root that decides how much of the text
// that arrived shows, and paints the rest unseen. React renders the text as it arrives; the loop
// reads the DOM and paints over it, and never asks React for anything.
//
// - Hiding: the CSS Custom Highlight API. One range from the reveal point to the end is painted
//   `color: transparent`, so the text keeps its place in the layout: a word takes its whole width
//   from its first letter, and nothing moves. The letters shown in the last fade are six more
//   ranges, six steps of transparency. It adds no element to the text: wrapping letters would
//   split React's text nodes, and React's next update would write the text twice.
// - Finding new text: a MutationObserver runs before the browser paints what React added.
// - The reveal point is a count of characters: text that changes before it moves what it points
//   at.

import {stateOf, type RevealState, type TextRevealHandle} from './handle.ts';
import {nextSpeed, paceOf, type Pace} from './pace.ts';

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

/**
 * The page's highlights, or `undefined` where the browser has none, such as Firefox before 140:
 * there, the text shows as it arrives.
 */
export function highlightRegistry(): HighlightRegistry | undefined {
  return globalThis.CSS?.highlights;
}

/** Reveals the text in `root`, keeping its point in `handle`'s state. */
export class Revealer {
  readonly #root: HTMLElement;
  readonly #state: RevealState;
  readonly #highlights: HighlightRegistry;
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
  /** Where the pace has reached, and the end of the last whole element it reached. */
  #cursor = 0;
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
  // Per Revealer, not per handle: another Root may end the handle's reveal while this one runs.
  #attached = false;

  constructor(
    root: HTMLElement,
    highlights: HighlightRegistry,
    handle: TextRevealHandle,
    from: TextRevealFrom,
    complete: boolean,
  ) {
    this.#root = root;
    this.#highlights = highlights;
    this.#state = stateOf(handle);
    this.#complete = complete;
    this.#pace = paceOf(getComputedStyle(root));
    this.#speed = this.#pace.least;
    this.#index();
    this.#state.shown = undefined;
    this.#wholeEnd = this.#state.point ?? 0;
    if (this.#reduced.matches) {
      this.#catchUp();
    } else {
      if (this.#state.point !== undefined)
        this.#cursor = Math.min(this.#state.point, this.#limit());
      else if (from === 'now') this.#cursor = this.#total;
      // What shows when the reveal starts shows without fading; a mark where it starts fades in.
      this.#passMarks(this.#complete && this.#cursor >= this.#total);
    }
    if (this.#over(performance.now())) {
      // Nothing to reveal, such as a complete text there before: it shows as it is.
      this.#finish();
      return;
    }
    this.#observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-state', 'data-reveal'],
    });
    addTo(highlights, HIDDEN, this.#hidden);
    for (const [step, range] of this.#fades.entries()) addTo(highlights, FADES[step]!, range);
    document.addEventListener('visibilitychange', this.#returned);
    this.#reduced.addEventListener('change', this.#motionChanged);
    root.setAttribute('data-revealing', '');
    this.#attached = true;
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
    if (!this.#attached) return;
    this.#state.point = this.#visible;
    this.#state.shown = new WeakSet();
    this.#detach(this.#state.shown);
  }

  /** React changed the text: index it again and paint before the browser paints the change. */
  #changed(): void {
    this.#index();
    this.#passMarks(false);
    if (this.#reduced.matches) this.#catchUp();
    else this.#showMarks('fade');
    this.#paint(performance.now());
    this.#schedule();
  }

  readonly #motionChanged = (): void => {
    if (!this.#reduced.matches) return;
    for (let index = 0; index < this.#next; index++) {
      this.#marks[index]!.element.setAttribute('data-reveal-shown', 'instant');
    }
    this.#catchUp();
    this.#paint(performance.now());
  };

  #catchUp(): void {
    this.#cursor = Math.max(this.#cursor, this.#limit());
    this.#showMarks('instant');
    this.#history.length = 0;
    this.#painted = -1;
  }

  /** The page came back from the background: what arrived meanwhile shows at once. */
  readonly #returned = (): void => {
    if (document.visibilityState !== 'visible') return;
    this.#catchUp();
    this.#paint(performance.now());
    this.#schedule();
  };

  #schedule(): void {
    if (this.#frame !== 0 || this.#state.done || (this.#reduced.matches && !this.#complete)) return;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#tick);
  }

  readonly #tick = (now: number): void => {
    this.#frame = 0;
    const elapsed = Math.min(Math.max(now - this.#last, 0), LONGEST_FRAME);
    this.#last = now;
    if (this.#reduced.matches) this.#catchUp();
    else {
      this.#advance(elapsed);
      this.#showMarks('fade');
    }
    this.#paint(now);
    if (this.#over(now)) this.#finish();
    else if (!this.#settled(now)) this.#frame = requestAnimationFrame(this.#tick);
  };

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

  #limit(): number {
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

  #advance(elapsed: number): void {
    const limit = this.#limit();
    const left = this.#deadline - performance.now();
    this.#speed = nextSpeed(this.#pace, this.#speed, limit - this.#cursor, left, elapsed);
    this.#cursor = Math.max(
      this.#cursor,
      Math.min(limit, this.#cursor + (this.#speed * elapsed) / 1000),
    );
  }

  #showMarks(how: 'fade' | 'instant'): void {
    while (this.#next < this.#marks.length) {
      const mark = this.#marks[this.#next]!;
      if (mark.start > this.#cursor || this.#waits(mark)) break;
      this.#next += 1;
      if (mark.element.getAttribute('data-reveal-shown') !== 'instant') {
        mark.element.setAttribute('data-reveal-shown', how);
      }
      if (how === 'fade' && mark.kind === 'whole') {
        if (mark.drawing) this.#cursor = Math.max(this.#cursor, mark.end);
        else this.#wholeEnd = Math.max(this.#wholeEnd, mark.end);
      }
    }
  }

  /**
   * Shows the marks before what shows without fading, as they were, also an element React
   * rendered again; with `all`, every mark. The rest wait for the cursor.
   */
  #passMarks(all: boolean): void {
    let next = 0;
    while (next < this.#marks.length && (all || this.#marks[next]!.start < this.#cursor)) {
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
      if (kind !== 'whole' && kind !== 'with-next' && kind !== 'hold') {
        if (node.hasAttribute('data-reveal-shown')) node.removeAttribute('data-reveal-shown');
        continue;
      }
      const end = kind === 'whole' ? offset + (node.textContent?.length ?? 0) : offset;
      const mark: Mark = {
        element: node,
        kind,
        start: offset,
        end,
        drawing: node.hasAttribute('data-state'),
      };
      marks.push(mark);
      const waiting = this.#waits(mark);
      if (this.#attached && !waiting) continue;
      if (!waiting && this.#state.shown?.has(node)) {
        node.setAttribute('data-reveal-shown', 'instant');
      } else {
        node.removeAttribute('data-reveal-shown');
      }
    }
    this.#texts = texts;
    this.#starts = starts;
    if (offset > this.#total) this.#deadline = performance.now() + this.#pace.catchUp;
    this.#total = offset;
    this.#marks = marks;
    this.#painted = -1;
  }

  /** What shows: up to the cursor, or past it to the end of a whole element it's in. */
  get #visible(): number {
    return Math.max(this.#cursor, Math.min(this.#wholeEnd, this.#total));
  }

  #lastMoved(): number {
    return this.#history.at(-1)?.time ?? Number.NEGATIVE_INFINITY;
  }

  /** Paints the reveal: the hidden rest, and a range for each step of the fade. */
  #paint(now: number): void {
    const history = this.#history;
    if (!this.#reduced.matches && history.at(-1)?.point !== this.#visible)
      history.push({time: now, point: this.#visible});
    while (history.length > 1 && history[1]!.time <= now - this.#pace.fade) history.shift();
    if (this.#painted === this.#visible && now - this.#lastMoved() >= this.#pace.fade) return;
    this.#painted = this.#visible;
    this.#set(this.#hidden, this.#visible, this.#total);
    const step = this.#pace.fade / FADES.length;
    const fading: [from: number, to: number][] = [];
    for (const [index, range] of this.#fades.entries()) {
      const from = this.#pointAt(now - (index + 1) * step);
      const to = this.#pointAt(now - index * step);
      this.#set(range, from, to);
      if (to > from) fading.push([from, to]);
    }
    this.#tint(fading);
  }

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
   * Gives the elements whose letters fade their own color, which the fade's steps mix with
   * transparency: in Chromium, `currentColor` in a highlight is the highlight's own color, not
   * the text's. Reads every color before it writes one.
   */
  #tint(fading: readonly (readonly [from: number, to: number])[]): void {
    const untinted: HTMLElement[] = [];
    for (const [from, to] of fading) {
      for (let index = this.#nodeAt(from); index < this.#texts.length; index++) {
        if (this.#starts[index]! >= to) break;
        const element = this.#texts[index]!.parentElement;
        if (!element || this.#tinted.has(element)) continue;
        this.#tinted.add(element);
        untinted.push(element);
      }
    }
    const tints = untinted.map((element) => [element, getComputedStyle(element).color] as const);
    for (const [element, color] of tints) element.style.setProperty('--text-reveal-color', color);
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

  #detach(shown?: WeakSet<HTMLElement>): void {
    this.#root.removeAttribute('data-revealing');
    for (const {element} of this.#marks) {
      if (!element.hasAttribute('data-reveal-shown') || element.closest('[data-revealing]')) {
        continue;
      }
      shown?.add(element);
      element.removeAttribute('data-reveal-shown');
    }
    if (!this.#attached) return;
    this.#attached = false;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#observer.disconnect();
    document.removeEventListener('visibilitychange', this.#returned);
    this.#reduced.removeEventListener('change', this.#motionChanged);
    removeFrom(this.#highlights, HIDDEN, this.#hidden);
    for (const [step, range] of this.#fades.entries()) {
      removeFrom(this.#highlights, FADES[step]!, range);
    }
    for (const element of this.#tinted) element.style.removeProperty('--text-reveal-color');
    this.#tinted.clear();
  }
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
