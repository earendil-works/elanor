import {mathEngine, type MathEngine} from './math.ts';
import type {TrustedTypesOptions} from './trusted-types.ts';

/**
 * The largest size, in ems, that a formula can ask for, such as with `\rule` or `\kern`; larger
 * sizes shrink to it. A formula sits in a line of text or a column.
 */
export const katexMaxSize = 20;

/**
 * The most macro expansions in one formula. A formula past it, such as a macro that doubles
 * itself, stays as its TeX. KaTeX's own default, set here so it holds.
 */
export const katexMaxExpand = 1000;

/** The options `katexMath` gives KaTeX. */
export interface KatexOptions {
  readonly displayMode: boolean;
  /** HTML to show and MathML for assistive technology. */
  readonly output: 'htmlAndMathml';
  readonly throwOnError: true;
  /**
   * Rejects commands such as `\href`, `\url`, `\includegraphics`, and `\html…`. The whole formula
   * then appears as TeX.
   */
  readonly trust: () => false;
  /** TeX that LaTeX would warn about draws without warnings in the console. */
  readonly strict: 'ignore';
  readonly maxSize: number;
  readonly maxExpand: number;
}

/** Subset of the KaTeX default export that `katexMath` needs. Tests use KaTeX 0.19. */
export interface Katex {
  readonly ParseError: abstract new (...args: never) => Error;
  readonly renderToString: (tex: string, options: KatexOptions) => string;
}

/**
 * Loads KaTeX on first use. Pass `() => import('katex').then((module) => module.default)` and load
 * `katex/dist/katex.min.css` on the page. Parse errors and untrusted commands such as `\href` leave
 * the TeX visible. Other errors propagate to `Formula`.
 */
export function katexMath(load: () => Promise<Katex>, options?: TrustedTypesOptions): MathEngine {
  return mathEngine(async () => {
    const katex = await load();
    return (tex, layout) => {
      // KaTeX draws an untrusted command's name in red; the formula stays as its TeX instead.
      let reachesOutside = false;
      const trust = () => {
        reachesOutside = true;
        return false as const;
      };
      try {
        const markup = katex.renderToString(tex, {
          displayMode: layout === 'display',
          output: 'htmlAndMathml',
          throwOnError: true,
          trust,
          strict: 'ignore',
          maxSize: katexMaxSize,
          maxExpand: katexMaxExpand,
        });
        return reachesOutside ? null : markup;
      } catch (error) {
        if (error instanceof katex.ParseError) return null;
        throw error;
      }
    };
  }, options);
}
