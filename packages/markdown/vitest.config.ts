import {playwright} from '@vitest/browser-playwright';
import {defineConfig} from 'vitest/config';

/**
 * How the browser tests resolve packages: as a bundler for browsers does, each package's
 * `browser` build, and Elanor's components from their source.
 */
const browserConditions = ['source', 'module', 'browser', 'development|production'];

/**
 * How long a browser test may take: Pele's first drawing loads its chunks, so on a loaded machine
 * a test took past the 15 s default.
 */
const browserTestTimeout = 30_000;

/**
 * A browser for the browser tests: headless. Headless Chromium hides scrollbars by default
 * (`--hide-scrollbars`); without that, a test can give them room, as a Mac set to always show them
 * draws them (classic-scrollbars.ts).
 */
const inBrowser = (browser: 'chromium' | 'webkit') => ({
  enabled: true,
  provider: playwright(
    browser === 'chromium' ? {launchOptions: {ignoreDefaultArgs: ['--hide-scrollbars']}} : {},
  ),
  headless: true,
  screenshotFailures: false,
  instances: [{browser}],
});

/**
 * Bundled before the tests run, so a cold cache doesn't make Vite reload a page mid-run: Pele and
 * what it loads for each kind of diagram, KaTeX, React's renderers, and what Elanor's components
 * load. Elanor's icons are a linked workspace package, which Vite doesn't bundle unless asked: its
 * entry re-exports thousands of icon modules, which a test page would otherwise load one by one.
 */
const bundledFirst = {
  include: [
    'pele/lazy',
    'katex',
    'react-dom/client',
    'react-dom/server',
    ...[
      '@base-ui/react/button',
      '@base-ui/react/checkbox',
      '@base-ui/react/checkbox-group',
      '@base-ui/react/dialog',
      '@base-ui/react/merge-props',
      '@base-ui/react/scroll-area',
      '@base-ui/react/use-render',
      '@earendil-works/elanor-icons-react',
    ].map((module) => `@earendil-works/elanor-react > ${module}`),
  ],
};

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
        // What needs a browser's parser, layout or CSS.
        extends: true,
        optimizeDeps: bundledFirst,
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
        // Where WebKit's HTML parser reads a drawing's markup as the SVG check does, or not, where a
        // page's CSP drops styles in markup, how a formula on its own is spaced, and where a list's
        // markers are.
        extends: true,
        optimizeDeps: bundledFirst,
        resolve: {conditions: browserConditions},
        test: {
          name: 'webkit',
          include: [
            'tests/browser/svg-check.test.ts',
            'tests/browser/style-csp.test.ts',
            'tests/browser/formula-spacing.test.ts',
            'tests/browser/formula-scroll.test.ts',
            'tests/browser/diagram-scroll.test.ts',
            'tests/browser/diagram-width.test.ts',
            'tests/browser/styles-aside.test.ts',
            'tests/browser/list-markers.test.ts',
          ],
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
          // To measure the heap a text keeps.
          execArgv: ['--expose-gc'],
        },
      },
    ],
  },
});
