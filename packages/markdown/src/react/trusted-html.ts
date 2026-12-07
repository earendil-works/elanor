// Markup an engine drew, as a page that enforces Trusted Types takes it: through a policy of
// Markdown's own, `elanor-markdown`, which the page's CSP lists in `trusted-types`. The engines
// check what they draw (KaTeX's trust setting, `checkedSvg`); the policy passes it on as it is.

/** The name of the policy formulas and diagrams insert their markup with. */
export const trustedTypesPolicy = 'elanor-markdown';

/** The part of the Trusted Types API this file uses. */
interface TrustedTypePolicyFactory {
  createPolicy(
    name: string,
    rules: {readonly createHTML: (markup: string) => string},
  ): {readonly createHTML: (markup: string) => TrustedHTML};
}

// The page's, in a browser that has Trusted Types; read only after `'trustedTypes' in globalThis`.
declare const trustedTypes: TrustedTypePolicyFactory;

// Made when a page first draws something: `null` without Trusted Types, or when the page refused it.
let policy: ReturnType<TrustedTypePolicyFactory['createPolicy']> | null | undefined;

function htmlPolicy() {
  if (policy !== undefined) return policy;
  policy = null;
  if (!('trustedTypes' in globalThis)) return policy;
  try {
    policy = trustedTypes.createPolicy(trustedTypesPolicy, {createHTML: (markup) => markup});
  } catch (error) {
    // The CSP doesn't list the name, or lists it once and another copy of Markdown made it.
    reportError(
      new Error(
        `Elanor Markdown couldn't make its Trusted Types policy: list "${trustedTypesPolicy}" in the page's trusted-types directive, with 'allow-duplicates' if more than one copy of the package loads.`,
        {cause: error},
      ),
    );
  }
  return policy;
}

/** `markup` an engine drew, as `dangerouslySetInnerHTML` takes it on this page. */
export function trustedHtml(markup: string): string | TrustedHTML {
  return htmlPolicy()?.createHTML(markup) ?? markup;
}
