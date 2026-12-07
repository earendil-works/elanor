import type {DiagramEngine, DiagramEngineOptions} from './diagram.ts';
import {kept} from './kept.ts';
import {withoutRejected} from './mermaid-markup.ts';
import {elanorTheme, type MermaidScheme, type MermaidThemeVariables} from './mermaid-theme.ts';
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

/** The configuration with `themeVariables`. */
function configWith(themeVariables: MermaidThemeVariables): MermaidConfig {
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

// Engines build without the DOM's types: the page's global this file uses, as far as it uses it.
declare const document: {readonly createElement: (tag: 'template') => {innerHTML: string}};

/**
 * Whether the page refuses HTML as a string: it enforces Trusted Types without a default policy.
 * Tried in a template, whose content is inert.
 */
function refusesHtml(): boolean {
  const template = document.createElement('template');
  try {
    template.innerHTML = '';
    return false;
  } catch {
    return true;
  }
}

/** Mermaid's own theme in `scheme`, for a diagram drawn without Elanor's tokens. */
const mermaidTheme = (scheme: MermaidScheme): MermaidThemeVariables => ({
  darkMode: scheme === 'dark',
  fontFamily: 'sans-serif',
  fontSize: '14px',
});

/** Mermaid's `info` diagram is its version. */
async function versionOf(mermaid: Mermaid, id: string): Promise<string | undefined> {
  const {svg} = await mermaid.render(id, 'info');
  return /\bv(\d+\.\d+\.\d+)\b/.exec(svg)?.[1];
}

/** A diagram engine for each of Elanor's color schemes, drawing with one Mermaid. */
export interface MermaidDiagrams {
  readonly light: DiagramEngine;
  readonly dark: DiagramEngine;
}

export interface MermaidOptions extends DiagramEngineOptions {
  /**
   * Mermaid's theme in a scheme: by default, Elanor's tokens in it, read from the page's styles as
   * each diagram draws. `null` when it can't be read yet: the diagram draws in Mermaid's own
   * colors, and the engine doesn't keep it.
   */
  readonly theme?: ((scheme: MermaidScheme) => Promise<MermaidThemeVariables | null>) | undefined;
}

/**
 * Diagram engines drawing with Mermaid, one for each color scheme: Mermaid computes shades from its
 * colors, so it can't take CSS variables, and a drawing keeps the colors of its scheme. Pass the
 * one for the scheme the page shows to `Diagram`. `load` loads Mermaid when a diagram first needs
 * it, such as `() => import('mermaid').then((module) => module.default)`.
 *
 * Mermaid measures text in the page, so the engines draw in a browser only: elsewhere, such as on
 * a server, a diagram stays as written, and Mermaid isn't loaded. A source Mermaid can't parse or
 * draw stays as written too; any other error is reported. Mermaid writes HTML into the page
 * itself, which no engine's `trustedTypesPolicy` reaches: on a page that enforces Trusted Types,
 * it needs a `default` policy, and without one each diagram shows its source and reports why.
 *
 * Each engine reads Elanor's tokens in its scheme as each diagram draws, in a hidden frame with the
 * page's styles, whichever scheme the page shows. Mermaid keeps one configuration for the page, so
 * the engines draw one diagram at a time, each with its own: make one pair for the page, and don't
 * configure the same Mermaid for other drawings. `size`: how many drawings each engine keeps;
 * `theme`: Mermaid's theme in each scheme, if not Elanor's.
 */
export function mermaidDiagrams(
  load: () => Promise<Mermaid>,
  {theme = elanorTheme, size, trustedTypesPolicy}: MermaidOptions = {},
): MermaidDiagrams {
  // Mermaid draws in the page, under the drawing's id: unique on the page, the engines' own start
  // and then the drawing's number. `Diagram` gives the drawing's ids a prefix of its own.
  const idStart = `mermaid-${Math.random().toString(36).slice(2, 10)}`;
  let drawings = 0;
  const nextId = () => {
    drawings += 1;
    return `${idStart}-${drawings}`;
  };

  // One diagram at a time, from configuring Mermaid to its drawing: Mermaid's configuration is
  // the page's, and parsing and drawing wait for each other.
  let queue: Promise<void> = Promise.resolve();
  // How many diagrams are in the queue, and whether the theme couldn't be read for one of them:
  // the others waiting with it don't wait for it again. The next diagram after them reads it.
  let waiting = 0;
  let unreadable = false;
  const inTurn = <Result>(step: () => Promise<Result>): Promise<Result> => {
    waiting += 1;
    const turn = queue.then(step);
    queue = turn.then(
      () => {},
      () => {
        // The diagram's own caller gets the failure; the next diagram draws anyway.
      },
    );
    void queue.then(() => {
      waiting -= 1;
      if (waiting === 0) unreadable = false;
    });
    return turn;
  };
  /** The theme in `scheme`, or Mermaid's own when it can't be read; and whether it was read. */
  const themeIn = async (scheme: MermaidScheme) => {
    const read = unreadable ? null : await theme(scheme);
    unreadable = read === null;
    return {variables: read ?? mermaidTheme(scheme), read: read !== null} as const;
  };

  const library = loadedOnce(async () => {
    const mermaid = await load();
    if (inDevelopment()) {
      const version = await inTurn(async () => {
        // Mermaid's version is the same in any colors: no theme to wait for.
        mermaid.initialize(configWith(mermaidTheme('light')));
        return versionOf(mermaid, nextId()).catch(() => undefined);
      });
      // A version it couldn't draw, such as on a page that refuses Mermaid's HTML, is no other.
      if (version !== undefined) warnIfUntested('Mermaid', version, testedMermaid);
    }
    return mermaid;
  });

  const engineFor = (scheme: MermaidScheme): DiagramEngine => {
    const drawings = kept<string>({size});
    const draw = async (source: string, themed: {read: boolean}) => {
      if (!('document' in globalThis) || source.length > mermaidMaxTextSize) return null;
      const mermaid = await library.get();
      return inTurn(async () => {
        const {variables, read} = await themeIn(scheme);
        themed.read = read;
        mermaid.initialize(configWith(variables));
        if ((await mermaid.parse(source, {suppressErrors: true})) === false) return null;
        let svg: string;
        try {
          ({svg} = await mermaid.render(nextId(), source));
        } catch (error) {
          // Mermaid writes HTML into the page itself, which a page that enforces Trusted Types
          // refuses without a default policy: no engine's policy reaches it. That's the page's,
          // not the source's, so it's reported.
          if (error instanceof TypeError && refusesHtml()) {
            throw new Error(
              'Mermaid can’t draw on a page that enforces Trusted Types without a default policy.',
              {cause: error},
            );
          }
          // Mermaid parsed it but couldn't draw it.
          return null;
        }
        return withoutRejected(svg);
      });
    };
    return {
      // A drawing in Mermaid's own colors isn't kept: the next one may have the theme.
      draw: (source) => {
        const themed = {read: true};
        return drawings.get(
          source,
          () => draw(source, themed),
          () => themed.read,
        );
      },
      peek: (source) => drawings.peek(source),
      trustedTypesPolicy,
    };
  };

  return {light: engineFor('light'), dark: engineFor('dark')};
}
