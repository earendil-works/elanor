import {playwright} from '@vitest/browser-playwright';
import {defineConfig} from 'vitest/config';
import type {BrowserCommand} from 'vitest/node';

/** Holds the page's requests to addresses matching `pattern`: they never answer. */
const holdRequests: BrowserCommand<[pattern: string]> = async ({page}, pattern) => {
  await page.route(pattern, () => {});
};

/**
 * How the browser tests resolve packages: as a bundler for browsers does, each package's
 * `browser` build, and Elanor's components from their source.
 */
const browserConditions = ['source', 'module', 'browser', 'development|production'];

/**
 * How long a browser test may take: Mermaid's first drawing loads its chunks, and a held sheet
 * waits a second for each diagram, so on a loaded machine a test took past the 15 s default.
 */
const browserTestTimeout = 30_000;

/** A browser for the browser tests: headless, with the commands above. */
const inBrowser = (browser: 'chromium' | 'firefox' | 'webkit') => ({
  enabled: true,
  provider: playwright(),
  headless: true,
  screenshotFailures: false,
  instances: [{browser}],
  commands: {holdRequests},
});

export default defineConfig({
  // Elanor's components from their source, as the docs read them in development: no build first.
  // Tests in Node resolve through the SSR environment, which takes its own conditions.
  resolve: {conditions: ['source']},
  environments: {
    ssr: {resolve: {conditions: ['source', 'node', 'import', 'module', 'development|production']}},
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/**/*.test.{ts,tsx}'],
          // Component tests run in jsdom, by their `@vitest-environment` comment.
          setupFiles: ['tests/setup/jsdom.ts'],
          exclude: ['tests/timing/**', 'tests/browser/**'],
          sequence: {groupOrder: 0},
        },
      },
      {
        // What needs a browser's layout, such as Mermaid measuring its text.
        extends: true,
        // Mermaid, Pele and what they load for each kind of diagram, bundled before the tests run.
        optimizeDeps: {include: ['mermaid', 'pele/lazy']},
        resolve: {conditions: browserConditions},
        test: {
          name: 'browser',
          include: ['tests/browser/**/*.test.ts'],
          sequence: {groupOrder: 0},
          testTimeout: browserTestTimeout,
          browser: inBrowser('chromium'),
        },
      },
      {
        // Where Firefox loads, or fails, a style sheet otherwise than Chromium: Mermaid's theme.
        extends: true,
        optimizeDeps: {include: ['mermaid']},
        resolve: {conditions: browserConditions},
        test: {
          name: 'firefox',
          include: ['tests/browser/mermaid-theme.test.ts'],
          sequence: {groupOrder: 0},
          testTimeout: browserTestTimeout,
          browser: inBrowser('firefox'),
        },
      },
      {
        // Where WebKit's HTML parser reads a drawing's markup as the SVG check does, or not.
        extends: true,
        optimizeDeps: {include: ['mermaid']},
        resolve: {conditions: browserConditions},
        test: {
          name: 'webkit',
          include: ['tests/browser/svg-check.test.ts'],
          sequence: {groupOrder: 0},
          testTimeout: browserTestTimeout,
          browser: inBrowser('webkit'),
        },
      },
      {
        // Tests that time the parser: after the others, one file at a time in one worker, so other
        // tests don't slow them down.
        extends: true,
        test: {
          name: 'timing',
          include: ['tests/timing/**/*.test.ts'],
          sequence: {groupOrder: 1},
          fileParallelism: false,
          maxWorkers: 1,
          // A growth past the limit is measured up to three times: on a machine under load, a test
          // may take several times as long as it does alone.
          testTimeout: 30_000,
        },
      },
    ],
  },
});
