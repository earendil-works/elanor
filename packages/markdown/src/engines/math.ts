import type {MathLayout} from '../core/nodes.ts';
import {loadedOnce} from './once.ts';
import type {TrustedTypesOptions, TrustedTypesPolicy} from './trusted-types.ts';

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
  /** Makes a formula's HTML insertable on a page with Trusted Types. */
  readonly trustedTypesPolicy?: TrustedTypesPolicy | undefined;
}

/**
 * A math engine that loads its renderer with `load` when a formula first needs one, such as by
 * importing KaTeX. It keeps the renderer, so later formulas draw at once, also on mount; a load
 * that failed is tried again by the next formula. It keeps no drawings: drawing again costs less
 * than keeping them.
 */
export function mathEngine(
  load: () => Promise<MathRenderer>,
  options?: TrustedTypesOptions,
): MathEngine {
  const renderer = loadedOnce(load);
  return {
    draw: async (tex, layout) => (await renderer.get())(tex, layout),
    peek: (tex, layout) => renderer.now()?.(tex, layout),
    trustedTypesPolicy: options?.trustedTypesPolicy,
  };
}
