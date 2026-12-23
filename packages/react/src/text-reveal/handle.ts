const handleBrand: unique symbol = Symbol('TextRevealHandle');

/**
 * Stores reveal progress outside Root. Keep one handle per message and pass it to one
 * `TextReveal.Root` at a time.
 */
export interface TextRevealHandle {
  /** Makes the type opaque, so only `TextReveal.createHandle()` makes a handle. */
  readonly [handleBrand]: true;
  /**
   * Stays `true` until the reveal ends, even when Root unmounts. Starts `false` with
   * `revealed: true`. Use `TextReveal.useRevealing` to subscribe during render.
   */
  readonly revealing: boolean;
}

export interface TextRevealHandleOptions {
  /**
   * Skip the reveal for existing text. `TextReveal.useRevealing` returns `false` even on the server.
   * @default false
   */
  readonly revealed?: boolean | undefined;
}

/** What a handle keeps between the Roots that show its text. Not on the public handle type. */
export class RevealState implements TextRevealHandle {
  readonly [handleBrand] = true as const;
  /** Where the reveal is, in characters of the text; `undefined` before it started. */
  point: number | undefined = undefined;
  shown: WeakSet<HTMLElement> | undefined;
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

  /** The reveal ended: the text shows whole, now and in every Root mounted again. */
  finish(): void {
    if (this.done) return;
    this.done = true;
    for (const listener of this.#listeners) listener();
  }
}

/**
 * Create one handle per message. Pass `revealed: true` for conversation history.
 */
export function createHandle({revealed = false}: TextRevealHandleOptions = {}): TextRevealHandle {
  return new RevealState(revealed);
}

export function stateOf(handle: TextRevealHandle): RevealState {
  if (handle instanceof RevealState) return handle;
  throw new Error('Pass TextReveal a handle from TextReveal.createHandle().');
}
