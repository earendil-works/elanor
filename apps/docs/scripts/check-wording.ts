// Checks what Vale can't (see `src/lib/docs-wording.ts`): the wording of JSDoc and example comments,
// which Vale can't tell from other code without the grammars only `vale sync` installs, component
// pages' first paragraphs as `llms.txt` reads them, and Vale's own exception comments.
import {execFileSync} from 'node:child_process';
import {readdirSync, readFileSync} from 'node:fs';
import {join, relative} from 'node:path';

import {descriptionProblem, exceptionProblems, wordingProblems} from '../src/lib/docs-wording.ts';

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
  .filter((path) => /\.(?:mdx|tsx?|css)$/.test(path) && !/\.test\./.test(path));
for (const path of paths) {
  const text = readFileSync(path, 'utf8');
  const file = relative(root, path);
  if (path.endsWith('.mdx')) {
    const problem = descriptionProblem(file, text);
    if (problem) problems.push(problem);
  } else if (/[\\/]examples[\\/]/.test(path))
    problems.push(...wordingProblems(file, text, keep(text, comments)));
  else if (/\.tsx?$/.test(path)) problems.push(...wordingProblems(file, keep(text, jsdoc)));
}

const prose = execFileSync('git', ['ls-files', '*.md', '*.mdx'], {cwd: root, encoding: 'utf8'});
for (const file of prose.split('\n').filter(Boolean)) {
  problems.push(...exceptionProblems(file, readFileSync(join(root, file), 'utf8')));
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
