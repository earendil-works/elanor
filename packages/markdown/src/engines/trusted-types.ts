// Trusted Types are the app's: on a page that enforces them, an engine's `trustedTypesPolicy` makes
// the markup it drew insertable, such as a policy the app made with `trustedTypes.createPolicy`.
// Engines run without the DOM's types: a policy and a `TrustedHTML` as far as they use them.

/** A `TrustedHTML` value from your Trusted Types policy. */
export interface TrustedMarkup {
  readonly toString: () => string;
}

/**
 * Pass a policy from `trustedTypes.createPolicy` or supply `createHTML` yourself, for example on
 * the server. `Diagram` checks SVG before calling the policy. `Formula` trusts its renderer's HTML.
 */
export interface TrustedTypesPolicy {
  readonly createHTML: (html: string) => TrustedMarkup | string;
}

export interface TrustedTypesOptions {
  /** Makes what the engine drew insertable, on a page that enforces Trusted Types. */
  readonly trustedTypesPolicy?: TrustedTypesPolicy | undefined;
}
