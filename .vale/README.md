# Vale

[Vale](https://vale.sh) lints the docs, READMEs and AGENTS.md from `pnpm check` (`.vale.ini`), and commit messages and pull request text (`commit.ini`). Errors fail; warnings don't.

- `pnpm lint:vale` lints every tracked `.md` and `.mdx` file. `.vale.ini` decides which rules apply where.
- `pnpm lint:messages <file>` lints a message. The `commit-msg` hook in `.githooks` runs it on each commit; `pnpm install` turns the hook on.

## Styles

The styles are vendored. Don't run `vale sync` or set `Packages`: Vale would download them unpinned.

| Style      | Source                                                      | Pin                                                                                                                                                 | Rules                                                                          |
| ---------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `Elanor`   | This repo                                                   |                                                                                                                                                     | Stand-ins for the developer, curly quotes, component pages' first paragraph    |
| `Google`   | [errata-ai/Google](https://github.com/errata-ai/Google)     | v0.7.2, `Google.zip` SHA-256 `c1f61ae1c4cee3f2c2ffb2912fbbdff48a02c0e47e114dfd6435b15438171d97`                                                     | `We`, `FirstPerson`, `GenderBias`, `Latin`, unchanged                          |
| `Prompts`  | [jdkato/prompts](https://github.com/jdkato/prompts)         | v0.1.1, commit `279dbec85ee0d0ee635e9d63d8b562d161ad3181`, `Prompts.zip` SHA-256 `e06ee5b57e7f690f93c26a4cc1e644869b9aa078dd3700bd9c944f3545cdf4d7` | All but `Vague` and `SectionLength`, on AGENTS.md, CLAUDE.md and SKILL.md only |
| `ai-tells` | [tbhb/vale-ai-tells](https://github.com/tbhb/vale-ai-tells) | Commit `51f646e366ba7c9dcb078ebeae345b7ff353eb3b`, per-file hashes in `styles/ai-tells/SOURCE.md`                                                   | 12 rules, warnings in docs and errors in messages                              |

To update a style, take a release or commit at least 7 days old, check its hash against the one you downloaded, copy only the rules listed here, and record the new pin in this table or in `SOURCE.md`.

## Vale

`scripts/vale.mjs` pins the Vale version and the SHA-256 of each release archive. It downloads Vale to `node_modules/.cache/vale/`, checks the archive's hash, and checks the binary's hash again on every run.

To bump Vale, run `node scripts/vale.mjs --update <version>`. It refuses releases younger than 7 days, downloads each platform's archive and rewrites the version and hashes in the script. Review that diff and the release notes before you commit.
