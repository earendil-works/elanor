/**
 * One text's reveal, kept outside the element that shows it. From `TextReveal.createHandle()`.
 * Keep one for each text, such as each answer in a conversation, and pass it to one
 * `TextReveal.Root` at a time.
 */
export interface TextRevealHandle {
  /**
   * Whether the text is still coming in: `true` from the handle's creation until its reveal ends,
   * also while no Root shows it. Read it in a render with `TextReveal.useRevealing`.
   */
  readonly revealing: boolean;
}

/** What a handle keeps between the Roots that show its text. Not on the public handle type. */
export class RevealState implements TextRevealHandle {
  /** Where the reveal is, in characters of the text; `undefined` before it started. */
  point: number | undefined = undefined;
  /** The reveal ended: the text was complete and all of it showed. */
  done = false;
  /** Whether it was revealing when it was made: what the server rendered with. */
  readonly revealingAtFirst = true;
  readonly #listeners = new Set<() => void>();

  get revealing(): boolean {
    return !this.done;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly isRevealing = (): boolean => !this.done;

  /** The reveal ended: the text shows whole, now and in every Root mounted again. */
  finish(): void {
    if (this.done) return;
    this.done = true;
    for (const listener of this.#listeners) listener();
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
