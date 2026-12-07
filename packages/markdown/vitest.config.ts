import {defineConfig} from 'vitest/config';

export default defineConfig({
  // Elanor's components from their source, as the docs read them in development.
  resolve: {conditions: ['source']},
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/**/*.test.{ts,tsx}'],
          exclude: ['tests/timing/**'],
          sequence: {groupOrder: 0},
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
        },
      },
    ],
  },
});
