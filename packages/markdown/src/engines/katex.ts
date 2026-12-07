import {mathEngine, type MathEngine} from './math.ts';
import type {TrustedTypesOptions} from './trusted-types.ts';
import {warnIfUntested} from './untested.ts';

/** The KaTeX version `katexMath` is tested with; another warns in development. */
const testedKatex = '0.19';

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
   * Trusts no `\href`, `\url`, `\includegraphics` or `\html…`: a formula reaches nothing outside.
   * KaTeX asks it for each such command; a formula with one stays as its TeX.
   */
  readonly trust: () => false;
  /** TeX that LaTeX would warn about draws without warnings in the console. */
  readonly strict: 'ignore';
  readonly maxSize: number;
  readonly maxExpand: number;
}

/** What `katexMath` uses of KaTeX: its default export. Tested with KaTeX 0.19. */
export interface Katex {
  readonly version: string;
  readonly ParseError: abstract new (...args: never) => Error;
  readonly renderToString: (tex: string, options: KatexOptions) => string;
}

/**
 * A math engine drawing with KaTeX, which `load` loads when a formula first needs it, such as
 * `() => import('katex').then((module) => module.default)`. TeX that KaTeX can't parse stays as
 * written, as does a formula with a command that reaches outside it, such as `\href`; any other
 * error is reported. Load KaTeX's CSS on the page: `katex/dist/katex.min.css`.
 */
export function katexMath(load: () => Promise<Katex>, options?: TrustedTypesOptions): MathEngine {
  return mathEngine(async () => {
    const katex = await load();
    warnIfUntested('KaTeX', katex.version, testedKatex);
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
