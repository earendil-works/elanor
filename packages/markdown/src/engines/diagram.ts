import {kept, type EngineOptions} from './kept.ts';
import type {TrustedTypesOptions, TrustedTypesPolicy} from './trusted-types.ts';

/** Draws a Mermaid diagram's source as SVG markup, or resolves to `null` when it can't. */
export type DiagramDrawer = (source: string) => Promise<string | null>;

/** Draws diagrams: `Diagram` takes one. Make it with `diagramEngine`. */
export interface DiagramEngine {
  /** The diagram's SVG, or `null` for a source it can't draw: the one kept, or a new drawing. */
  readonly draw: (source: string) => Promise<string | null>;
  /** The diagram's SVG drawn before, `null` for a source it couldn't draw, `undefined` if not yet. */
  readonly peek: (source: string) => string | null | undefined;
  /** Makes a drawing, once `Diagram` has checked it, insertable on a page with Trusted Types. */
  readonly trustedTypesPolicy?: TrustedTypesPolicy | undefined;
}

/** How many drawings a diagram engine keeps, and its Trusted Types policy. */
export interface DiagramEngineOptions extends EngineOptions, TrustedTypesOptions {}

/** How many drawings a diagram engine keeps by default: a drawing weighs about 4 KB, 256 about 1 MB. */
const keptDrawings = 256;

/**
 * A diagram engine that draws with `draw` and keeps its drawings, so a diagram drawn before shows
 * at once, also on mount. Each engine keeps its own: make one for each app, or each request on a
 * server.
 */
export function diagramEngine(draw: DiagramDrawer, options?: DiagramEngineOptions): DiagramEngine {
  const drawings = kept<string>(options, keptDrawings);
  return {
    draw: (source) => drawings.get(source, () => draw(source)),
    peek: (source) => drawings.peek(source),
    trustedTypesPolicy: options?.trustedTypesPolicy,
  };
}
