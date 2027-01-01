import {playwright} from '@vitest/browser-playwright';
import {defineConfig} from 'vitest/config';
import type {BrowserCommand} from 'vitest/node';

// The context reduces motion; tests of motion turn it off for themselves.
const emulateReducedMotion: BrowserCommand<[reducedMotion: 'reduce' | 'no-preference']> = async (
  {page},
  reducedMotion,
) => {
  await page.emulateMedia({reducedMotion});
};

// A real browser, not a DOM simulator: the components depend on layout, CSS and focus.
export default defineConfig({
  // Prebundled, so Vite doesn't find them mid-run and reload the page.
  optimizeDeps: {
    include: [
      '@base-ui/react/autocomplete',
      '@base-ui/react/button',
      '@base-ui/react/checkbox',
      '@base-ui/react/checkbox-group',
      '@base-ui/react/collapsible',
      '@base-ui/react/combobox',
      '@base-ui/react/dialog',
      '@base-ui/react/direction-provider',
      '@base-ui/react/drawer',
      '@base-ui/react/field',
      '@base-ui/react/input',
      '@base-ui/react/internals/field-register-control',
      '@base-ui/react/internals/field-root-context',
      '@base-ui/react/internals/form-context',
      '@base-ui/react/internals/labelable-provider',
      '@base-ui/react/internals/useValueChanged',
      '@base-ui/react/menu',
      '@base-ui/react/merge-props',
      '@base-ui/react/popover',
      '@base-ui/react/progress',
      '@base-ui/react/scroll-area',
      '@base-ui/react/select',
      '@base-ui/react/separator',
      '@base-ui/react/switch',
      '@base-ui/react/tabs',
      '@base-ui/react/tooltip',
      '@base-ui/react/use-render',
      'react-dom',
      'react-dom/client',
      'react-dom/server',
      'react/jsx-runtime',
    ],
  },
  test: {
    projects: [
      {
        // Code that needs no page, such as parsing.
        extends: true,
        test: {name: 'node', include: ['tests/node/**/*.test.ts']},
      },
      {
        extends: true,
        test: {
          name: 'chromium',
          include: ['tests/**/*.test.{ts,tsx}'],
          exclude: ['tests/node/**'],
          setupFiles: ['tests/setup.ts'],
          globalSetup: ['tests/other-origin.ts'],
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
            commands: {emulateReducedMotion},
          },
        },
      },
    ],
  },
});
