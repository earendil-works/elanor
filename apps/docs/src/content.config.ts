import {glob} from 'astro/loaders';
import {z} from 'astro/zod';
import {defineCollection} from 'astro:content';

import {componentCategories} from './lib/component-categories.ts';

// Elanor's components, and Markdown from its own package. A page's ID is its file's name.
const components = defineCollection({
  loader: glob({
    pattern: ['react/src/*/*.mdx', 'markdown/docs/*.mdx'],
    base: '../../packages',
    generateId: ({entry}) =>
      entry
        .split('/')
        .at(-1)
        ?.replace(/\.mdx$/, '') ?? entry,
  }),
  schema: z.object({category: z.enum(componentCategories)}),
});

// Guides for the whole package, such as the application setup.
const guides = defineCollection({
  loader: glob({pattern: '*.mdx', base: '../../packages/react/docs'}),
});

export const collections = {components, guides};
