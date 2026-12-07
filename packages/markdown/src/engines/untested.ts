// Engines run without Node's or the DOM's types: the two globals this file uses, as far as it uses
// them. A bundler replaces `process.env.NODE_ENV`; without one, `process` may not exist.
declare const process: {readonly env: {readonly NODE_ENV?: string | undefined}};
declare const console: {readonly warn: (message: string) => void};

/** Whether the app runs in development, as its bundler or Node says. */
export function inDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    // No bundler and no Node: a page loading the build as it is.
    return false;
  }
}

/**
 * In development, warns when the loaded `library` isn't the version its adapter was tested with:
 * a `version` starting with `tested` and a dot. Runs once for each engine, when it loads.
 */
export function warnIfUntested(library: string, version: string | undefined, tested: string): void {
  if (!inDevelopment() || version?.startsWith(`${tested}.`) === true) return;
  console.warn(
    `Elanor's ${library} adapter was tested with ${library} ${tested}, not ${version ?? 'this version'}: check how it draws.`,
  );
}
