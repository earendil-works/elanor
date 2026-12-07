import {kept, type EngineOptions} from './kept.ts';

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
