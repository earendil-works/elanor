/**
 * One text's reveal, kept outside the element that shows it. From `TextReveal.createHandle()`.
 * Keep one for each text, such as each answer in a conversation, and pass it to one
 * `TextReveal.Root` at a time.
 */
export interface TextRevealHandle {
  /**
   * Whether the text is still coming in: more is on its way, or some of what arrived doesn't
   * show yet. Read it in a render with `TextReveal.useRevealing`.
   */
  readonly revealing: boolean;
}

/** What a handle keeps between the Roots that show its text. Not on the public handle type. */
export class RevealState implements TextRevealHandle {
  /** Where the reveal is, in characters of the text; `undefined` before it started. */
  point: number | undefined = undefined;
  /** The reveal ended: the text was complete and all of it showed. */
  done = false;
  #revealing = false;
  readonly #listeners = new Set<() => void>();

  get revealing(): boolean {
    return this.#revealing;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly isRevealing = (): boolean => this.#revealing;

  setRevealing(revealing: boolean): void {
    if (revealing === this.#revealing || (revealing && this.done)) return;
    this.#revealing = revealing;
    for (const listener of this.#listeners) listener();
  }

  finish(point: number): void {
    this.point = point;
    this.done = true;
    this.setRevealing(false);
  }
}

/** A handle for one text's reveal (see `TextRevealHandle`). */
export function createHandle(): TextRevealHandle {
  return new RevealState();
}

export function stateOf(handle: TextRevealHandle): RevealState {
  if (handle instanceof RevealState) return handle;
  throw new Error('Pass TextReveal a handle from TextReveal.createHandle().');
}
