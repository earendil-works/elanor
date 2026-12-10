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

/** Percent-decoded bytes; a `%` without two hex digits stays as it is. */
function percentDecode(text: string): Uint8Array<ArrayBuffer> {
  const bytes = new TextEncoder().encode(text);
  const decoded = new Uint8Array(bytes.length);
  let length = 0;
  for (let at = 0; at < bytes.length; at++) {
    const high = hexValue(bytes[at + 1]);
    const low = hexValue(bytes[at + 2]);
    if (bytes[at] === 0x25 && high !== undefined && low !== undefined) {
      decoded[length++] = high * 16 + low;
      at += 2;
    } else decoded[length++] = bytes[at] ?? 0;
  }
  return decoded.slice(0, length);
}

/** An ASCII hex digit's value. */
function hexValue(byte: number | undefined): number | undefined {
  if (byte === undefined) return undefined;
  if (byte >= 0x30 && byte <= 0x39) return byte - 0x30;
  const lower = byte | 0x20;
  return lower >= 0x61 && lower <= 0x66 ? lower - 0x61 + 10 : undefined;
}

/** A `data:` URL's type, whether it's base64, and its data, as the Fetch standard reads them. */
function parseDataUrl(src: string) {
  const input = src.replace(/[\t\n\r]/gu, '').split('#')[0] ?? '';
  const comma = input.indexOf(',');
  if (comma === -1) throw new Error('A data: URL without data.');
  let type = input.slice('data:'.length, comma).trim();
  const base64 = /;\u0020*base64$/iu.exec(type);
  if (base64) type = type.slice(0, base64.index);
  if (type.startsWith(';')) type = `text/plain${type}`;
  return {
    type: type || 'text/plain;charset=US-ASCII',
    base64: base64 !== null,
    data: input.slice(comma + 1),
  };
}

/** A `data:` URL's file, decoded here: a strict CSP's `connect-src` refuses a fetch of it. */
export function decodeDataUrl(src: string): Blob {
  const {type, base64, data} = parseDataUrl(src);
  const bytes = percentDecode(data);
  if (!base64) return new Blob([bytes], {type});
  const binary = atob(new TextDecoder('latin1').decode(bytes));
  return new Blob([Uint8Array.from(binary, (char) => char.charCodeAt(0))], {type});
}

/**
 * The picture's type, without reading its file: a `data:` URL's own, else its server's, else
 * none, such as when the page's CSP refuses the fetch.
 */
async function typeOf(src: string): Promise<string> {
  if (src.startsWith('data:')) return parseDataUrl(src).type;
  try {
    const response = await fetch(src);
    void response.body?.cancel();
    return response.headers.get('Content-Type') ?? '';
  } catch {
    return '';
  }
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
  // By the type before any parameter, such as `;charset=utf-8`. Without one, a photo, which
  // `img-src` and CORS may still let it draw.
  const vector = extensionOf(await typeOf(picture.src)) === 'svg';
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
