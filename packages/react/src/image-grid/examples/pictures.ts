export interface Picture {
  readonly id: string;
  readonly src: string;
  readonly width: number;
  readonly height: number;
  /** What it shows, or an empty string when nobody described it. */
  readonly alt: string;
}

interface Colors {
  readonly sky: string;
  readonly sun: string;
  readonly hills: string;
}

/** Demo only: a drawn landscape as a data URL. Use your own pictures' URLs. */
function landscape(width: number, height: number, {sky, sun, hills}: Colors): string {
  const radius = Math.round(Math.min(width, height) * 0.12);
  const at = (share: number, of: number) => Math.round(share * of);
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<rect width="${width}" height="${height}" fill="${sky}"/>` +
      `<circle cx="${at(0.72, width)}" cy="${at(0.3, height)}" r="${radius}" fill="${sun}"/>` +
      `<path d="M0 ${at(0.78, height)} L${at(0.3, width)} ${at(0.42, height)} L${at(0.55, width)} ${at(0.7, height)} L${at(0.8, width)} ${at(0.5, height)} L${width} ${at(0.8, height)} V${height} H0 Z" fill="${hills}"/>` +
      '</svg>',
  )}`;
}

function picture(id: string, width: number, height: number, alt: string, colors: Colors): Picture {
  return {id, src: landscape(width, height, colors), width, height, alt};
}

export const sun = picture('sun', 1600, 1000, 'Hills under a yellow sun', {
  sky: '#dfe7ec',
  sun: '#f4c96b',
  hills: '#4f6a78',
});

export const pictures: readonly Picture[] = [
  sun,
  picture('dusk', 900, 1600, '', {sky: '#f2ded9', sun: '#e98a2e', hills: '#7f5a6e'}),
  picture('green', 1200, 1200, 'Green hills', {sky: '#d9ece2', sun: '#ffffff', hills: '#378960'}),
  picture('violet', 1600, 900, '', {sky: '#e3e1ea', sun: '#f79ba8', hills: '#4a3973'}),
  picture('lake', 1000, 1400, 'A lake between teal hills', {
    sky: '#edf2f2',
    sun: '#e9c74c',
    hills: '#27696e',
  }),
  picture('desert', 1400, 1000, '', {sky: '#f1e6d3', sun: '#d9534f', hills: '#6b4f2a'}),
];

export const tall = picture('tall', 900, 1600, 'A tall cliff at dusk', {
  sky: '#f2ded9',
  sun: '#e98a2e',
  hills: '#7f5a6e',
});

export const wide = picture('wide', 1600, 400, 'A long ridge at noon', {
  sky: '#e3e1ea',
  sun: '#f79ba8',
  hills: '#4a3973',
});

/** "Open Green hills", or by its place, "Open image 2 of 6", with ", 2 more" on the last shown. */
export function openLabel(picture: Picture, index: number, total: number, more = 0): string {
  const name = picture.alt ? `Open ${picture.alt}` : `Open image ${index + 1} of ${total}`;
  return more > 0 ? `${name}, ${more} more` : name;
}
