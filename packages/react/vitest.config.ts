import {playwright} from '@vitest/browser-playwright';
import {defineConfig} from 'vitest/config';

// A real browser, not a DOM simulator: the components depend on layout, CSS and focus.
export default defineConfig({
  // Prebundled, so Vite doesn't find them mid-run and reload the page.
  optimizeDeps: {
    include: [
      '@base-ui/react/direction-provider',
      '@base-ui/react/merge-props',
      '@base-ui/react/scroll-area',
      'react-dom/client',
      'react-dom/server',
      // Vite skips linked workspace packages, and this entry re-exports thousands of modules.
      '@earendil-works/elanor-icons-react',
    ],
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    // Remove with the first test file, so a missing one fails.
    passWithNoTests: true,
    // The files share one browser; under load a check can exceed the 1 s default.
    expect: {poll: {timeout: 10_000}},
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      // Reduced motion makes the motion tokens' transitions instant. A scale factor of 1 keeps
      // headed runs on HiDPI screens at the same pixels.
      provider: playwright({contextOptions: {reducedMotion: 'reduce', deviceScaleFactor: 1}}),
      viewport: {width: 1024, height: 768},
      instances: [{browser: 'chromium'}],
    },
  },
});
