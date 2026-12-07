# `@earendil-works/elanor-markdown`

Markdown for Elanor: text an agent or a person writes, shown with Elanor's components. It reads CommonMark with GitHub's tables, task lists, strikethrough and autolinks, plus formulas and Mermaid diagrams. Raw HTML shows as text and only web and mail addresses become links, so the text may come from anyone.

The package is in development and not published yet.

## Subpaths

- `./core` parses Markdown into Elanor's node tree. It splits a text that streams in into settled blocks and an open rest, and repairs the open rest so its markers never show. It imports neither React nor the DOM. It parses each block alone, so a reference link whose definition is in another block stays text.
- `./react` renders the nodes with Elanor's components. Each construct takes a component of your own in place of the default.
- `./engines` holds the interfaces for drawing formulas and diagrams. Pass your own loader, such as one for KaTeX or Pele, so the package bundles neither.

## Limits

Someone may write text to make a parser slow or crash. `./core` reads it within limits, far beyond what an answer or a document has, so parsing takes time in proportion to the text's length and never overflows the stack. Past a limit, the text shows as written:

| Past                                                                               | What shows                                          |
| ---------------------------------------------------------------------------------- | --------------------------------------------------- |
| Quotes and lists nested 32 deep                                                    | The deeper ones as text, markers included           |
| Emphasis and links nested 32 deep                                                  | The deeper ones as text                             |
| A paragraph, heading or table cell of 100,000 characters                           | It as text, without formatting                      |
| Allowed HTML tags nested 8 deep                                                    | The deeper tags as text                             |
| A formula in a line of 2,000 characters, or on lines of its own of 4,000           | The formula as text                                 |
| 4,000 characters into a paragraph                                                  | A `$$` or `\[` line there doesn't end the paragraph |
| A block quote of 10,000 characters                                                 | The rest as another quote                           |
| A web address in text of 2,048 characters                                          | The address as text                                 |
| A mention or file reference of 1,024 characters                                    | It as text                                          |
| Struck or emphasized text of 2,000 characters                                      | Its `~~`, `*` or `_` as text                        |
| A paragraph's search budget, 10 characters for each of its characters plus 100,000 | Its remaining `~~`, `*` and `_` as text             |
| 64 characters before an email address's `@`                                        | The address as text                                 |

`src/core/limits.ts` gives the reason for each.

## Development

```sh
pnpm --filter @earendil-works/elanor-markdown check
```

`check` runs the lint, the type checks and the tests.
