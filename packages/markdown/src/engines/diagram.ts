import {kept, type EngineOptions} from './kept.ts';
import type {TrustedTypesOptions, TrustedTypesPolicy} from './trusted-types.ts';

/**
 * The available column width in CSS pixels. Omit `maxWidth` for the natural size, including when
 * the width is unknown on the server.
 */
export interface DiagramFit {
  readonly maxWidth?: number | undefined;
}

/**
 * Return Mermaid source as SVG or `null` if you can't render it. Draw at natural size first. If the
 * column is narrower, `Diagram` requests a new drawing with `maxWidth` in whole CSS pixels.
 */
export type DiagramDrawer = (source: string, fit: DiagramFit) => Promise<string | null>;

/** SVG renderer for `Diagram`. Create one with `diagramEngine`. */
export interface DiagramEngine {
  /** Returns cached or new SVG for the requested size, or `null` for unsupported source. */
  readonly draw: (source: string, fit?: DiagramFit) => Promise<string | null>;
  /** Returns cached SVG, `null` for unsupported source, or `undefined` before a result exists. */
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
 * Caches SVG by source and width so previous drawings appear immediately on mount. Create one
 * engine per app or per server request.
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
