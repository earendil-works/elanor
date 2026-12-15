# `@earendil-works/elanor-markdown`

Markdown for Elanor: text an agent or a person writes, shown with Elanor's components while it streams in and once it's complete. It reads CommonMark with GitHub's tables, task lists, strikethrough and autolinks, plus formulas and Mermaid diagrams. By default, raw HTML shows as text and only web and mail addresses become links, so the text may come from anyone. Pass `allowedTags={githubTags}` to draw the HTML tags of GitHub's allowlist, such as `<details>`, `<picture>` and tables: as Elanor's components and React elements, the way a browser lays them out.

The package is in development and not published yet.

**[Read the guide, with live examples →](https://elanor.earendil.com/components/markdown/)**

## Set up

Install it with marked, which reads the Markdown: your app keeps the one copy, from 18.3 on in marked 18.

```sh
pnpm add @earendil-works/elanor-markdown marked
```

Import the styles once, after Elanor's, and render the text with `Markdown`:

```tsx
import '@earendil-works/elanor-react/elanor.min.css';
import '@earendil-works/elanor-markdown/markdown.css';

import {Markdown} from '@earendil-works/elanor-markdown/react';

<Markdown text={answer.text} writing={answer.streaming} breaks />;
```

To color code and draw formulas and diagrams, make the engines once and give them to every text with `MarkdownEnginesProvider`. Install the libraries yourself: Markdown depends on none.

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

- `./core` parses Markdown into Elanor's node tree, without React or the DOM.
- `./react` renders the nodes with Elanor's components. Its styles are in `./markdown.css`.
- `./engines` makes the engines that color code and draw formulas and diagrams, such as with KaTeX or Pele.

## Development

```sh
pnpm --filter @earendil-works/elanor-markdown check
pnpm --filter @earendil-works/elanor-markdown test
```

`check` runs oxlint, stylelint and the type checks, `test` the tests, as in the other packages: CI runs each once. The tests in `tests/browser` run in Chromium, with Playwright, and the SVG check's in WebKit too. Install them once with `pnpm --filter @earendil-works/elanor-markdown exec playwright install chromium-headless-shell webkit`. `build` builds core and engines with `tsc`, and the react subpath and its styles with Rollup.
