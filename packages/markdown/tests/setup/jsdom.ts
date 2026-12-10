// What the component tests need of a page that jsdom doesn't have: a copy's clipboard, an
// element's animations, and a `ResizeObserver`. The copy test makes a `ClipboardEvent` with a
// `DataTransfer`, as a browser gives one to a copy's handler. Base UI's ScrollArea, around a formula
// on its own, asks an element for its animations after a timeout: jsdom animates nothing. jsdom lays
// nothing out, so its `ResizeObserver` reports no size, and a diagram stays at its own size. Only in
// a test that runs in jsdom; the others have no `document`.

if ('document' in globalThis && !('DataTransfer' in globalThis)) {
  /** A clipboard's data by type, as far as a copy uses it. */
  class DataTransfer {
    readonly #data = new Map<string, string>();

    getData(type: string): string {
      return this.#data.get(type) ?? '';
    }

    setData(type: string, value: string): void {
      this.#data.set(type, value);
    }
  }

  /** A copy, cut or paste, with its clipboard's data. */
  class ClipboardEvent extends Event {
    readonly clipboardData: DataTransfer | null;

    constructor(type: string, init: EventInit & {readonly clipboardData?: DataTransfer} = {}) {
      super(type, init);
      this.clipboardData = init.clipboardData ?? null;
    }
  }

  Object.assign(globalThis, {DataTransfer, ClipboardEvent});
}

if ('document' in globalThis && !('getAnimations' in Element.prototype)) {
  Object.assign(Element.prototype, {getAnimations: (): Animation[] => []});
}

if ('document' in globalThis && !('ResizeObserver' in globalThis)) {
  /** Observes nothing: jsdom lays nothing out. */
  class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }

  Object.assign(globalThis, {ResizeObserver});
}
