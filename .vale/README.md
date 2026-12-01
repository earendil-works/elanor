# Vale

[Vale](https://vale.sh) lints the docs, READMEs and AGENTS.md from `pnpm check` (`.vale.ini`), and commit messages and pull request text (`commit.ini`). Every rule is an error or off: a warning doesn't stop an agent, so warnings pile up.

- `pnpm lint:vale` lints every tracked `.md` and `.mdx` file. `.vale.ini` decides which rules apply where.
- `pnpm lint:messages <file>` lints a message. The `commit-msg` hook in `.githooks` runs it on each commit. `pnpm install` turns the hook on.

## Styles

The styles are vendored. Don't run `vale sync` or set `Packages`: Vale would download them unpinned.

| Style      | Source                                                        | Pin                                                                                                                                                 | Rules                                                                                  |
| ---------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `Elanor`   | This repo                                                     |                                                                                                                                                     | Stand-ins for the developer, curly quotes, component pages' first paragraph, word list |
| `Google`   | [errata-ai/Google](https://github.com/errata-ai/Google)       | v0.7.2, `Google.zip` SHA-256 `c1f61ae1c4cee3f2c2ffb2912fbbdff48a02c0e47e114dfd6435b15438171d97`                                                     | The whole style, unchanged. Levels per rule below                                      |
| `Prompts`  | [jdkato/prompts](https://github.com/jdkato/prompts)           | v0.1.1, commit `279dbec85ee0d0ee635e9d63d8b562d161ad3181`, `Prompts.zip` SHA-256 `e06ee5b57e7f690f93c26a4cc1e644869b9aa078dd3700bd9c944f3545cdf4d7` | All but `Vague` and `SectionLength`, on AGENTS.md, CLAUDE.md and SKILL.md only         |
| `ai-tells` | [`tbhb/vale-ai-tells`](https://github.com/tbhb/vale-ai-tells) | Commit `51f646e366ba7c9dcb078ebeae345b7ff353eb3b`, per-file hashes in `styles/ai-tells/SOURCE.md`                                                   | 12 rules                                                                               |

## Google rules

The docs use each Google rule at the level below, set in `.vale.ini`. A rule is an error when its hits are few or it matches the "Writing docs" rules in `packages/react/AGENTS.md`, and off when it conflicts with the house style or is mostly noise. Hits are counts on that scope (component MDX, `packages/react/docs`, READMEs and AGENTS.md) before the rule was turned on. Commit messages use only `We`, `FirstPerson`, `GenderBias` and `Latin`.

| Rule                 | Hits | Level | Reason                                                                                                  |
| -------------------- | ---- | ----- | ------------------------------------------------------------------------------------------------------- |
| `Acronyms`           | 18   | off   | Flags acronyms developers know, such as CSS, SHA and DTCG.                                              |
| `AMPM`               | 0    | error |                                                                                                         |
| `Anthropomorphism`   | 2    | error | Fixed.                                                                                                  |
| `Colons`             | 13   | off   | The word after a colon is mostly a part, key or product name, such as `Root` or `Enter`.                |
| `Contractions`       | 35   | off   | About a third of the hits can't contract, such as `say what it is` and `how far it is`.                 |
| `DateFormat`         | 0    | error |                                                                                                         |
| `Ellipses`           | 0    | error |                                                                                                         |
| `EmDash`             | 0    | error |                                                                                                         |
| `ExcessiveClaims`    | 0    | error |                                                                                                         |
| `Exclamation`        | 0    | error |                                                                                                         |
| `FirstPerson`        | 0    | error |                                                                                                         |
| `Gender`             | 0    | error |                                                                                                         |
| `GenderBias`         | 0    | error |                                                                                                         |
| `HeadingPunctuation` | 0    | error |                                                                                                         |
| `Headings`           | 2    | error | Fixed.                                                                                                  |
| `Jargon`             | 0    | error |                                                                                                         |
| `Latin`              | 0    | error |                                                                                                         |
| `LyHyphens`          | 0    | error |                                                                                                         |
| `OptionalPlurals`    | 0    | error |                                                                                                         |
| `Ordinal`            | 0    | error |                                                                                                         |
| `OxfordComma`        | 21   | off   | The docs leave out the serial comma (`styles, fonts and tokens`).                                       |
| `Parens`             | 77   | off   | Flags every parenthesis, with nothing to fix.                                                           |
| `Passive`            | 95   | off   | Pending a decision.                                                                                     |
| `Periods`            | 0    | error |                                                                                                         |
| `Quotes`             | 32   | off   | Punctuation stays outside quotes, so a quoted value is exactly what to type.                            |
| `Ranges`             | 0    | error |                                                                                                         |
| `Semicolons`         | 197  | error | Fixed, mostly by splitting the sentence: `X doesn't do Y. Do Y with Z.`                                 |
| `Slang`              | 0    | error |                                                                                                         |
| `Spacing`            | 4    | off   | Reads part names in prose, such as Layout.Root, as missing spaces.                                      |
| `Spelling`           | 0    | error |                                                                                                         |
| `Timeless`           | 1    | error | Fixed.                                                                                                  |
| `Units`              | 3    | off   | Durations match their CSS and JS values (`200ms`), and a non-breaking space is invisible in the source. |
| `We`                 | 0    | error |                                                                                                         |
| `Will`               | 0    | error |                                                                                                         |
| `WordList`           | 0    | off   | Replaced by `Elanor.WordList`.                                                                          |
| `WordListCase`       | 80   | off   | Replaced by `Elanor.WordList`.                                                                          |

`Elanor.WordList` is Google's word list without `disabled`, `touch`, `tap & hold`, `long press`, `stylesheet` and `application`, which the API and docs use, and with `above` only where it points at other content. Its 80 hits were mostly those words. The 4 others are fixed.

The `Prompts` and `ai-tells` rules are errors too. They had no hits once the docs were fixed.

## Exceptions

Where rewording would read worse, turn a rule off around the passage, in MDX:

```mdx
{/* vale Elanor.WordList = NO */}
…
{/* vale Elanor.WordList = YES */}
```

and in Markdown with `<!-- vale Elanor.WordList = NO -->` and `<!-- vale Elanor.WordList = YES -->`.

To update a style, take a release or commit at least 7 days old, check its hash against the one you downloaded, copy the same files (all of Google, the listed rules of the others), and record the new pin in this table or in `SOURCE.md`.

## Vale

`scripts/vale.mjs` pins the Vale version and the SHA-256 of each release archive. It downloads Vale to `node_modules/.cache/vale/`, checks the archive's hash, and checks the binary's hash again on every run.

To bump Vale, run `node scripts/vale.mjs --update <version>`. It refuses releases younger than 7 days, downloads each platform's archive and rewrites the version and hashes in the script. Review that diff and the release notes before you commit.
