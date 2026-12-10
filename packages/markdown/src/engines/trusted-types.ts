// Trusted Types are the app's: on a page that enforces them, an engine's `trustedTypesPolicy` makes
// the markup it drew insertable, such as a policy the app made with `trustedTypes.createPolicy`.
// Engines run without the DOM's types: a policy and a `TrustedHTML` as far as they use them.

/** A Trusted Types `TrustedHTML`, as an app's policy makes it. */
export interface TrustedMarkup {
  readonly toString: () => string;
}

/**
 * A Trusted Types policy, as far as an engine uses one: a `TrustedTypePolicy` from
 * `trustedTypes.createPolicy` fits, and so does an object with a `createHTML` of the app's own,
 * such as on a server. A diagram's SVG reaches it checked, a formula's HTML as its renderer drew
 * it.
 */
export interface TrustedTypesPolicy {
  readonly createHTML: (html: string) => TrustedMarkup | string;
}

export interface TrustedTypesOptions {
  /** Makes what the engine drew insertable, on a page that enforces Trusted Types. */
  readonly trustedTypesPolicy?: TrustedTypesPolicy | undefined;
}
