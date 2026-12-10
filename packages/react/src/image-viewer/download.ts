import type {ImageViewerItem} from './handle.ts';

/**
 * `image` is the file at the picture's `src`; `png`, the picture drawn as a PNG at its own size
 * times the screen's pixel ratio; `source`, its `source`.
 */
export type ImageViewerDownloadFormat = 'image' | 'png' | 'source';

export interface DownloadFile {
  readonly format: ImageViewerDownloadFormat;
  readonly name: string;
  readonly read: () => Promise<Blob>;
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

function nameOf(picture: ImageViewerItem): string {
  if (picture.name) return picture.name;
  const url = new URL(picture.src, document.baseURI);
  return (url.protocol.startsWith('http') && lastPart(url)) || 'image';
}

async function fetchImage(src: string): Promise<Blob> {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`Could not fetch ${src}: ${response.status}.`);
  return response.blob();
}

async function drawPng(picture: ImageViewerItem): Promise<Blob> {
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
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not draw a PNG.'))));
  });
}

/** The files of `formats` the picture has, in that order: `source` only with a source. */
export function filesOf(
  picture: ImageViewerItem,
  formats: readonly ImageViewerDownloadFormat[],
): DownloadFile[] {
  const name = nameOf(picture);
  return formats.flatMap((format): DownloadFile[] => {
    switch (format) {
      case 'image':
        return [{format, name, read: () => fetchImage(picture.src)}];
      case 'png':
        return [
          {format, name: `${name.replace(/\.[^.]*$/u, '')}.png`, read: () => drawPng(picture)},
        ];
      case 'source': {
        const {source} = picture;
        if (!source) return [];
        const text = new Blob([source.text], {type: 'text/plain'});
        return [{format, name: source.name, read: () => Promise.resolve(text)}];
      }
    }
  });
}

/** Saves the file through the browser's downloads. */
export async function save(file: DownloadFile): Promise<void> {
  const url = URL.createObjectURL(await file.read());
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER);
}
