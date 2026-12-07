// Elanor's tokens as Mermaid's theme. Mermaid computes shades from its colors, so it takes colors it
// can read, not CSS variables: they're read from the page when a diagram is drawn.

// Engines build without the DOM's types: the page's globals this file uses, as far as it uses them.
interface Probe {
  readonly style: {color: string; fontFamily: string};
  readonly remove: () => void;
}
declare const document: {
  readonly createElement: (tag: 'span') => Probe;
  readonly body: {readonly append: (probe: Probe) => void};
};
declare const getComputedStyle: (probe: Probe) => {
  readonly color: string;
  readonly fontFamily: string;
};

/** Each of Mermaid's colors that `mermaidDiagrams` sets, as Pele's: the token it is. */
const tokens = {
  background: 'background-canvas',
  edgeLabelBackground: 'background-canvas',
  primaryColor: 'background-fill-secondary',
  mainBkg: 'background-fill-secondary',
  actorBkg: 'background-fill-secondary',
  labelBoxBkgColor: 'background-fill-secondary',
  secondaryColor: 'background-surface',
  tertiaryColor: 'background-surface',
  clusterBkg: 'background-surface',
  noteBkgColor: 'background-surface',
  primaryTextColor: 'text-primary',
  secondaryTextColor: 'text-primary',
  tertiaryTextColor: 'text-primary',
  textColor: 'text-primary',
  titleColor: 'text-primary',
  actorTextColor: 'text-primary',
  labelTextColor: 'text-primary',
  loopTextColor: 'text-primary',
  noteTextColor: 'text-primary',
  signalTextColor: 'text-primary',
  primaryBorderColor: 'border-secondary',
  secondaryBorderColor: 'border-secondary',
  tertiaryBorderColor: 'border-secondary',
  nodeBorder: 'border-secondary',
  clusterBorder: 'border-secondary',
  actorBorder: 'border-secondary',
  labelBoxBorderColor: 'border-secondary',
  noteBorderColor: 'border-secondary',
  lineColor: 'border-primary',
  actorLineColor: 'border-primary',
  signalColor: 'border-primary',
  critBorderColor: 'border-negative',
  critBkgColor: 'background-fill-secondary-negative',
  errorBkgColor: 'background-fill-secondary-negative',
  errorTextColor: 'text-negative',
  // Data series: pie slices, and the scale of mind maps, timelines and others.
  pie1: 'background-fill-data-viz-100',
  pie2: 'background-fill-data-viz-200',
  pie3: 'background-fill-data-viz-300',
  pie4: 'background-fill-data-viz-400',
  pie5: 'background-fill-data-viz-500',
  pie6: 'background-fill-data-viz-600',
  pie7: 'background-fill-data-viz-700',
  pie8: 'background-fill-data-viz-800',
  cScale0: 'background-fill-data-viz-100',
  cScale1: 'background-fill-data-viz-200',
  cScale2: 'background-fill-data-viz-300',
  cScale3: 'background-fill-data-viz-400',
  cScale4: 'background-fill-data-viz-500',
  cScale5: 'background-fill-data-viz-600',
  cScale6: 'background-fill-data-viz-700',
  cScale7: 'background-fill-data-viz-800',
} as const;

/**
 * The Mermaid theme's variables that `mermaidDiagrams` sets: the colors of the tokens the page
 * has, as hexadecimal, and the interface's typeface.
 */
export type MermaidThemeVariables = Readonly<Partial<Record<keyof typeof tokens, string>>> & {
  readonly darkMode: boolean;
  readonly fontFamily: string;
  readonly fontSize: '14px';
};

/**
 * A color computed as `color(srgb …)` as hexadecimal, which Mermaid reads; `undefined` for a
 * transparent one: a token the page doesn't have.
 */
function hexadecimal(color: string): string | undefined {
  const srgb = /^color\(srgb ([\d.e+-]+) ([\d.e+-]+) ([\d.e+-]+)(?: \/ ([\d.e+-]+))?\)$/.exec(
    color,
  );
  if (srgb === null || srgb[4] === '0') return undefined;
  const channels = srgb.slice(1, 4).map((channel) => Number(channel) * 255);
  if (channels.some(Number.isNaN)) return undefined;
  return `#${channels
    .map((channel) =>
      Math.round(Math.min(255, Math.max(0, channel)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Whether a hexadecimal color is dark: its relative luminance below the middle. */
function dark(color: string): boolean {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map(
    (at) => Number.parseInt(color.slice(at, at + 2), 16) / 255,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue < 0.5;
}

/**
 * Elanor's tokens as the page has them now, as Mermaid's theme: the interface's typeface at 14
 * pixels, and colors as Pele's variables have them. Run in a page only.
 */
export function elanorTheme(): MermaidThemeVariables {
  const probe = document.createElement('span');
  document.body.append(probe);
  try {
    const colors: Partial<Record<keyof typeof tokens, string>> = {};
    // SAFETY: `tokens` is a literal object: its entries are its own keys and their tokens.
    for (const [variable, token] of Object.entries(tokens) as [keyof typeof tokens, string][]) {
      // Mixed in sRGB, a token in any color space computes to a color Mermaid can read; a token the
      // page doesn't have, to a transparent one, and Mermaid's own color stays.
      probe.style.color = `color-mix(in srgb, var(--semantic-color-${token}, transparent) 100%, transparent)`;
      const color = hexadecimal(getComputedStyle(probe).color);
      if (color !== undefined) colors[variable] = color;
    }
    probe.style.fontFamily = 'var(--semantic-font-family-ui)';
    return {
      ...colors,
      darkMode: dark(colors.background ?? '#ffffff'),
      fontFamily: getComputedStyle(probe).fontFamily,
      fontSize: '14px',
    };
  } finally {
    probe.remove();
  }
}
