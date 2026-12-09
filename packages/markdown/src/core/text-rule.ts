// marked's rule for text, changed in two ways:
// - It stops before a run of `$`, where a formula may start, and before a run of `@`, where a mention
//   or a file reference may, as it stops before `*` or `[`. An extension's `start` would do that,
//   but marked calls it with the rest of the paragraph at every text token.
// - It looks only `maxEmailLocalLength` characters ahead for an email address's `@`. marked looks
//   to the end of a run of characters an address may have, at every stop in the run, which takes
//   time in the square of the run's length (`._a._a…`).
import {Lexer} from 'marked';

import {maxEmailLocalLength} from './limits.ts';

const patches = [
  // Not before every `$` or `@` of a run: the rule looks for an email address at each stop.
  {find: '(?=[\\\\<!\\[`*~_]', replace: '(?=[\\\\<!\\[`*~_]|(?<!\\$)\\$|(?<!@)@'},
  {find: '~-]+@)', replace: `~-]{1,${maxEmailLocalLength}}@)`},
  {find: '[A-Za-z0-9.+-]+(?=@)', replace: `[A-Za-z0-9.+-]{1,${maxEmailLocalLength}}(?=@)`},
];

/** marked's text rule `rule`, changed. */
function changed(rule: RegExp): RegExp {
  let source = rule.source;
  for (const {find, replace} of patches) {
    if (!source.includes(find)) throw new Error(`marked's text rule changed: ${rule.source}`);
    source = source.replaceAll(find, replace);
  }
  return new RegExp(source, rule.flags);
}

// Constants derived from marked's rules, like marked's `inline.gfm` and `inline.breaks`.
export const textRules = {
  gfm: changed(Lexer.rules.inline.gfm.text),
  breaks: changed(Lexer.rules.inline.breaks.text),
} as const;
