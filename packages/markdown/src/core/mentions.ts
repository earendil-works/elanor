// Mentions (`@ann`) and file references (`@devbox:scripts/build.mjs`), in the text forms Elanor's
// chips and mentions have: a name, or a place, a colon and a path, as scp writes them. Syntax only:
// the app knows who and what they stand for.
//
// One starts only at a word's start: not after a letter, a digit or a character of an email address
// (`name@example.com` is an address), except after CJK letters, which don't put spaces between
// words. A name ends where its letters end; a path at a space or CJK punctuation, without the
// sentence's punctuation after it, as a web address in text. `@pi:` before a space or the text's end
// is a mention and a colon; `@devbox:,` is text. Code, links and web addresses have none: marked
// reads them before the text around them.
import type {TokenizerExtension} from 'marked';

import {cjk, cjkPunctuation} from './cjk.ts';
import {maxReferenceLength} from './limits.ts';

export type MentionToken = {type: 'mention'; raw: string; name: string};

export type FileReferenceToken = {type: 'fileReference'; raw: string; place: string; path: string};

/** Letters, digits and `_`, with `.` and `-` inside: a name or a place. */
const nameCharacters = /^[\p{L}\p{N}_.-]+/u;
const cjkName = new RegExp(`^${cjk.source}+`, 'u');

/** Characters before an `@` that make it part of a word or an email address. */
const inWord = /[\p{L}\p{N}_@.+%-]/u;

const pathCharacters = /^[^\s<>`]+/;
// A sentence's punctuation after a path, as after a web address in text.
const trailingPunctuation = /[.,:;!?'"*_~]/;

/** The name `source` starts with: CJK letters, or other letters stopping at CJK ones. */
function nameAt(source: string): string {
  const cjkLetters = cjkName.exec(source)?.[0];
  if (cjkLetters !== undefined) return cjkLetters;
  let name = nameCharacters.exec(source)?.[0] ?? '';
  const cjkStart = name.search(cjk);
  if (cjkStart >= 0) name = name.slice(0, cjkStart);
  // `.` and `-` only inside a name: one after it is the sentence's.
  return /^[.-]/.test(name) ? '' : name.replace(/[.-]+$/, '');
}

const count = (text: string, character: string) => text.split(character).length - 1;

/** The path `source` starts with, without the punctuation of the sentence after it. */
function pathAt(source: string): string {
  let path = pathCharacters.exec(source)?.[0] ?? '';
  const punctuation = path.search(cjkPunctuation);
  if (punctuation >= 0) path = path.slice(0, punctuation);
  // A closing bracket without its opening one is the sentence's: `(see @devbox:a.md)`.
  let parentheses = count(path, '(') - count(path, ')');
  let brackets = count(path, '[') - count(path, ']');
  for (let last = path.at(-1); last !== undefined; last = path.at(-1)) {
    if (last === ')' && parentheses < 0) parentheses++;
    else if (last === ']' && brackets < 0) brackets++;
    else if (!trailingPunctuation.test(last)) break;
    path = path.slice(0, -1);
  }
  return path;
}

/** The mention or file reference `source` starts with, if it's one within `maxReferenceLength`. */
function reference(source: string): MentionToken | FileReferenceToken | undefined {
  const window = source.slice(1, maxReferenceLength);
  const name = nameAt(window);
  if (name === '') return undefined;
  const after = window.slice(name.length);
  const afterColon = source.charAt(name.length + 2);
  if (after.startsWith(':') && afterColon !== '' && !/\s/.test(afterColon)) {
    const path = pathAt(after.slice(1));
    const raw = `@${name}:${path}`;
    if (path === '' || raw.length >= maxReferenceLength) return undefined;
    return {type: 'fileReference', raw, place: name, path};
  }
  // A colon with nothing after it, as in `@pi: can you…`, is the sentence's.
  const raw = `@${name}`;
  if (after.startsWith('@') || raw.length >= maxReferenceLength) return undefined;
  return {type: 'mention', raw, name};
}

export const referenceRules: TokenizerExtension = {
  name: 'reference',
  level: 'inline',
  // No `start`: the lexer's text rule stops before an `@` (text-rule.ts).
  tokenizer(source, tokens) {
    if (!source.startsWith('@') || this.lexer.state.inLink) return undefined;
    const previous = tokens.at(-1)?.raw.at(-1);
    if (previous !== undefined && inWord.test(previous) && !cjk.test(previous)) return undefined;
    return reference(source);
  },
};
