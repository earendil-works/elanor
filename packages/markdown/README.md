# `@earendil-works/elanor-markdown`

Markdown for Elanor: text an agent or a person writes, shown with Elanor's components. It reads CommonMark with GitHub's tables, task lists, strikethrough and autolinks, plus formulas and Mermaid diagrams. Raw HTML shows as text and only web and mail addresses become links, so the text may come from anyone.

The package is in development and not published yet.

## Subpaths

- `./core` parses Markdown into Elanor's node tree. It splits a text that streams in into settled blocks and an open rest, and repairs the open rest so its markers never show. It imports neither React nor the DOM.
- `./react` renders the nodes with Elanor's components. Each construct takes a component of your own in place of the default.
- `./engines` holds the interfaces for drawing formulas and diagrams. Pass your own loader, such as one for KaTeX or Pele, so the package bundles neither.

## Development

```sh
pnpm --filter @earendil-works/elanor-markdown check
```

`check` runs the lint, the type checks and the tests.
