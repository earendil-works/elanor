// Each `fixtures/<name>.md` parsed and written as HTML (`support/to-html.ts`) against
// `fixtures/<name>.html`, written by hand from the specs. A name ending in `.breaks` is parsed with
// `breaks`, one ending in `.github` with `githubTags`.
import {readdirSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

import {githubTags, parse} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

const directory = new URL('fixtures/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, directory), 'utf8');

const names = readdirSync(directory)
  .filter((file) => file.endsWith('.md'))
  .map((file) => file.slice(0, -'.md'.length));

test.each(names)('%s', (name) => {
  const nodes = parse(read(`${name}.md`), {
    breaks: name.endsWith('.breaks'),
    allowedTags: name.endsWith('.github') ? githubTags : undefined,
  });
  expect(toHtml(nodes)).toBe(read(`${name}.html`));
});
