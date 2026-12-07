# `@earendil-works/elanor-code-themes`

Themes whose colors are Elanor's code syntax tokens: plain code in `semantic.color.text.code`, the eight syntax roles (comment, punctuation, keyword, function, variable, string, number, type) in its children, on `semantic.color.background.fill.secondary`. The colors are CSS variables, so one theme covers light and dark and every brand. Load a brand's token CSS from `@earendil-works/design-tokens` on the page.

Each highlighter has its own subpath. Neither highlighter is a dependency: install the one you use.

## Shiki

```ts
import elanorTheme from '@earendil-works/elanor-code-themes/shiki';
import {codeToHtml} from 'shiki';

const html = await codeToHtml(code, {lang: 'tsx', theme: elanorTheme});
```

`shikiHighlighter` makes a highlighter for Elanor's `useHighlightedCode` and Markdown's `highlighterEngine`. It loads a Shiki bundle when code first needs it, and each language when code in it first comes. Code in a language you don't list shows plain. It's tested with Shiki 4.

```ts
import {shikiHighlighter} from '@earendil-works/elanor-code-themes/shiki';

const highlighter = shikiHighlighter(() => import('shiki/bundle/web'), ['tsx', 'css', 'json']);
```

## Highlights

```ts
import elanorTheme from '@earendil-works/elanor-code-themes/highlights';
import {codeToHtml} from '@pierre/highlights';

const html = new TextDecoder().decode(codeToHtml(code, {lang: 'tsx', theme: elanorTheme}));
```

`highlightsHighlighter` makes a highlighter the same way, with Highlights. It's tested with Highlights 0.6.

```ts
import {highlightsHighlighter} from '@earendil-works/elanor-code-themes/highlights';

const highlighter = highlightsHighlighter(() => import('@pierre/highlights'), ['tsx', 'css']);
```

[Highlights](https://diffs.com/docs#highlights) takes only literal colors in a theme, so this theme is a CSS palette: the highlighter writes `var(--semantic-color-text-code-…)` itself.

The build checks the themes against Shiki's `ThemeRegistration` and Highlights' `Theme` types. Their type declarations and the highlighters' import neither package: the highlighters describe the part of each library they use. Neither library reports its version, so check yours against the tested one.
