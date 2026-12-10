import type {ImageViewerItem} from './handle.ts';

/**
 * `image` is the file at the picture's `src`; `png`, the picture drawn as a PNG at its own size
 * times the screen's pixel ratio; `source`, its `source`.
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

async function fetchImage(src: string, filename: string): Promise<File | null> {
  let response: Response;
  try {
    response = await fetch(src);
  } catch {
    // The browser may not read it, such as a picture from another origin without CORS. In a tab
    // of its own, a person can still save it.
    window.open(src, '_blank', 'noopener');
    return null;
  }
  if (!response.ok) throw new Error(`Could not fetch ${src}: ${response.status}.`);
  const blob = await response.blob();
  return new File([blob], matchType(filename, blob.type), {type: blob.type});
}

async function drawPng(picture: ImageViewerItem, filename: string): Promise<File> {
  const image = new Image();
  // Else a picture from another origin taints the canvas; its server must allow CORS.
  image.crossOrigin = 'anonymous';
  image.src = picture.src;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * devicePixelRatio);
  canvas.height = Math.round(picture.height * devicePixelRatio);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) =>
      blob
        ? resolve(new File([blob], filename, {type: blob.type}))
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
