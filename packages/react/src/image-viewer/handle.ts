/** A picture the viewer shows. Add fields of your own, such as an `id`. */
export interface ImageViewerItem {
  /** The picture's URL. */
  readonly src: string;
  /** As the `img` attribute. */
  readonly srcSet?: string | undefined;
  /** As the `img` attribute. */
  readonly sizes?: string | undefined;
  /** Describe the picture. An empty string falls back to the position for the dialog name. */
  readonly alt: string;
  /** Original width in pixels. The viewer uses both dimensions before the picture loads. */
  readonly width: number;
  /** Original height in pixels. */
  readonly height: number;
  /**
   * Download filename. Defaults to the last part of the HTTP or HTTPS path, otherwise `image`.
   * `Download` corrects missing or mismatched extensions.
   */
  readonly filename?: string | undefined;
  /** The text it's drawn from, such as a diagram's Mermaid code: for CopySource and Download. */
  readonly source?: ImageViewerSource | undefined;
}

/** The text a picture is drawn from. */
export interface ImageViewerSource {
  readonly text: string;
  /** The filename `Download` saves it as, such as `flow.mmd`. */
  readonly filename: string;
}

/** All the pictures to step through, and the index of the first one shown. */
export interface ImageViewerPayload<Item extends ImageViewerItem = ImageViewerItem> {
  readonly pictures: readonly Item[];
  readonly index: number;
}

/** Connects Triggers and your code to one `ImageViewer.Root`. From `ImageViewer.createHandle()`. */
export interface ImageViewerHandle<Item extends ImageViewerItem = ImageViewerItem> {
  /**
   * Opens at `payload.index`, clamped to the available pictures. Requires a mounted `Root` and
   * at least one picture. Pass the opener as `origin` for the opening animation and as a
   * fallback focus target if the current thumbnail disappears.
   */
  readonly open: (payload: ImageViewerPayload<Item>, origin?: Element | null) => void;
  /** Closes the viewer. */
  readonly close: () => void;
  /** Whether the viewer is open. */
  readonly isOpen: boolean;
}

export type OpenReason = 'trigger-press' | 'imperative-action';

export interface RootLink {
  readonly open: (
    payload: ImageViewerPayload,
    origin: Element | null,
    reason: OpenReason,
    event: Event | undefined,
  ) => void;
  readonly close: () => void;
  readonly isOpen: boolean;
}

/** Private to the parts: not on the public handle type. */
interface HandleState {
  /**
   * Keyed by picture, so a slice of the pictures or a re-render still finds the thumbnail; weak,
   * so a picture that's gone frees its entry.
   */
  readonly thumbnails: WeakMap<ImageViewerItem, Element>;
  root: RootLink | undefined;
}

const states = new WeakMap<object, HandleState>();

// `never`: every handle is assignable to it, since `open` only takes pictures as input.
export function stateOf(handle: ImageViewerHandle<never>): HandleState {
  const state = states.get(handle);
  if (!state) throw new Error('Pass ImageViewer a handle from ImageViewer.createHandle().');
  return state;
}

/** The cleanup unwires only this Root, not one that connected after it. */
export function connect(handle: ImageViewerHandle<never>, root: RootLink): () => void {
  const state = stateOf(handle);
  state.root = root;
  return () => {
    if (state.root === root) state.root = undefined;
  };
}

/**
 * Connects one `ImageViewer.Root` to any number of triggers. Triggers do not subscribe to
 * viewer state, so opening the viewer does not re-render the thumbnails.
 */
export function createHandle<
  Item extends ImageViewerItem = ImageViewerItem,
>(): ImageViewerHandle<Item> {
  const state: HandleState = {thumbnails: new WeakMap(), root: undefined};
  const handle: ImageViewerHandle<Item> = {
    open: (payload, origin = null) =>
      state.root?.open(payload, origin, 'imperative-action', undefined),
    close: () => state.root?.close(),
    get isOpen() {
      return state.root?.isOpen ?? false;
    },
  };
  states.set(handle, state);
  return handle;
}
