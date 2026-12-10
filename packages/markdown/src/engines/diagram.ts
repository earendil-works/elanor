import {kept, type EngineOptions} from './kept.ts';
import type {TrustedTypesOptions, TrustedTypesPolicy} from './trusted-types.ts';

/**
 * Where a diagram goes: `maxWidth`, the width of its column in CSS pixels, which the drawing should
 * fit, such as by laying it out another way; none where it isn't known, as on a server.
 */
export interface DiagramFit {
  readonly maxWidth?: number | undefined;
}

/**
 * Draws a Mermaid diagram's source as SVG markup to fit `fit`, or resolves to `null` when it
 * can't. The engine gives it the width in steps of `diagramWidthStep`.
 */
export type DiagramDrawer = (source: string, fit: DiagramFit) => Promise<string | null>;

/** Draws diagrams: `Diagram` takes one. Make it with `diagramEngine`. */
export interface DiagramEngine {
  /**
   * The diagram's SVG to fit `fit`, or `null` for a source it can't draw: the one kept, or a new
   * drawing.
   */
  readonly draw: (source: string, fit?: DiagramFit) => Promise<string | null>;
  /** The diagram's SVG drawn before, `null` for a source it couldn't draw, `undefined` if not yet. */
  readonly peek: (source: string, fit?: DiagramFit) => string | null | undefined;
  /** Makes a drawing, once `Diagram` has checked it, insertable on a page with Trusted Types. */
  readonly trustedTypesPolicy?: TrustedTypesPolicy | undefined;
}

/** How many drawings a diagram engine keeps, and its Trusted Types policy. */
export interface DiagramEngineOptions extends EngineOptions, TrustedTypesOptions {}

/** How many drawings a diagram engine keeps by default: a drawing weighs about 4 KB, 256 about 1 MB. */
const keptDrawings = 256;

/**
 * The steps of a column's width a diagram is drawn to, in CSS pixels: a column narrower than the
 * next step gets the drawing of this one, which fits it. A diagram whose drawing fills the width
 * it's given, such as a sequence diagram, is drawn again only as the column passes a step, and
 * Pele's breakpoint, 640 pixels, where it turns a diagram that runs left to right, is one.
 */
export const diagramWidthStep = 80;

/** `fit` in steps: its width down to the step it reaches, the first at the least. */
export function steppedFit(fit: DiagramFit | undefined): DiagramFit {
  const width = fit?.maxWidth;
  if (width === undefined || !(width > 0)) return {};
  return {
    maxWidth: Math.max(diagramWidthStep, Math.floor(width / diagramWidthStep) * diagramWidthStep),
  };
}

/**
 * A diagram engine that draws with `draw` and keeps its drawings, so a diagram drawn before shows
 * at once, also on mount. Each engine keeps its own: make one for each app, or each request on a
 * server.
 */
export function diagramEngine(draw: DiagramDrawer, options?: DiagramEngineOptions): DiagramEngine {
  const drawings = kept<string>(options, keptDrawings);
  // The width, then a line break, which no width has: no width and source give another pair's key.
  return {
    draw: (source, fit) => {
      const stepped = steppedFit(fit);
      return drawings.get(`${stepped.maxWidth ?? ''}\n${source}`, () => draw(source, stepped));
    },
    peek: (source, fit) => drawings.peek(`${steppedFit(fit).maxWidth ?? ''}\n${source}`),
    trustedTypesPolicy: options?.trustedTypesPolicy,
  };
}
