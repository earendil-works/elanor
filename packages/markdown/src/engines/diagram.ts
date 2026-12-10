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
 * can't: at its own size without a width, as `Diagram` draws it first, and fitted to a width it
 * gives only when the column is narrower than that. The width comes in whole pixels.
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

/** `fit` as the engine keys and draws it: its width in whole pixels, none for a width of none. */
function wholeFit(fit: DiagramFit | undefined): DiagramFit {
  const width = fit?.maxWidth;
  return width === undefined || !(width >= 1) ? {} : {maxWidth: Math.floor(width)};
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
      const whole = wholeFit(fit);
      return drawings.get(`${whole.maxWidth ?? ''}\n${source}`, () => draw(source, whole));
    },
    peek: (source, fit) => drawings.peek(`${wholeFit(fit).maxWidth ?? ''}\n${source}`),
    trustedTypesPolicy: options?.trustedTypesPolicy,
  };
}
