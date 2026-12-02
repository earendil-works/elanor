export interface Picture {
  readonly id: string;
  readonly src: string;
  readonly width: number;
  readonly height: number;
  /** What it shows, or an empty string when nobody described it. */
  readonly alt: string;
}

/** Demo only: a landscape drawn in the colors of sky, sun and hills. Use your pictures' URLs. */
function picture(
  id: string,
  width: number,
  height: number,
  alt: string,
  [sky, sun, hills]: readonly [string, string, string],
): Picture {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<rect width="100%" height="100%" fill="${sky}"/>` +
    `<circle cx="72%" cy="30%" r="${Math.min(width, height) * 0.12}" fill="${sun}"/>` +
    `<path d="M0 78 30 42 55 70 80 50 100 80V100H0Z" fill="${hills}" transform="scale(${width / 100} ${height / 100})"/></svg>`;
  return {id, src: `data:image/svg+xml,${encodeURIComponent(svg)}`, width, height, alt};
}

export const ridge = picture('ridge', 1600, 1000, 'The ridge at sunrise', [
  '#dfe7ec',
  '#f4c96b',
  '#4f6a78',
]);
export const tall = picture('tall', 900, 1600, 'A tall cliff at dusk', [
  '#f2ded9',
  '#e98a2e',
  '#7f5a6e',
]);
export const wide = picture('wide', 1600, 400, 'A long ridge at noon', [
  '#e3e1ea',
  '#f79ba8',
  '#4a3973',
]);

export const lake = [
  picture('lake', 1000, 1400, 'A lake between teal hills', ['#edf2f2', '#e9c74c', '#27696e']),
  picture('shore', 1400, 1000, '', ['#d9ece2', '#ffffff', '#378960']),
];

export const descent = [
  picture('path', 900, 1600, 'The path down', ['#f1e6d3', '#d9534f', '#6b4f2a']),
  picture('forest', 1200, 1200, '', ['#dfeadf', '#f4c96b', '#2f5d3a']),
  picture('village', 1600, 900, 'The village from above', ['#e8e3dc', '#e98a2e', '#8a5a3c']),
];

export const trip = [
  picture('dawn', 1600, 1000, 'Hills under a yellow sun', ['#dfe7ec', '#f4c96b', '#4f6a78']),
  picture('dusk', 900, 1600, '', ['#f2ded9', '#e98a2e', '#7f5a6e']),
  picture('green', 1200, 1200, 'Green hills', ['#d9ece2', '#ffffff', '#378960']),
  picture('violet', 1600, 900, '', ['#e3e1ea', '#f79ba8', '#4a3973']),
  picture('teal', 1000, 1400, 'Teal hills at noon', ['#edf2f2', '#e9c74c', '#27696e']),
  picture('desert', 1400, 1000, '', ['#f1e6d3', '#d9534f', '#6b4f2a']),
];

/** "Open Green hills", or by its place, "Open image 2 of 6", with ", 2 more" on the last shown. */
export function openLabel(picture: Picture, index: number, total: number, more = 0): string {
  const name = picture.alt ? `Open ${picture.alt}` : `Open image ${index + 1} of ${total}`;
  return more > 0 ? `${name}, ${more} more` : name;
}
