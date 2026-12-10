const handleBrand: unique symbol = Symbol('TextRevealHandle');

/**
 * One text's reveal, kept outside the element that shows it. From `TextReveal.createHandle()`.
 * Keep one for each text, such as each answer in a conversation, and pass it to one
 * `TextReveal.Root` at a time.
 */
export interface TextRevealHandle {
  /** Makes the type opaque, so only `TextReveal.createHandle()` makes a handle. */
  readonly [handleBrand]: true;
  /**
   * Whether the text is still coming in: `true` from the handle's creation until its reveal ends,
   * also while no Root shows it. Read it in a render with `TextReveal.useRevealing`.
   */
  readonly revealing: boolean;
}

export interface TextRevealHandleOptions {
  /**
   * Whether the text is there already, such as a conversation's history: nothing reveals, and
   * `TextReveal.useRevealing` is `false` from the first render, also on the server.
   * @default false
   */
  readonly revealed?: boolean | undefined;
}

/** What a handle keeps between the Roots that show its text. Not on the public handle type. */
export class RevealState implements TextRevealHandle {
  readonly [handleBrand] = true as const;
  /** Where the reveal is, in characters of the text; `undefined` before it started. */
  point: number | undefined = undefined;
  /** The reveal ended: the text was complete and all of it showed. */
  done: boolean;
  /** Whether it was revealing when it was made: what the server rendered with. */
  readonly revealingAtFirst: boolean;
  readonly #listeners = new Set<() => void>();

  constructor(revealed: boolean) {
    this.done = revealed;
    this.revealingAtFirst = !revealed;
  }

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

/**
 * A handle for one text's reveal (see `TextRevealHandle`). Make one for text that arrives while a
 * person watches, and one with `revealed: true` for text that was there before.
 */
export function createHandle({revealed = false}: TextRevealHandleOptions = {}): TextRevealHandle {
  return new RevealState(revealed);
}

export function stateOf(handle: TextRevealHandle): RevealState {
  if (handle instanceof RevealState) return handle;
  throw new Error('Pass TextReveal a handle from TextReveal.createHandle().');
}
