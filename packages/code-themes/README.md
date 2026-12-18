# `@earendil-works/elanor-code-themes`

Use Elanor's syntax colors with Shiki or Highlights. Install the library you use alongside `@earendil-works/elanor-code-themes`. Neither library ships with the package.

Load one brand stylesheet on the page, for example `@earendil-works/design-tokens/radius.css`. The themes use CSS variables, so the colors follow the brand and light or dark mode. Use `semantic.color.background.fill.secondary` behind the code. `semantic.color.text.code` sets the plain text color. Its children set the colors for comments, punctuation, keywords, functions, variables, strings, numbers, and types.

## Use a highlighter

Pass a highlighter to `useHighlightedCode(code, language, highlighter)` in React or `highlighterEngine(highlighter)` in Markdown. Choose one of these imports:

```ts
import {shikiHighlighter} from '@earendil-works/elanor-code-themes/shiki';

const highlighter = shikiHighlighter(() => import('shiki/bundle/web'), ['tsx', 'css', 'json']);
```

```ts
import {highlightsHighlighter} from '@earendil-works/elanor-code-themes/highlights';

const highlighter = highlightsHighlighter(() => import('@pierre/highlights'), ['tsx', 'css']);
```

List the exact language names your code blocks use. For example, include both `ts` and `typescript` if you accept both. For other names, the highlighter returns `null` without loading the library. Lines longer than 1,000 characters stay plain.

Reuse the highlighter across calls. Both adapters load the library on first use. Shiki also loads each language on demand. When you append whole lines to a recent block, Shiki can resume from its saved grammar state and tokenize only the new lines. Highlights processes the entire block each time.

## Generate HTML directly

Import the default theme for your library. The examples use Shiki 4 and Highlights 0.6, the versions this package tests. Neither library reports its version at runtime.

### Shiki

```ts
import elanorTheme from '@earendil-works/elanor-code-themes/shiki';
import {codeToHtml} from 'shiki';

const html = await codeToHtml(code, {lang: 'tsx', theme: elanorTheme});
```

### Highlights

```ts
import elanorTheme from '@earendil-works/elanor-code-themes/highlights';
import {codeToHtml} from '@pierre/highlights';

const html = new TextDecoder().decode(codeToHtml(code, {lang: 'tsx', theme: elanorTheme}));
```

[Highlights](https://diffs.com/docs#highlights) accepts only literal colors in theme styles. The theme uses a CSS palette so Highlights writes `var(--semantic-color-text-code-…)` for each syntax role.

## Type compatibility

The build checks the themes against Shiki's `ThemeRegistration` and Highlights' `Theme`. The published types describe only the methods the adapters call, so you don't need both libraries for type checking.
