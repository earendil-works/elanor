import type {MathLayout} from '../core/nodes.ts';
import {loadedOnce} from './once.ts';
import type {TrustedTypesOptions, TrustedTypesPolicy} from './trusted-types.ts';

/**
 * Return HTML synchronously or `null` to show the TeX. `Formula` trusts this HTML. Escape any TeX
 * you include and never emit code or resource loads.
 */
export type MathRenderer = (tex: string, layout: MathLayout) => string | null;

/** Formula renderer for `Formula`. Create one with `mathEngine`. */
export interface MathEngine {
  /** The formula's HTML, or `null` for TeX the renderer can't draw. Loads the renderer first. */
  readonly draw: (tex: string, layout: MathLayout) => Promise<string | null>;
  /** Returns HTML or `null` synchronously, or `undefined` until the renderer loads. */
  readonly peek: (tex: string, layout: MathLayout) => string | null | undefined;
  /** Makes a formula's HTML insertable on a page with Trusted Types. */
  readonly trustedTypesPolicy?: TrustedTypesPolicy | undefined;
}

/**
 * Loads the renderer on first use and retries failed loads on the next formula. Caches the
 * renderer, not its output, so later formulas render synchronously on mount.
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
