// Checks the wording of JSDoc and example comments in `packages/react/src` (see
// `src/lib/docs-wording.ts`). Vale lints the prose files; it can't tell JSDoc from other code
// without tree-sitter grammars, which only `vale sync` installs.
import {readdirSync, readFileSync} from 'node:fs';
import {join, relative} from 'node:path';

import {wordingProblems} from '../src/lib/docs-wording.ts';

const root = join(import.meta.dirname, '../../..');
const source = join(root, 'packages/react/src');

// Blanks all but the matching comments, keeping offsets so reported lines stay right.
const keep = (code: string, comment: RegExp) =>
  code.replace(new RegExp(`${comment.source}|[^\\n]`, 'g'), (match) =>
    match.length > 1 ? match : ' ',
  );
const jsdoc = /\/\*\*[\s\S]*?\*\//;
// In examples, only comments count: demo data may say anything.
const comments = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/;

const problems: string[] = [];
const paths = readdirSync(source, {recursive: true, encoding: 'utf8'})
  .map((path) => join(source, path))
  .filter((path) => /\.(?:tsx?|css)$/.test(path) && !/\.test\./.test(path));
for (const path of paths) {
  const text = readFileSync(path, 'utf8');
  const file = relative(root, path);
  if (/[\\/]examples[\\/]/.test(path))
    problems.push(...wordingProblems(file, text, keep(text, comments)));
  else if (/\.tsx?$/.test(path)) problems.push(...wordingProblems(file, keep(text, jsdoc)));
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
