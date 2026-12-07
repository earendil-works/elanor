import type {MathLayout} from '../core/nodes.ts';
import {kept, type EngineOptions} from './kept.ts';

export type {EngineOptions} from './kept.ts';

/**
 * Draws TeX as a formula's HTML, or returns `null` for TeX it can't draw, which then shows as
 * written. It draws at once: what takes time is loading it.
 */
export type MathRenderer = (tex: string, layout: MathLayout) => string | null;

/** Draws formulas: `Formula` takes one. Make it with `mathEngine`. */
export interface MathEngine {
  /** The formula's HTML, or `null` for TeX the renderer can't draw. Loads the renderer first. */
  readonly draw: (tex: string, layout: MathLayout) => Promise<string | null>;
  /** The formula's HTML, drawn at once, or `null`; `undefined` until the renderer has loaded. */
  readonly peek: (tex: string, layout: MathLayout) => string | null | undefined;
}

/**
 * A math engine that loads its renderer with `load` when a formula first needs one, such as by
 * importing KaTeX. It keeps the renderer, so later formulas draw at once, also on mount; a load
 * that failed is tried again by the next formula. It keeps no drawings: drawing again costs less
 * than keeping them.
 */
export function mathEngine(load: () => Promise<MathRenderer>): MathEngine {
  let renderer: MathRenderer | undefined;
  let loading: Promise<MathRenderer> | undefined;

  const loaded = () => {
    if (renderer !== undefined) return Promise.resolve(renderer);
    if (loading !== undefined) return loading;
    // Also a `load` that throws at once gives a rejected promise.
    const loadingNow = Promise.resolve().then(load);
    loading = loadingNow;
    loadingNow.then(
      (loadedNow) => {
        renderer = loadedNow;
      },
      () => {
        // Whoever asked gets the failure; the next formula loads again.
        loading = undefined;
      },
    );
    return loadingNow;
  };

  return {
    draw: async (tex, layout) => (await loaded())(tex, layout),
    peek: (tex, layout) => renderer?.(tex, layout),
  };
}

/** Draws a Mermaid diagram's source as SVG markup, or resolves to `null` when it can't. */
export type DiagramDrawer = (source: string) => Promise<string | null>;

/** Draws diagrams: `Diagram` takes one. Make it with `diagramEngine`. */
export interface DiagramEngine {
  /** The diagram's SVG, or `null` for a source it can't draw: the one kept, or a new drawing. */
  readonly draw: (source: string) => Promise<string | null>;
  /** The diagram's SVG drawn before, `null` for a source it couldn't draw, `undefined` if not yet. */
  readonly peek: (source: string) => string | null | undefined;
}

/**
 * A diagram engine that draws with `draw` and keeps its drawings, so a diagram drawn before shows
 * at once, also on mount. Each engine keeps its own: make one for each app, or each request on a
 * server.
 */
export function diagramEngine(draw: DiagramDrawer, options?: EngineOptions): DiagramEngine {
  const drawings = kept<string>(options);
  return {
    draw: (source) => drawings.get(source, () => draw(source)),
    peek: (source) => drawings.peek(source),
  };
}

/**
 * Colors code by its language: resolves to its colored lines, or `null` for code it can't color,
 * such as an unknown language. Elanor's `CodeHighlighter` is one.
 */
export type Highlighter<Lines> = (code: string, language: string) => Promise<Lines | null>;

/** Colors code: `CodeBlock` takes one. Make it with `highlighterEngine`. */
export interface HighlighterEngine<Lines> {
  /** Colors finished code and keeps its lines. */
  readonly highlight: (code: string, language: string) => Promise<Lines | null>;
  /** Colors code still being written, without keeping its lines: the next line replaces them. */
  readonly draft: (code: string, language: string) => Promise<Lines | null>;
  /** The lines of finished code colored before, `null` if it couldn't be, `undefined` if not yet. */
  readonly peek: (code: string, language: string) => Lines | null | undefined;
}

// The language's length first, so that no language and code give the key of another pair.
const codeKey = (code: string, language: string) => `${language.length}:${language}${code}`;

/**
 * A highlighter engine that colors with `highlighter` and keeps the lines of finished code, so a
 * block colored before shows its colors at once, also on mount. Each engine keeps its own: make one
 * for each app, or each request on a server.
 */
export function highlighterEngine<Lines>(
  highlighter: Highlighter<Lines>,
  options?: EngineOptions,
): HighlighterEngine<Lines> {
  const colored = kept<Lines>(options);
  return {
    highlight: (code, language) =>
      colored.get(codeKey(code, language), () => highlighter(code, language)),
    draft: highlighter,
    peek: (code, language) => colored.peek(codeKey(code, language)),
  };
}
