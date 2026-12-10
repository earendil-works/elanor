import {playwright} from '@vitest/browser-playwright';
import {defineConfig} from 'vitest/config';

/**
 * Every test runs in Chromium: what Elanor's components do on their own depends on a page's layout,
 * CSS, focus or editing, which a DOM simulator doesn't have.
 */
export default defineConfig({
  // Bundled before the tests run, so a cold cache doesn't make Vite reload the page mid-run.
  optimizeDeps: {
    include: [
      '@base-ui/react/direction-provider',
      '@base-ui/react/merge-props',
      '@base-ui/react/scroll-area',
      'react-dom/client',
      'react-dom/server',
      // A linked workspace package, which Vite doesn't bundle unless asked: its entry re-exports
      // thousands of icon modules, which every test page would otherwise load one by one.
      '@earendil-works/elanor-icons-react',
    ],
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    // No component has a test yet; remove this with the first test file, so a missed one fails.
    passWithNoTests: true,
    // The test files share one browser, so under load a single check can take over a second.
    expect: {poll: {timeout: 10_000}},
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      // Movement transitions become instant, as the motion tokens make them for a person who asks,
      // and one device pixel per CSS pixel, also when someone runs the tests headed on a HiDPI screen.
      provider: playwright({contextOptions: {reducedMotion: 'reduce', deviceScaleFactor: 1}}),
      viewport: {width: 1024, height: 768},
      instances: [{browser: 'chromium'}],
    },
  },
});
