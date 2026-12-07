// Markup an engine drew, as the page takes it: through one guard, which is a policy of Markdown's
// own, `elanor-markdown`, on a page with Trusted Types, so that the page's CSP can require it for
// every insertion. The guard checks a drawing as `Diagram` does, and fails one that could run or
// load something. A formula is the math renderer's: KaTeX's adapter draws with no trusted command,
// and a renderer of your own answers for its markup.
import {svgRisk} from './svg-check.ts';

/** The name of the policy formulas and diagrams insert their markup with. */
export const trustedTypesPolicy = 'elanor-markdown';

/** What an engine drew: a drawing's SVG, or a formula's HTML. */
type Drawn = 'drawing' | 'formula';

/** The guard: `markup` as it may go into the page, or a `TypeError` for a drawing it can't take. */
function guarded(markup: string, drawn: Drawn): string {
  const risk = drawn === 'drawing' ? svgRisk(markup) : null;
  if (risk !== null) throw new TypeError(`Elanor Markdown won't insert a drawing with ${risk}.`);
  return markup;
}

/** The part of the Trusted Types API this file uses. */
interface TrustedTypePolicy {
  readonly createHTML: (markup: string, drawn: Drawn) => TrustedHTML;
}
interface TrustedTypePolicyFactory {
  readonly createPolicy: (
    name: string,
    rules: {readonly createHTML: (markup: string, drawn: Drawn) => string},
  ) => TrustedTypePolicy;
}

// The page's, in a browser that has Trusted Types; read only after `'trustedTypes' in globalThis`.
declare const trustedTypes: TrustedTypePolicyFactory;

// The page's policy, for the module's life: `undefined` until a page first draws something, `null`
// without Trusted Types or when the page refused it. A page makes a policy of one name once,
// unless its CSP allows duplicates, so one module has one, not each `Markdown`.
let policy: TrustedTypePolicy | null | undefined;

function htmlPolicy() {
  if (policy !== undefined) return policy;
  policy = null;
  if (!('trustedTypes' in globalThis)) return policy;
  try {
    policy = trustedTypes.createPolicy(trustedTypesPolicy, {createHTML: guarded});
  } catch (error) {
    // The CSP doesn't list the name, or lists it once and the module loaded again.
    reportError(
      new Error(
        `Elanor Markdown couldn't make its Trusted Types policy: list "${trustedTypesPolicy}" in the page's trusted-types directive, and in development, where a hot reload loads the module again, 'allow-duplicates'.`,
        {cause: error},
      ),
    );
  }
  return policy;
}

/** A drawing `checkedSvg` wrote, through the guard, as `dangerouslySetInnerHTML` takes it. */
export function trustedDrawing(svg: string): string | TrustedHTML {
  return htmlPolicy()?.createHTML(svg, 'drawing') ?? guarded(svg, 'drawing');
}

/** A formula's HTML, through the guard, as `dangerouslySetInnerHTML` takes it. */
export function trustedFormula(html: string): string | TrustedHTML {
  return htmlPolicy()?.createHTML(html, 'formula') ?? guarded(html, 'formula');
}
