# `@earendil-works/elanor-markdown`

Render a document or a streaming answer with Elanor's React components. `Markdown` supports CommonMark, GitHub tables, task lists, strikethrough, autolinks, formulas, and Mermaid diagrams.

By default, `Markdown` shows raw HTML as text except for a few formatting tags. Pass `allowedTags={githubTags}` to render tags such as `<details>`, `<picture>`, and `<table>` as React elements. Only web and mail addresses become links by default. For untrusted text, restrict image hosts with `urlTransform` or use `imageLinks` to avoid loading images.

[Read the Markdown guide](https://elanor.earendil.com/components/markdown.md) or [try the live examples](https://elanor.earendil.com/components/markdown/).

## Set up

In a project with React `^19.2.0` and `@earendil-works/elanor-react`, install the package and its parser, `marked`. Use `marked` version `^18.3.0`.

```sh
pnpm add @earendil-works/elanor-markdown marked@^18.3.0
```

Import the styles once, after Elanor's, and render the text with `Markdown`:

```tsx
import '@earendil-works/elanor-react/elanor.min.css';
import '@earendil-works/elanor-markdown/markdown.css';

import {Markdown} from '@earendil-works/elanor-markdown/react';

<Markdown text={answer.text} writing={answer.streaming} breaks />;
```

For syntax highlighting, formulas, or diagrams, install the libraries you need. The example uses `@earendil-works/elanor-code-themes`, `shiki`, `katex`, and `pele`. Load `katex/dist/katex.min.css` for formulas. Create each engine once and share it through `MarkdownEnginesProvider`:

```tsx
import {shikiHighlighter} from '@earendil-works/elanor-code-themes/shiki';
import {highlighterEngine, katexMath, peleDiagrams} from '@earendil-works/elanor-markdown/engines';
import {MarkdownEnginesProvider} from '@earendil-works/elanor-markdown/react';

const engines = {
  math: katexMath(() => import('katex').then((module) => module.default)),
  diagram: peleDiagrams(() => import('pele/lazy')),
  highlighter: highlighterEngine(shikiHighlighter(() => import('shiki/bundle/web'), ['ts'])),
};

<MarkdownEnginesProvider engines={engines}>
  <App />
</MarkdownEnginesProvider>;
```

## Subpaths

- Use `./react` to render Markdown with Elanor components. Import `./markdown.css` for their styles.
- Use `./core` to parse Markdown into a node tree without React or the DOM.
- Use `./engines` to connect a syntax highlighter, a formula renderer, or a diagram renderer.

## Development

```sh
pnpm --filter @earendil-works/elanor-markdown check
pnpm --filter @earendil-works/elanor-markdown test
```

`check` runs oxlint, stylelint, and the type checks. `test` runs the tests. CI runs both commands once. `build` uses `tsc` for `./core` and `./engines` and Rollup for `./react` and its styles.

Before the first test run, install Playwright's browsers with `pnpm --filter @earendil-works/elanor-markdown exec playwright install chromium-headless-shell webkit`. The tests in `tests/browser` run in Chromium. A subset, including the SVG checks, also runs in WebKit.
