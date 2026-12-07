// Elanor's tokens as Mermaid's theme, in a color scheme. Mermaid computes shades from its colors, so
// it takes colors it can read, not CSS variables. Elanor's tokens change with the scheme on the
// page's root (`data-color-scheme`, else the system's), so a scheme other than the page's has its
// tokens only in a document of its own: a hidden frame with the page's styles and root, in that
// scheme, where one computed style gives every color at once.

// Engines build without the DOM's types: the page's globals this file uses, as far as it uses them.
interface Probe {
  readonly style: {color: string; fontFamily: string};
}
interface ProbeStyle {
  readonly color: string;
  readonly fontFamily: string;
}
interface Root {
  readonly getAttributeNames: () => string[];
  readonly getAttribute: (name: string) => string | null;
}
/** A `link` or `style` element of the page's. */
interface PageStyle {
  readonly localName: string;
  readonly disabled: boolean;
  /** A link's address, resolved. */
  readonly href?: string;
  readonly nonce?: string;
  readonly textContent: string | null;
  readonly getAttribute: (name: string) => string | null;
}
/** The frame's copy of a page's `link` or `style`. */
interface StyleCopy {
  readonly setAttribute: (name: string, value: string) => void;
  nonce: string;
  textContent: string | null;
  readonly addEventListener: (event: 'load' | 'error', listener: () => void) => void;
  /** `null` until a `link`'s style sheet has loaded. */
  readonly sheet: {readonly type: string} | null;
}
interface ProbeDocument {
  readonly documentElement: {readonly setAttribute: (name: string, value: string) => void};
  readonly head: {readonly append: (...copies: StyleCopy[]) => void};
  readonly body: {readonly append: (...probes: Probe[]) => void};
  readonly createElement: ((tag: 'span') => Probe) & ((tag: 'link' | 'style') => StyleCopy);
  readonly defaultView: {readonly getComputedStyle: (probe: Probe) => ProbeStyle} | null;
}
interface Frame {
  readonly style: {cssText: string};
  readonly contentDocument: ProbeDocument | null;
  readonly remove: () => void;
}
declare const document: {
  readonly documentElement: Root;
  readonly body: {readonly append: (frame: Frame) => void};
  readonly createElement: (tag: 'iframe') => Frame;
  readonly querySelectorAll: (selectors: string) => Iterable<PageStyle>;
};
declare const setTimeout: (run: () => void, milliseconds: number) => number;
declare const clearTimeout: (timer: number) => void;

/** How long the frame waits for the page's style sheets: a sheet that never loads can't block. */
const styleWait = 1_000;

/** A color scheme Elanor's tokens have. */
export type MermaidScheme = 'light' | 'dark';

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

type ThemeColor = keyof typeof tokens;

/**
 * The Mermaid theme's variables that `mermaidDiagrams` sets: the colors of the tokens in its
 * scheme, as hexadecimal, and the interface's typeface.
 */
export type MermaidThemeVariables = Readonly<Partial<Record<ThemeColor, string>>> & {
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

/** The link's attributes a copy of it keeps: what loads its sheet, and for which media. */
const linkAttributes = ['rel', 'media', 'crossorigin', 'integrity', 'referrerpolicy'];

/**
 * A copy in `frame` of a page's `link` or `style` that styles the page: its sheet and what loads
 * it, without its other attributes, such as event handlers; `null` for one that styles nothing,
 * disabled or a link without an address.
 */
function copied(style: PageStyle, frame: ProbeDocument): StyleCopy | null {
  if (style.disabled) return null;
  if (style.localName === 'style') {
    const copy = frame.createElement('style');
    copy.textContent = style.textContent;
    const media = style.getAttribute('media');
    if (media !== null) copy.setAttribute('media', media);
    copy.nonce = style.nonce ?? '';
    return copy;
  }
  if ((style.getAttribute('href') ?? '') === '' || style.href === undefined) return null;
  const copy = frame.createElement('link');
  for (const name of linkAttributes) {
    const value = style.getAttribute(name);
    if (value !== null) copy.setAttribute(name, value);
  }
  copy.setAttribute('href', style.href);
  copy.nonce = style.nonce ?? '';
  return copy;
}

/**
 * Whether each sheet the frame got has loaded within `styleWait`: not one failed or still loading.
 * A `style` has its sheet at once; a `link` loads it, from the page's cache.
 */
async function loaded(copies: readonly StyleCopy[]): Promise<boolean> {
  let timer = 0;
  const late = new Promise<false>((done) => {
    timer = setTimeout(() => done(false), styleWait);
  });
  const all = Promise.all(
    copies.map((copy) =>
      copy.sheet === null
        ? new Promise<boolean>((done) => {
            copy.addEventListener('load', () => done(true));
            copy.addEventListener('error', () => done(false));
          })
        : true,
    ),
  ).then((each) => each.every(Boolean));
  try {
    return await Promise.race([all, late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Elanor's tokens in `scheme` as Mermaid's theme: the interface's typeface at 14 pixels, and the
 * colors as Pele's variables have them. Read in a hidden frame with the page's root attributes and
 * styles, in `scheme`, which it removes; `null` when a style sheet hasn't loaded in it within a
 * second, or failed to. Run in a page only.
 */
export async function elanorTheme(scheme: MermaidScheme): Promise<MermaidThemeVariables | null> {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:absolute;inline-size:0;block-size:0;border:0;visibility:hidden';
  document.body.append(frame);
  try {
    const probing = frame.contentDocument;
    const view = probing?.defaultView;
    if (probing === null || probing === undefined || view === null || view === undefined) {
      throw new Error('Elanor Markdown couldn’t read Mermaid’s colors in a frame of its own.');
    }
    const root = document.documentElement;
    for (const name of root.getAttributeNames()) {
      probing.documentElement.setAttribute(name, root.getAttribute(name) ?? '');
    }
    probing.documentElement.setAttribute('data-color-scheme', scheme);
    // The page's own styles, not those of drawings in it. Its `adoptedStyleSheets` stay its own.
    const copies = [
      ...document.querySelectorAll('link[rel~="stylesheet"], style:not(svg style)'),
    ].flatMap((style) => copied(style, probing) ?? []);
    probing.head.append(...copies);
    // A sheet that didn't load in the frame, still loading or failed: its tokens can't be read, so
    // the theme isn't. (Firefox fails a copy of a sheet still loading in the page at once, once a
    // frame with one has gone, and gives the failed copy an empty sheet.)
    if (!(await loaded(copies))) return null;

    // A probe for each token, and one for the typeface: set together, computed together.
    // SAFETY: `tokens` is a literal object: its keys are its own.
    const variables = Object.keys(tokens) as ThemeColor[];
    const probes = new Map<string, Probe>();
    for (const token of new Set(Object.values(tokens))) {
      const probe = probing.createElement('span');
      // Mixed in sRGB, a token in any color space computes to a color Mermaid can read; a token the
      // page doesn't have, to a transparent one, and Mermaid's own color stays.
      probe.style.color = `color-mix(in srgb, var(--semantic-color-${token}, transparent) 100%, transparent)`;
      probes.set(token, probe);
    }
    const typeface = probing.createElement('span');
    typeface.style.fontFamily = 'var(--semantic-font-family-ui)';
    probing.body.append(...probes.values(), typeface);

    const colors: Partial<Record<ThemeColor, string>> = {};
    for (const variable of variables) {
      const probe = probes.get(tokens[variable]);
      const color =
        probe === undefined ? undefined : hexadecimal(view.getComputedStyle(probe).color);
      if (color !== undefined) colors[variable] = color;
    }
    return {
      ...colors,
      darkMode: scheme === 'dark',
      fontFamily: view.getComputedStyle(typeface).fontFamily,
      fontSize: '14px',
    };
  } finally {
    frame.remove();
  }
}
