#!/usr/bin/env node
// Lints commit messages and pull request text with `.vale/commit.ini`, where every rule is an error.
//
//   node scripts/lint-messages.mjs [--git-comments] <file>...  message files; --git-comments drops
//                                                             the `#` lines git adds
//   node scripts/lint-messages.mjs --range <base>..<head>      each commit message in the range
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, join} from 'node:path';

const root = join(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'});

// Everything below git's scissors line is the diff of `git commit --verbose`.
const withoutGitComments = (text) =>
  text
    .split(/^# -+ >8 -+$/m)[0]
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .join('\n');

const messages = new Map();
let gitComments = false;
const args = process.argv.slice(2);
for (let index = 0; index < args.length; index++) {
  const arg = args[index];
  if (arg === '--git-comments') gitComments = true;
  else if (arg === '--range') {
    for (const sha of git('rev-list', '--no-merges', args[++index]).split('\n').filter(Boolean)) {
      messages.set(`${sha.slice(0, 12)}.md`, git('log', '-1', '--format=%B', sha));
    }
  } else {
    const text = readFileSync(arg, 'utf8');
    messages.set(`${basename(arg)}.md`, gitComments ? withoutGitComments(text) : text);
  }
}
if (!messages.size) process.exit(0);

const directory = mkdtempSync(join(tmpdir(), 'messages-'));
try {
  for (const [name, text] of messages) writeFileSync(join(directory, name), text);
  const {status} = spawnSync(
    process.execPath,
    [
      join(root, 'scripts/vale.mjs'),
      `--config=${join(root, '.vale/commit.ini')}`,
      ...messages.keys(),
    ],
    {cwd: directory, stdio: 'inherit'},
  );
  process.exitCode = status ?? 1;
} finally {
  rmSync(directory, {recursive: true, force: true});
}
