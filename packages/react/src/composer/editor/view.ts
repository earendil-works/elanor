// Derived from TokenInput in vercel-labs/ui (https://github.com/vercel-labs/ui), Copyright 2026
// Vercel, Inc., licensed under the Apache License, Version 2.0, and modified. See
// THIRD-PARTY-NOTICES in this package.
//
// Renders a value into a contenteditable element and turns what the browser does back into the
// value. The engine owns this DOM; `renderChip` renders only inside chip hosts, which keep their
// identity.
//
// The shape follows what the three browser engines need: text nodes; a host per chip,
// `span[contenteditable=false]`; a zero-width space on both sides of every host, without which
// Firefox can't place the caret between two chips or after a final one; and a trailing `<br>` when
// the text ends in a new line or a chip, which gives the last line its height. An empty value
// renders no children: Chromium on a touch screen shows its caret handle for a tap into an
// editable with children. Offsets skip the zero-width spaces.
import {
  isChip,
  type ComposerChip,
  type ComposerSegment,
  type ComposerValue,
  type ComposerTextRange,
} from './model.ts';

const ZERO_WIDTH_SPACE = '\u200b';
const HOST = 'data-chip-id';
const SENTINEL = 'data-sentinel';

export type Rect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

type Layout<T extends ComposerChip> = (string | T | typeof END)[];
const END = Symbol('end');

function layout<T extends ComposerChip>(value: ComposerValue<T>): Layout<T> {
  const nodes: Layout<T> = [];
  const appendText = (text: string) => {
    const last = nodes.at(-1);
    if (typeof last === 'string') nodes[nodes.length - 1] = last + text;
    else nodes.push(text);
  };
  for (const segment of value) {
    if (isChip(segment)) {
      appendText(ZERO_WIDTH_SPACE);
      nodes.push(segment, ZERO_WIDTH_SPACE);
    } else appendText(segment);
  }
  const last = value.at(-1);
  if (last !== undefined && (isChip(last) || last.endsWith('\n'))) nodes.push(END);
  return nodes;
}

/**
 * The length before `end` without zero-width spaces. Counts them in place: a long prompt would copy
 * its text several times a key.
 */
function realLength(text: string, end = text.length): number {
  let length = end;
  let at = text.indexOf(ZERO_WIDTH_SPACE);
  while (at !== -1 && at < end) {
    length -= 1;
    at = text.indexOf(ZERO_WIDTH_SPACE, at + 1);
  }
  return length;
}

/**
 * Whether `node`'s properties can be read. Firefox can put a native anonymous node (CSS
 * generated content, media controls; Bugzilla 1035749 and 841553) at a selection endpoint,
 * whose properties throw "Permission denied".
 */
export function readable(node: Node | null): node is Node {
  if (node === null) return false;
  try {
    void node.nodeType;
    void node.parentNode;
    void node.parentElement;
    void node.childNodes;
    void node.previousSibling;
    void node.nextSibling;
    void node.nodeValue;
    return true;
  } catch {
    return false;
  }
}

const isHost = (node: Node | null | undefined): node is HTMLElement =>
  node instanceof HTMLElement && node.hasAttribute(HOST);

/** Falls back to `caretRangeFromPoint`: older Chrome and Safari lack `caretPositionFromPoint`. */
function caretFromPoint(x: number, y: number): [Node, number] | null {
  const position = document.caretPositionFromPoint?.(x, y);
  if (position) return [position.offsetNode, position.offset];
  const range = document.caretRangeFromPoint?.(x, y);
  return range ? [range.startContainer, range.startOffset] : null;
}

/**
 * The app renders the chip into `content` (`data-chip-content`); a sibling span holds its screen
 * reader description (`data-description`).
 */
type Host<T extends ComposerChip> = {
  readonly host: HTMLElement;
  readonly content: HTMLElement;
  readonly description: HTMLElement;
  chip: T;
};

export class EditorView<T extends ComposerChip> {
  readonly #element: HTMLElement;
  readonly #describe: (chip: T) => string;
  readonly #onHosts: () => void;
  readonly #hosts = new Map<string, Host<T>>();
  /** How many hosts the last render showed. */
  #shown = 0;
  /** Text nodes' lengths while their data stays the same: each offset adds up the nodes before it. */
  readonly #lengths = new WeakMap<Text, {readonly data: string; readonly length: number}>();

  constructor(element: HTMLElement, describe: (chip: T) => string, onHosts: () => void) {
    this.#element = element;
    this.#describe = describe;
    this.#onHosts = onHosts;
  }

  hosts(): readonly Host<T>[] {
    return [...this.#hosts.values()];
  }

  #hostFor(chip: T): HTMLElement {
    let entry = this.#hosts.get(chip.id);
    if (!entry) {
      const host = document.createElement('span');
      host.setAttribute(HOST, chip.id);
      host.contentEditable = 'false';
      host.spellcheck = false;
      const content = document.createElement('span');
      content.dataset.chipContent = '';
      const description = document.createElement('span');
      description.dataset.description = '';
      host.append(content, description);
      entry = {host, content, description, chip};
      this.#hosts.set(chip.id, entry);
    }
    entry.chip = chip;
    const words = ` ${this.#describe(chip)}`;
    if (entry.description.textContent !== words) entry.description.textContent = words;
    return entry.host;
  }

  /**
   * Patches the children to match the value, reusing text nodes and hosts, so the caret, spelling
   * marks and what `renderChip` rendered survive.
   */
  render(value: ComposerValue<T>): void {
    const element = this.#element;
    const used = new Set<string>();
    let cursor = element.firstChild;
    for (const item of layout(value)) {
      if (item === END) {
        // Adopt a trailing `<br>` the browser left after a deletion: WebKit stops inserting line
        // breaks once that `<br>` is replaced.
        if (
          cursor instanceof HTMLElement &&
          (cursor.hasAttribute(SENTINEL) || this.#heightOnly(cursor))
        ) {
          cursor.setAttribute(SENTINEL, '');
          cursor = cursor.nextSibling;
        } else
          element.insertBefore(document.createElement('br'), cursor).setAttribute(SENTINEL, '');
      } else if (typeof item === 'string') {
        if (cursor instanceof Text) {
          if (cursor.data !== item) cursor.data = item;
          cursor = cursor.nextSibling;
        } else element.insertBefore(document.createTextNode(item), cursor);
      } else {
        const host = this.#hostFor(item);
        used.add(item.id);
        if (cursor === host) cursor = cursor.nextSibling;
        else element.insertBefore(host, cursor);
      }
    }
    while (cursor) {
      const next: ChildNode | null = cursor.nextSibling;
      cursor.remove();
      cursor = next;
    }
    let changed = false;
    for (const [id, entry] of this.#hosts) {
      if (used.has(id)) continue;
      entry.host.remove();
      this.#hosts.delete(id);
      changed = true;
    }
    if (changed || used.size !== this.#shown) {
      this.#shown = used.size;
      this.#onHosts();
    }
  }

  /** Copies of the chips shown, for their hosts, while the text stays as it is. */
  updateChips(value: ComposerValue<T>): void {
    for (const segment of value) if (isChip(segment)) this.#hostFor(segment);
  }

  /**
   * The value the DOM holds now: text without zero-width spaces, and a chip per known host.
   * Anything else, like a `<div>` a browser wrapped a line in, becomes its text, after a line
   * break.
   */
  read(): ComposerSegment<T>[] {
    const value: ComposerSegment<T>[] = [];
    const walk = (parent: Node, nested: boolean) => {
      parent.childNodes.forEach((node, index) => {
        if (node instanceof Text) value.push(node.data.replaceAll(ZERO_WIDTH_SPACE, ''));
        else if (node instanceof HTMLElement) {
          const id = node.getAttribute(HOST);
          if (id !== null) {
            const entry = this.#hosts.get(id);
            if (entry && entry.host === node) value.push(entry.chip);
          } else if (this.#heightOnly(node)) {
            // Only gives the last line its height.
          } else if (node.localName === 'br') value.push('\n');
          else {
            const block = node.localName === 'div' || node.localName === 'p';
            if (block && (index > 0 || nested)) value.push('\n');
            walk(node, nested || block);
          }
        }
      });
    };
    walk(this.#element, false);
    return value;
  }

  #hostOf(node: Node | null): HTMLElement | null {
    if (!readable(node)) return null;
    const element = node instanceof Element ? node : (node.parentElement ?? null);
    const host = element?.closest<HTMLElement>(`[${HOST}]`) ?? null;
    return host && this.#element.contains(host) ? host : null;
  }

  /** The chip host under a pointer, including a press on its rendered content. */
  chipHostAt(target: EventTarget | null): Host<T> | undefined {
    const id = target instanceof Node ? this.#hostOf(target)?.getAttribute(HOST) : null;
    return id == null ? undefined : this.#hosts.get(id);
  }

  inHost(node: Node | null): boolean {
    return this.#hostOf(node) !== null;
  }

  #heightOnly(node: HTMLElement): boolean {
    return (
      node.hasAttribute(SENTINEL) ||
      (node.localName === 'br' && node.parentNode === this.#element && node.nextSibling === null)
    );
  }

  #lengthOf(node: Node): number {
    if (node instanceof Text) return this.#textLength(node);
    if (!(node instanceof HTMLElement)) return 0;
    if (node.hasAttribute(HOST)) return 1;
    if (this.#heightOnly(node)) return 0;
    if (node.localName === 'br') return 1;
    let total = 0;
    for (const child of node.childNodes) total += this.#lengthOf(child);
    return total;
  }

  #textLength(node: Text): number {
    const {data} = node;
    const known = this.#lengths.get(node);
    if (known?.data === data) return known.length;
    const length = realLength(data);
    this.#lengths.set(node, {data, length});
    return length;
  }

  #startOf(node: Node): number {
    let total = 0;
    for (
      let current: Node | null = node;
      current && current !== this.#element;
      current = current.parentNode
    )
      for (let sibling = current.previousSibling; sibling; sibling = sibling.previousSibling)
        total += this.#lengthOf(sibling);
    return total;
  }

  /**
   * A DOM point as an offset. Inside a host, the chip's start, or its end with `after`, since
   * nothing inside a chip is a caret position.
   */
  offsetAt(node: Node, offset: number, after = false): number {
    const host = this.#hostOf(node);
    if (host) return this.#startOf(host) + (after || (host === node && offset > 0) ? 1 : 0);
    if (node instanceof Text) return this.#startOf(node) + realLength(node.data, offset);
    let total = node === this.#element ? 0 : this.#startOf(node);
    for (let index = 0; index < offset && index < node.childNodes.length; index += 1) {
      const child = node.childNodes[index];
      if (child) total += this.#lengthOf(child);
    }
    return total;
  }

  /**
   * The offset at a point in the viewport, as for a drop. On a chip, the side nearer the point.
   * `null` off the text: outside the element, or in its padding below the last line.
   */
  offsetAtPoint(x: number, y: number): number | null {
    const host = this.#hostOf(document.elementFromPoint(x, y));
    if (host) return this.#sideAt(host, x);
    // The caret APIs give the nearest line, also for a point below the last.
    const style = getComputedStyle(this.#element);
    const bottom =
      this.#element.getBoundingClientRect().bottom -
      Number.parseFloat(style.borderBottomWidth) -
      Number.parseFloat(style.paddingBottom);
    const point = y > bottom ? null : caretFromPoint(x, y);
    if (!point || !readable(point[0]) || !this.#element.contains(point[0])) return null;
    // Chromium gives a point inside a host for one beside it, such as after a final chip.
    const beside = this.#hostOf(point[0]);
    return beside ? this.#sideAt(beside, x) : this.offsetAt(...point);
  }

  #sideAt(host: HTMLElement, x: number): number {
    const box = host.getBoundingClientRect();
    const rtl = getComputedStyle(this.#element).direction === 'rtl';
    return this.#startOf(host) + (x > box.left + box.width / 2 !== rtl ? 1 : 0);
  }

  /** A caret beside or inside a host. Reads no layout: every click calls it. */
  caretBesideHost(): boolean {
    const selection = document.getSelection();
    const node = selection?.isCollapsed ? selection.anchorNode : null;
    if (!selection || !readable(node) || !this.#element.contains(node)) return false;
    if (this.#hostOf(node)) return true;
    const offset = selection.anchorOffset;
    if (node instanceof Text)
      return (
        (isHost(node.nextSibling) && realLength(node.data) === realLength(node.data, offset)) ||
        (isHost(node.previousSibling) && realLength(node.data, offset) === 0)
      );
    return isHost(node.childNodes[offset - 1]) || isHost(node.childNodes[offset]);
  }

  /**
   * An offset as a DOM point: inside a text node, after the zero-width space that follows a host
   * and before the one that precedes the next.
   */
  #pointAt(offset: number): [Node, number] {
    let remaining = offset;
    for (const [index, child] of this.#element.childNodes.entries()) {
      if (child instanceof Text) {
        const length = this.#textLength(child);
        if (remaining <= length) {
          let at = child.data.startsWith(ZERO_WIDTH_SPACE) && child.data.length > 1 ? 1 : 0;
          // Skips the zero-width spaces before the point.
          let space = child.data.indexOf(ZERO_WIDTH_SPACE, at);
          while (space !== -1 && space - at < remaining) {
            remaining -= space - at;
            at = space + 1;
            space = child.data.indexOf(ZERO_WIDTH_SPACE, at);
          }
          return [child, at + remaining];
        }
        remaining -= length;
        continue;
      }
      const length = this.#lengthOf(child);
      // A host with no text before it, as a browser's edit can leave it: the point before it.
      if (remaining < length) return [this.#element, index];
      remaining -= length;
    }
    const last = this.#element.lastChild;
    const sentinel = last instanceof HTMLElement && last.hasAttribute(SENTINEL);
    return [this.#element, this.#element.childNodes.length - (sentinel ? 1 : 0)];
  }

  selection(): ComposerTextRange | null {
    const selection = document.getSelection();
    if (
      selection?.rangeCount !== 1 ||
      !readable(selection.anchorNode) ||
      !readable(selection.focusNode)
    )
      return null;
    // A selection that reaches outside the prompt is not the prompt's selection, as one that
    // starts outside it isn't; ignoring it keeps offsets and chip marks from counting other nodes.
    if (
      !this.#element.contains(selection.anchorNode) ||
      !this.#element.contains(selection.focusNode)
    )
      return null;
    const range = selection.getRangeAt(0);
    // Firefox can give a readable anchor and focus while the range's ends are the native
    // anonymous node itself, such as the text of the empty prompt's placeholder.
    if (!readable(range.startContainer) || !readable(range.endContainer)) return null;
    const start = this.offsetAt(range.startContainer, range.startOffset);
    const end = this.offsetAt(range.endContainer, range.endOffset, !range.collapsed);
    return {start: Math.min(start, end), end: Math.max(start, end)};
  }

  /** The selection's moving end, which Shift and an arrow move. */
  focusOffset(): number | null {
    const selection = document.getSelection();
    if (
      !selection?.focusNode ||
      !readable(selection.focusNode) ||
      !this.#element.contains(selection.focusNode)
    )
      return null;
    return this.offsetAt(selection.focusNode, selection.focusOffset);
  }

  /** Moves the selection's focus to `offset`, keeping its anchor. */
  extendTo(offset: number): void {
    const [node, index] = this.#pointAt(offset);
    document.getSelection()?.extend(node, index);
  }

  /** Whether the editor had to set the selection itself. */
  select({start, end}: ComposerTextRange): boolean {
    const selection = document.getSelection();
    if (!selection) return false;
    const [startNode, startOffset] = this.#pointAt(start);
    const [endNode, endOffset] = start === end ? [startNode, startOffset] : this.#pointAt(end);
    const current = selection.rangeCount ? selection.getRangeAt(0) : null;
    // In an empty element the selection is set even where it already is: once a render removed the
    // node under the caret, WebKit's range reads as the element's start, but a line break fires no
    // `beforeinput` until the selection is set again.
    if (
      this.#element.hasChildNodes() &&
      current?.startContainer === startNode &&
      current.startOffset === startOffset &&
      current.endContainer === endNode &&
      current.endOffset === endOffset
    )
      return false;
    selection.setBaseAndExtent(startNode, startOffset, endNode, endOffset);
    return true;
  }

  /**
   * The caret's rectangle at an offset, 1px wide toward the line's end. Where a collapsed range
   * doesn't measure the caret, the neighbouring character or host stands in, else the first line.
   */
  rectAt(offset: number): Rect | null {
    if (!this.#element.isConnected) return null;
    const [node, index] = this.#pointAt(offset);
    const style = getComputedStyle(this.#element);
    const rtl = style.direction === 'rtl';
    // Floating UI's `hide` counts a rect without width at the clip's edge as outside, as at the
    // start of a prompt without padding. Toward the line's end, a start-aligned popup stays put.
    const caret = (x: number, y: number, height: number): Rect => ({
      x: rtl ? x - 1 : x,
      y,
      width: 1,
      height,
    });
    // After a newline a collapsed range can measure the previous line, even with nonzero height.
    // Measure the start of the next character (itself possibly a newline), or the final `<br>`.
    const next =
      node instanceof Text
        ? index === node.length
          ? node.nextSibling
          : null
        : node.childNodes[index];
    if (next instanceof HTMLElement && next.hasAttribute(SENTINEL)) {
      const line = next.getBoundingClientRect();
      if (line.height) return caret(rtl ? line.right : line.left, line.y, line.height);
    }
    const range = document.createRange();
    range.setStart(node, index);
    if (node instanceof Text && node.data[index - 1] === '\n' && index < node.length)
      range.setEnd(node, index + 1);
    const rect = range.getBoundingClientRect();
    if (rect.height) return caret(rtl ? rect.right : rect.left, rect.y, rect.height);
    // The caret stands after what precedes it: at its right, or at its left in right-to-left text.
    const after = (box: DOMRect): Rect => caret(rtl ? box.left : box.right, box.y, box.height);
    if (node instanceof Text && index > 0) {
      range.setStart(node, index - 1);
      range.setEnd(node, index);
      const before = range.getBoundingClientRect();
      if (before.height) return after(before);
    }
    const previous = node instanceof Text ? node.previousSibling : node.childNodes[index - 1];
    if (previous instanceof HTMLElement && previous.hasAttribute(HOST))
      return after(previous.getBoundingClientRect());
    const box = this.#element.getBoundingClientRect();
    const px = (value: string): number => Number.parseFloat(value) || 0;
    return caret(
      rtl
        ? box.right - px(style.borderRightWidth) - px(style.paddingRight)
        : box.left + px(style.borderLeftWidth) + px(style.paddingLeft),
      box.top + px(style.borderTopWidth) + px(style.paddingTop),
      px(style.lineHeight) || box.height,
    );
  }

  /**
   * Scrolls the nearest ancestor that scrolls so the caret at `offset` shows, as the browser does
   * after its own edits.
   */
  reveal(offset: number): void {
    const box = this.rectAt(offset);
    if (!box) return;
    for (let parent = this.#element.parentElement; parent; parent = parent.parentElement) {
      if (parent.scrollHeight <= parent.clientHeight) continue;
      if (getComputedStyle(parent).overflowY === 'visible') continue;
      const view = parent.getBoundingClientRect();
      if (box.y < view.top) parent.scrollTop -= view.top - box.y;
      else if (box.y + box.height > view.bottom)
        parent.scrollTop += box.y + box.height - view.bottom;
      return;
    }
  }

  /** The box of the character or chip at `offset`. */
  #boxAt(offset: number): DOMRect {
    const [node, index] = this.#pointAt(offset);
    // A chip's point is in the text before its host, with only zero-width spaces after it.
    const host =
      node instanceof Text && realLength(node.data) === realLength(node.data, index)
        ? node.nextSibling
        : null;
    if (host instanceof HTMLElement && host.hasAttribute(HOST)) return host.getBoundingClientRect();
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(...this.#pointAt(offset + 1));
    return range.getBoundingClientRect();
  }

  /**
   * Whether the characters or chips at two offsets are laid out on the same line: their middles are
   * less than half the shorter one's height apart. A chip is shorter than the line it sits in.
   */
  onSameLine(a: number, b: number): boolean {
    const first = this.#boxAt(a);
    const second = this.#boxAt(b);
    const middle = (box: DOMRect) => box.top + box.height / 2;
    return Math.abs(middle(first) - middle(second)) < Math.min(first.height, second.height) / 2;
  }

  /** `data-selected` on the chips in the selection and the armed one, `data-dragging` on those dragged. */
  mark(attribute: 'data-selected' | 'data-dragging', ids: ReadonlySet<string>): void {
    for (const [id, {host}] of this.#hosts) host.toggleAttribute(attribute, ids.has(id));
  }
}
