// Raw HTML with `githubTags` lays out as a browser's HTML parser lays it out (support/structure.ts).
import {expect, test} from 'vitest';

import {githubTags, parse} from '../src/core/index.ts';
import {structure} from './support/structure.ts';
import {toHtml} from './support/to-html.ts';

test.each(structure)('%s: %j', (_, text, html) => {
  expect(toHtml(parse(text, {allowedTags: githubTags}))).toBe(html);
});
