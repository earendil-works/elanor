import {defineConfig} from 'vitest/config';

export default defineConfig({
  // Elanor's components from their source, as the docs read them in development.
  resolve: {conditions: ['source']},
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
