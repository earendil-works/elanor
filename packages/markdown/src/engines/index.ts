import type {MathLayout} from '../core/nodes.ts';

/**
 * Loads a TeX renderer once and resolves to it. The renderer returns a formula's HTML, or `null` for
 * TeX it can't draw, which then shows as written.
 */
export type MathEngine = () => Promise<(tex: string, layout: MathLayout) => string | null>;

/** Draws a Mermaid diagram's source as SVG markup, or resolves to `null` when it can't. */
export type DiagramEngine = (source: string) => Promise<string | null>;
