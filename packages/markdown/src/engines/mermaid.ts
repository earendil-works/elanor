import {diagramEngine, type DiagramEngine} from './diagram.ts';
import type {EngineOptions} from './kept.ts';
import {withoutRejected} from './mermaid-markup.ts';
import {elanorTheme, type MermaidThemeVariables} from './mermaid-theme.ts';
import {loadedOnce} from './once.ts';
import {inDevelopment, warnIfUntested} from './untested.ts';

/** The Mermaid version `mermaidDiagrams` is tested with; another warns in development. */
const testedMermaid = '12';

/** The longest source Mermaid draws: a longer one stays as written. Mermaid's own default. */
export const mermaidMaxTextSize = 50_000;

/**
 * The configuration settings a diagram's source can't change, with front matter or an `%%{init}%%`
 * directive: Mermaid's own, and those that keep its drawing safe and in Elanor's look.
 */
const secure: readonly string[] = [
  'secure',
  'securityLevel',
  'startOnLoad',
  'maxTextSize',
  'maxEdges',
  'suppressErrorRendering',
  'htmlLabels',
  'theme',
  'themeVariables',
  'themeCSS',
  'darkMode',
  'look',
  'fontFamily',
  'altFontFamily',
  'fontSize',
  'arrowMarkerAbsolute',
];

/** The configuration `mermaidDiagrams` gives Mermaid before each diagram. */
export interface MermaidConfig {
  readonly startOnLoad: false;
  /** Labels as text, without HTML; no click callbacks; links through Mermaid's URL check. */
  readonly securityLevel: 'strict';
  /** Labels as SVG text, not HTML in `foreignObject`. */
  readonly htmlLabels: false;
  /** Drawn without hand-drawn strokes or drop shadows. */
  readonly look: 'classic';
  readonly theme: 'base';
  readonly themeVariables: MermaidThemeVariables;
  readonly fontFamily: string;
  readonly fontSize: 14;
  readonly maxTextSize: number;
  /** An error throws instead of drawing a picture of it. */
  readonly suppressErrorRendering: true;
  /** The settings a diagram's front matter or directives can't change. */
  readonly secure: string[];
}

/** What `mermaidDiagrams` uses of Mermaid: its default export. Tested with Mermaid 12.4. */
export interface Mermaid {
  readonly initialize: (config: MermaidConfig) => void;
  /** Resolves to `false` for a source Mermaid can't parse. */
  readonly parse: (
    source: string,
    options: {readonly suppressErrors: true},
  ) => Promise<{readonly diagramType: string} | false>;
  readonly render: (id: string, source: string) => Promise<{readonly svg: string}>;
}

/** The configuration with Elanor's tokens as the page has them now. */
function configNow(): MermaidConfig {
  const themeVariables = elanorTheme();
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    htmlLabels: false,
    look: 'classic',
    theme: 'base',
    themeVariables,
    fontFamily: themeVariables.fontFamily,
    fontSize: 14,
    maxTextSize: mermaidMaxTextSize,
    suppressErrorRendering: true,
    secure: [...secure],
  };
}

/** Mermaid's `info` diagram is its version. */
async function versionOf(mermaid: Mermaid, id: string): Promise<string | undefined> {
  const {svg} = await mermaid.render(id, 'info');
  return /\bv(\d+\.\d+\.\d+)\b/.exec(svg)?.[1];
}

/**
 * A diagram engine drawing with Mermaid, which `load` loads when a diagram first needs it, such as
 * `() => import('mermaid').then((module) => module.default)`. Mermaid measures text in the page,
 * so the engine draws in a browser only: elsewhere, such as on a server, a diagram stays as written,
 * and Mermaid isn't loaded. A source Mermaid can't parse or draw stays as written too; any other
 * error is reported.
 *
 * Mermaid keeps one configuration for the page, so the engine sets it before each diagram, with
 * Elanor's tokens as the page has them then as the drawing's colors. Mermaid computes shades from
 * them, so it can't take CSS variables, and a drawing keeps its colors: to follow a change of color
 * scheme, keep an engine for each scheme. Don't configure the same Mermaid for other drawings.
 */
export function mermaidDiagrams(load: () => Promise<Mermaid>, kept?: EngineOptions): DiagramEngine {
  // Mermaid draws in the page, under the drawing's id: unique on the page, each engine's own start
  // and then the drawing's number. `Diagram` gives the drawing's ids a prefix of its own.
  const idStart = `mermaid-${Math.random().toString(36).slice(2, 10)}`;
  let drawings = 0;
  const nextId = () => {
    drawings += 1;
    return `${idStart}-${drawings}`;
  };

  const library = loadedOnce(async () => {
    const mermaid = await load();
    if (inDevelopment()) {
      mermaid.initialize(configNow());
      const version = await versionOf(mermaid, nextId()).catch(() => undefined);
      warnIfUntested('Mermaid', version, testedMermaid);
    }
    return mermaid;
  });

  return diagramEngine(async (source) => {
    if (!('document' in globalThis) || source.length > mermaidMaxTextSize) return null;
    const mermaid = await library.get();
    mermaid.initialize(configNow());
    if ((await mermaid.parse(source, {suppressErrors: true})) === false) return null;
    const id = nextId();
    let svg: string;
    try {
      ({svg} = await mermaid.render(id, source));
    } catch {
      // Mermaid parsed it but couldn't draw it.
      return null;
    }
    return withoutRejected(svg);
  }, kept);
}
