export interface Picture {
  readonly id: string;
  readonly src: string;
  readonly width: number;
  readonly height: number;
  /** What it shows, or an empty string when nobody described it. */
  readonly alt: string;
}

/** Demo only: a landscape drawn in the colors of sky, sun and hills. Use your pictures' URLs. */
function picture(id: string, width: number, height: number, alt: string, colors: string): Picture {
  const [sky, sun, hills] = colors.split(' ');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<rect width="100%" height="100%" fill="${sky}"/>` +
    `<circle cx="72%" cy="30%" r="${Math.min(width, height) * 0.12}" fill="${sun}"/>` +
    `<path d="M0 78 30 42 55 70 80 50 100 80V100H0Z" fill="${hills}" transform="scale(${width / 100} ${height / 100})"/></svg>`;
  return {id, src: `data:image/svg+xml,${encodeURIComponent(svg)}`, width, height, alt};
}

export const sun = picture(
  'sun',
  1600,
  1000,
  'Hills under a yellow sun',
  '#dfe7ec #f4c96b #4f6a78',
);
export const tall = picture('tall', 900, 1600, 'A tall cliff at dusk', '#f2ded9 #e98a2e #7f5a6e');
export const wide = picture('wide', 1600, 400, 'A long ridge at noon', '#e3e1ea #f79ba8 #4a3973');

export const pictures: readonly Picture[] = [
  sun,
  picture('dusk', 900, 1600, '', '#f2ded9 #e98a2e #7f5a6e'),
  picture('green', 1200, 1200, 'Green hills', '#d9ece2 #ffffff #378960'),
  picture('violet', 1600, 900, '', '#e3e1ea #f79ba8 #4a3973'),
  picture('lake', 1000, 1400, 'A lake between teal hills', '#edf2f2 #e9c74c #27696e'),
  picture('desert', 1400, 1000, '', '#f1e6d3 #d9534f #6b4f2a'),
];

/** "Open Green hills", or by its place, "Open image 2 of 6", with ", 2 more" on the last shown. */
export function openLabel(picture: Picture, index: number, total: number, more = 0): string {
  const name = picture.alt ? `Open ${picture.alt}` : `Open image ${index + 1} of ${total}`;
  return more > 0 ? `${name}, ${more} more` : name;
}
