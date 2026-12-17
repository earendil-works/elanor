import {readFile, stat} from 'node:fs/promises';
import {resolve} from 'node:path';

import {type ApiToken, type ApiTokenValue, loadTokens} from './api.ts';
import {fontsDist} from './packages.ts';
import {firstFamily, tokenAreaHref, tokenAreaPage, tokenBrandOptions} from './token-pages.ts';

// Fonts page data, read at build time from the fonts package and each brand's token catalogue.

interface FamilySpec {
  readonly stylesheet: string;
  /** Every license file the stylesheet's fonts need, in `licenses/`. */
  readonly licenses: readonly string[];
  readonly role: string;
  readonly sample: string;
}

const familySpecs: readonly FamilySpec[] = [
  {
    stylesheet: 'niphra-serif.css',
    licenses: ['niphra-serif.txt', 'niphra-serif-extended.txt', 'niphra-arabic.txt'],
    role: 'Serif for text and headings.',
    sample: 'Sphinx of black quartz, judge my vow.',
  },
  {
    stylesheet: 'niphra-sans.css',
    licenses: ['niphra-sans.txt', 'niphra-arabic.txt'],
    role: 'Sans-serif, made from Atkinson Hyperlegible Next.',
    sample: 'Sphinx of black quartz, judge my vow.',
  },
  {
    stylesheet: 'niphra-mono.css',
    licenses: ['niphra-mono.txt'],
    role: 'Monospace for code.',
    sample: 'if (count >= 10) stop();',
  },
  {
    stylesheet: 'departure-mono.css',
    licenses: ['departure-mono.txt'],
    role: 'Pixel monospace for Lefos.',
    sample: 'Pack my box with five dozen liquor jugs.',
  },
];

const licensesHref = 'https://github.com/earendil-works/elanor/blob/main/packages/fonts/licenses';

export interface FontLink {
  readonly label: string;
  readonly href: string;
}

export interface FontFace {
  /** `400`, `700 italic`, … */
  readonly label: string;
  readonly weight: string;
  readonly style: string;
  /** No file has this face; the browser synthesizes it. */
  readonly synthesized: boolean;
}

/** A variable font: the sample at one of `stops`, `regular` first, upright or, with `italic`, slanted. */
export interface VariableFontSpecimen {
  readonly kind: 'variable';
  readonly stops: readonly number[];
  readonly regular: number;
  readonly italic: boolean;
}

/** Static fonts: the sample once per face. */
export interface StaticFontSpecimen {
  readonly kind: 'static';
  readonly faces: readonly FontFace[];
}

/** How the page shows a family's weights. */
export type FontSpecimen = VariableFontSpecimen | StaticFontSpecimen;

/** The text styles and family tokens that use a family in one brand. */
export interface FontUsage {
  readonly brand: string;
  readonly label: string;
  readonly styles: readonly FontLink[];
  readonly tokens: readonly FontLink[];
}

export interface FontFamily {
  /** The stylesheet without `.css`; also the section's anchor. */
  readonly id: string;
  /** The CSS `font-family` name. */
  readonly name: string;
  readonly stylesheet: string;
  readonly role: string;
  readonly sample: string;
  readonly specimen: FontSpecimen;
  /** The lightest to the boldest weight, e.g. `100–900`. */
  readonly weights: string;
  /** E.g. `normal, italic`. */
  readonly styles: string;
  /** E.g. `4 WOFF2 files, 35–43 KB each`. */
  readonly files: string;
  /** SIL OFL 1.1 license files, labelled by filename. */
  readonly licenses: readonly FontLink[];
  readonly usage: readonly FontUsage[];
}

/** A primitive family token that names a font the package does not include. */
export interface MissingFont {
  readonly cssVariable: string;
  readonly name: string;
}

export interface FontsPage {
  readonly families: readonly FontFamily[];
  readonly missing: readonly MissingFont[];
}

// Stylesheets

interface FaceRule {
  readonly family: string;
  readonly weight: string;
  readonly style: string;
  readonly file: string;
  readonly format: string;
}

/** The stylesheet's web font faces; faces of device fonts (`local()`, such as a metric-matched fallback) are skipped. */
function faceRules(css: string, stylesheet: string): FaceRule[] {
  const rules: FaceRule[] = [];
  for (const [, block = ''] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const read = (property: string) => {
      const value = new RegExp(`${property}:\\s*([^;]+);`).exec(block)?.[1]?.trim();
      if (!value) throw new Error(`${stylesheet}: @font-face without ${property}`);
      return value;
    };
    const src = read('src');
    if (src.startsWith('local(')) continue;
    const url = /url\('\.\/files\/([^']+)'\)\s*format\('([^']+)'\)/.exec(src);
    if (!url?.[1] || !url[2]) throw new Error(`${stylesheet}: unexpected src ${src}`);
    rules.push({
      family: read('font-family').replaceAll(/['"]/g, ''),
      weight: read('font-weight'),
      style: read('font-style'),
      file: url[1],
      format: url[2],
    });
  }
  return rules;
}

/** `400` → `['400']`; a variable range `400 700` → `['400', '700']`. */
const weightsOf = (weight: string) => weight.split(/\s+/);
const faceLabel = (weight: string, style: string) =>
  style === 'normal' ? weight : `${weight} ${style}`;
const kilobytes = (bytes: number) => Math.round(bytes / 1000);

/**
 * The weights a variable font's preview offers from `lightest` to `boldest`: every hundred when there are at most
 * five, else the lightest, light (300), `regular`, bold (700) and the boldest.
 */
function previewStops(lightest: number, boldest: number, regular: number): number[] {
  const hundreds = Array.from(
    {length: Math.floor((boldest - lightest) / 100) + 1},
    (_, index) => lightest + index * 100,
  );
  if (hundreds.length <= 5) return hundreds;
  return [...new Set([lightest, 300, regular, 700, boldest])]
    .filter((weight) => weight >= lightest && weight <= boldest)
    .sort((a, b) => a - b);
}

// Tokens

/** The first family a token names, in every context. */
function familiesOf(token: ApiToken): string[] {
  const contexts = Object.values(token.contexts ?? {}).flatMap((byContext): ApiTokenValue[] =>
    Object.values(byContext),
  );
  return [token, ...contexts]
    .map((value) => firstFamily(value.value))
    .filter((family) => family !== undefined);
}

interface BrandTypography {
  readonly brand: string;
  readonly label: string;
  readonly styles: ReadonlyArray<FontLink & {readonly paths: readonly string[]}>;
  readonly tokens: ReadonlyArray<FontLink & {readonly path: string}>;
  readonly byPath: ReadonlyMap<string, ApiToken>;
}

/** Each enabled brand's typography groups and family tokens, as listed on its typography page. */
async function brandTypography(): Promise<BrandTypography[]> {
  const brands = (await tokenBrandOptions()).filter((brand) => brand.enabled);
  return Promise.all(
    brands.map(async (brand) => {
      const page = await tokenAreaPage(brand.id, 'typography');
      const href = tokenAreaHref(brand.id, 'typography');
      const groups = page.sections.flatMap((section) =>
        section.groups.map((group) => ({section, group})),
      );
      return {
        brand: brand.id,
        label: brand.label,
        styles: groups
          .filter(({group}) => group.id !== 'families' && group.id !== 'weights')
          .map(({section, group}) => ({
            label: section.id === 'headings' ? `${group.label} headings` : group.label,
            href: `${href}#${section.id}-${group.id}`,
            paths: group.entries.flatMap((entry) => entry.states.map((state) => state.path)),
          })),
        tokens: groups
          .filter(({group}) => group.id === 'families')
          .flatMap(({group}) => group.entries.flatMap((entry) => entry.states))
          .map((state) => ({
            label: state.cssVariable,
            href: `${href}#${state.id}`,
            path: state.path,
          })),
        byPath: new Map((await loadTokens(brand.id)).map((token) => [token.path, token])),
      };
    }),
  );
}

function usageOf(name: string, brands: readonly BrandTypography[]): FontUsage[] {
  return brands
    .map((brand) => {
      const uses = (path: string) => {
        const token = brand.byPath.get(path);
        return token ? familiesOf(token).includes(name) : false;
      };
      return {
        brand: brand.brand,
        label: brand.label,
        styles: brand.styles
          .filter((style) => style.paths.some(uses))
          .map(({label, href}) => ({label, href})),
        tokens: brand.tokens
          .filter((token) => uses(token.path))
          .map(({label, href}) => ({label, href})),
      };
    })
    .filter((usage) => usage.styles.length > 0 || usage.tokens.length > 0);
}

// Page

/** The preview of a variable font, or the faces of static fonts; `faces` has one rule per weight and style. */
function specimenOf(faces: readonly FaceRule[], lightest: number, boldest: number): FontSpecimen {
  // A variable font's face covers a weight range (`400 700`).
  if (faces.some((rule) => weightsOf(rule.weight).length > 1)) {
    const regular = Math.min(Math.max(400, lightest), boldest);
    return {
      kind: 'variable',
      stops: previewStops(lightest, boldest, regular),
      regular,
      italic: faces.some((rule) => rule.style === 'italic'),
    };
  }
  const shown: FontFace[] = faces.map((rule) => ({
    label: faceLabel(rule.weight, rule.style),
    weight: rule.weight,
    style: rule.style,
    synthesized: false,
  }));
  // Text styles use bold; without a bold file, show the synthesized face.
  if (boldest < 600)
    shown.push({label: '700, synthesized', weight: '700', style: 'normal', synthesized: true});
  return {kind: 'static', faces: shown};
}

async function family(spec: FamilySpec, brands: readonly BrandTypography[]): Promise<FontFamily> {
  const rules = faceRules(
    await readFile(resolve(fontsDist, spec.stylesheet), 'utf8'),
    spec.stylesheet,
  );
  const name = rules[0]?.family;
  if (!name || rules.some((rule) => rule.family !== name))
    throw new Error(`${spec.stylesheet} must declare one family`);

  const sizes = await Promise.all(
    rules.map(async (rule) => kilobytes((await stat(resolve(fontsDist, 'files', rule.file))).size)),
  );
  const low = Math.min(...sizes);
  const high = Math.max(...sizes);
  const formats = [...new Set(rules.map((rule) => rule.format.toUpperCase()))].join(', ');
  // A face can be split into several files by unicode-range (Latin, Greek, Arabic …); each style is shown once.
  const styles = [...new Map(rules.map((rule) => [`${rule.weight} ${rule.style}`, rule])).values()];
  const files =
    rules.length === 1
      ? `1 ${formats} file, ${low} KB`
      : `${rules.length} ${formats} files, ${low === high ? low : `${low}–${high}`} KB each` +
        (rules.length > styles.length
          ? ', split by script: a page loads the ones its text needs'
          : '');

  const weights = styles.flatMap((rule) => weightsOf(rule.weight).map(Number));
  const lightest = Math.min(...weights);
  const boldest = Math.max(...weights);

  return {
    id: spec.stylesheet.replace(/\.css$/, ''),
    name,
    stylesheet: spec.stylesheet,
    role: spec.role,
    sample: spec.sample,
    specimen: specimenOf(styles, lightest, boldest),
    weights: lightest === boldest ? `${lightest}` : `${lightest}–${boldest}`,
    styles: [...new Set(styles.map((rule) => rule.style))].join(', '),
    files,
    licenses: spec.licenses.map((file) => ({label: file, href: `${licensesHref}/${file}`})),
    usage: usageOf(name, brands),
  };
}

export async function fontsPage(): Promise<FontsPage> {
  const brands = await brandTypography();
  const families = await Promise.all(familySpecs.map((spec) => family(spec, brands)));
  const shipped = new Set(families.map((item) => item.name));

  const missing = new Map<string, MissingFont>();
  for (const brand of brands) {
    for (const token of brand.byPath.values()) {
      if (token.type !== 'fontFamily' || !token.path.startsWith('primitive.')) continue;
      const name = firstFamily(token.value);
      if (name && !shipped.has(name))
        missing.set(`${token.cssVariable} ${name}`, {cssVariable: token.cssVariable, name});
    }
  }
  return {families, missing: [...missing.values()]};
}
