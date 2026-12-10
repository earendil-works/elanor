import type {ImageViewerItem} from './handle.ts';

/**
 * `image` is the file at the picture's `src`; `png`, the picture drawn as a PNG: a photo at its
 * own pixels, an SVG at twice the picture's size, within 16,384 px a side and 16.7 megapixels;
 * `source`, its `source`.
 */
export type ImageViewerDownloadFormat = 'image' | 'png' | 'source';

export interface DownloadFile {
  readonly format: ImageViewerDownloadFormat;
  /** What the menu shows. The saved file's name may differ in its extension. */
  readonly filename: string;
  /** `null` when the browser shows the file in a new tab instead. */
  readonly read: () => Promise<File | null>;
}

/** A blob URL stays this long (ms) after its download starts: Firefox reads it late. */
const REVOKE_AFTER = 40_000;

/** The path's last part, decoded, or as is with a malformed escape: a name from anyone's URL. */
function lastPart(url: URL): string | undefined {
  const last = url.pathname.split('/').at(-1);
  if (!last) return undefined;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

function filenameOf(picture: ImageViewerItem): string {
  if (picture.filename) return picture.filename;
  const url = new URL(picture.src, document.baseURI);
  return (url.protocol.startsWith('http') && lastPart(url)) || 'image';
}

const withoutExtension = (filename: string) => filename.replace(/\.[^.]*$/u, '');

/** `jpg` for `image/jpeg`, `svg` for `image/svg+xml`; nothing for a type that isn't an image. */
function extensionOf(type: string): string | undefined {
  const subtype = /^image\/([a-z0-9]+)(?:$|[+;])/u.exec(type)?.[1];
  return subtype === 'jpeg' ? 'jpg' : subtype;
}

/** `filename` with the extension of an image's `type`, where its own is another or missing. */
function matchType(filename: string, type: string): string {
  const extension = extensionOf(type);
  const own = extensionOf(`image/${/\.([^.]*)$/u.exec(filename)?.[1]?.toLowerCase() ?? ''}`);
  return extension && extension !== own ? `${withoutExtension(filename)}.${extension}` : filename;
}

/** A `data:` URL's file, decoded here: a strict CSP's `connect-src` refuses a fetch of it. */
function decodeDataUrl(src: string): Blob {
  const comma = src.indexOf(',');
  if (comma === -1) throw new Error('A data: URL without data.');
  const header = src.slice('data:'.length, comma);
  const data = src.slice(comma + 1);
  const base64 = /;base64$/iu.test(header);
  const type = header.replace(/;base64$/iu, '');
  if (base64) return new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], {type});
  // Each percent escape is a byte, not UTF-8 text, so a malformed sequence stays as it is.
  const parts = data
    .split(/(%[0-9a-f]{2})/iu)
    .map((part) =>
      /^%[0-9a-f]{2}$/iu.test(part)
        ? new Uint8Array([Number.parseInt(part.slice(1), 16)])
        : new TextEncoder().encode(part),
    );
  return new Blob(parts, {type});
}

/** The file at `src`, without a fetch for a `data:` URL. */
async function readFile(src: string): Promise<Blob> {
  if (src.startsWith('data:')) return decodeDataUrl(src);
  const response = await fetch(src);
  if (!response.ok) throw new Error(`Could not fetch ${src}: ${response.status}.`);
  return response.blob();
}

async function fetchImage(src: string, filename: string): Promise<File | null> {
  let blob: Blob;
  try {
    blob = await readFile(src);
  } catch (error) {
    // The browser may not read it, such as a picture from another origin without CORS. In a tab
    // of its own, a person can still save it, but only while the click still lets the page open
    // one: after a slow server it blocks the tab without a word, so the failure is announced.
    if (!(error instanceof TypeError) || navigator.userActivation?.isActive === false) throw error;
    window.open(src, '_blank', 'noopener');
    return null;
  }
  return new File([blob], matchType(filename, blob.type), {type: blob.type});
}

/** A canvas larger than this, a side or in all, fails in some browsers. */
const MAX_SIDE = 16_384;
const MAX_PIXELS = 16_777_216;

/** `width` × `height` scaled down, its aspect ratio kept, to a canvas every browser draws. */
function canvasSize(width: number, height: number) {
  const scale = Math.min(
    1,
    MAX_SIDE / width,
    MAX_SIDE / height,
    Math.sqrt(MAX_PIXELS / (width * height)),
  );
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}

/**
 * A photo at its own pixels; a drawing, which has none, at twice the picture's size, sharp on
 * most screens. A picture from another origin needs CORS, as a canvas does.
 */
async function drawPng(picture: ImageViewerItem, filename: string): Promise<File> {
  // By the type before any parameter, such as `;charset=utf-8`.
  const vector = extensionOf((await readFile(picture.src)).type) === 'svg';
  const image = new Image();
  image.crossOrigin = 'anonymous';
  // From `src`, not a `blob:` URL, which a strict CSP's `img-src` refuses.
  image.src = picture.src;
  await image.decode();
  const {width, height} = canvasSize(
    vector ? picture.width * 2 : image.naturalWidth,
    vector ? picture.height * 2 : image.naturalHeight,
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')?.drawImage(image, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((png) =>
      png
        ? resolve(new File([png], filename, {type: png.type}))
        : reject(new Error('Could not draw a PNG.')),
    );
  });
}

/** The files of `formats` the picture has, in that order: `source` only with a source. */
export function filesOf(
  picture: ImageViewerItem,
  formats: readonly ImageViewerDownloadFormat[],
): DownloadFile[] {
  const filename = filenameOf(picture);
  return formats.flatMap((format): DownloadFile[] => {
    switch (format) {
      case 'image':
        return [{format, filename, read: () => fetchImage(picture.src, filename)}];
      case 'png': {
        const png = `${withoutExtension(filename)}.png`;
        return [{format, filename: png, read: () => drawPng(picture, png)}];
      }
      case 'source': {
        const {source} = picture;
        if (!source) return [];
        const read = async () => new File([source.text], source.filename, {type: 'text/plain'});
        return [{format, filename: source.filename, read}];
      }
    }
  });
}

/** Saves the file through the browser's downloads, or opens it in a new tab. */
export async function save(file: DownloadFile): Promise<void> {
  const read = await file.read();
  if (read === null) return;
  const url = URL.createObjectURL(read);
  const link = document.createElement('a');
  link.href = url;
  link.download = read.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER);
}
