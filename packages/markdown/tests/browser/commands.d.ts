// The commands vitest.config.ts gives the browser tests.
declare module 'vitest/browser' {
  interface BrowserCommands {
    /** Holds the page's requests to addresses matching `pattern`: they never answer. */
    readonly holdRequests: (pattern: string) => Promise<void>;
  }
}

export {};
