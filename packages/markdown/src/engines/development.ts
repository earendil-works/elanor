// Engines run without Node's types. A bundler replaces `process.env.NODE_ENV`; without one,
// `process` may not exist.
declare const process: {readonly env: {readonly NODE_ENV?: string | undefined}};

/** Whether the app runs in development, as its bundler or Node says. */
export function inDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    // No bundler and no Node: a page loading the build as it is.
    return false;
  }
}
