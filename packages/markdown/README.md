# `@earendil-works/elanor-markdown`

Markdown for Elanor: text an agent or a person writes, shown with Elanor's components. It reads CommonMark with GitHub's tables, task lists, strikethrough and autolinks, plus formulas and Mermaid diagrams. Raw HTML shows as text and only web and mail addresses become links, so the text may come from anyone.

The package is in development and not published yet.

## Subpaths

- `./core` parses Markdown into Elanor's node tree. It splits a text that streams in into its top-level blocks, settled or still open, and repairs the block that grows so its markers never show. It imports neither React nor the DOM. It parses each block alone, so a reference link whose definition is in another block stays text.
- `./react` renders the nodes with Elanor's components. Each construct takes a component of your own in place of the default. Its styles are in `./markdown.css`.
- `./engines` makes the engines that color code and draw formulas and diagrams: with KaTeX, Pele or Mermaid, or from a highlighter, a renderer or a drawer of your own. The package bundles none of them. It imports neither React nor the DOM.

## React

Import the styles once, after Elanor's, and render the text with `Markdown`. The package needs `markdown.css`: without it, the parts it styles, such as tables, formulas and diagrams, don't look or behave as described here.

```tsx
import '@earendil-works/elanor-react/elanor.min.css';
import '@earendil-works/elanor-markdown/markdown.css';

import {Markdown} from '@earendil-works/elanor-markdown/react';

<Markdown text={answer.text} writing={answer.streaming} breaks />;
```

- `writing`: more text is on its way. The last block then shows repaired, without Markdown's markers. Each block renders again only when it changes, and keeps its elements from open to settled. Text that goes on after `writing` turned off continues the blocks it ended with.
- `breaks`: a single line break in a paragraph breaks the line, as people expect in chat.
- `components`: components of yours in place of the defaults (`markdownComponents`), by node type. Define the object outside your component: a new one renders every block again, and the package warns about it in development.
- `tasks`: the ticks of the text's task items, if you keep them. Without it, the text keeps them while it shows.
- `viewer`: the `ImageViewer` handle a press on a picture opens. Pass one for a whole conversation. Without it, each text with pictures renders a viewer of its own.

A complete paragraph that ends in text keeps its last two words on one line, so its last word never stands alone. An element holds them together, not a no-break space, so a copy stays as written.

`Markdown` is `MarkdownRoot`, `useMarkdownBlocks` and a `MarkdownBlock` for each block. Use them yourself to render blocks in a list of your own, such as a virtualized one: render the settled and the open blocks in one list keyed by each block's `start`, and pass `open` to the last open block while more text arrives.

### Your components

Each entry of `MarkdownComponents` gets Elanor's props for its node, such as a heading's `depth` or a link's `target`, never the parser's tokens. Wrap a default to change it:

```tsx
import {markdownComponents, type MarkdownHeadingProps} from '@earendil-works/elanor-markdown/react';

const Heading = markdownComponents.heading;
// In a chat, `#` is below the conversation's title.
const chatDepth = {1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 6} as const;

function ChatHeading({depth, children}: MarkdownHeadingProps) {
  return <Heading depth={chatDepth[depth]}>{children}</Heading>;
}

const components = {heading: ChatHeading};
```

For a text whose pictures you don't load, spread `imageLinks` into your components, such as `{...imageLinks, heading: ChatHeading}`. Each picture becomes a link named by its description, in the line.

### Tables

`./core` measures each table column's widest text as it parses the table, in characters of a monospace font, a wide CJK character or an emoji as two: the table node's `columnWidths`. A `tableCell` component gets its column's as `columnWidth`, and its `column`. The default keeps a column on one line when its text has up to 24 characters, in the first column, or 16, in the others (`data-fit="line"`). A column with longer text wraps, at least that wide (`data-fit="wrap"`). A settled table parses once. The one still streaming in measures its rows again with each update, as it parses them.

### Code, formulas and diagrams

`CodeBlock`, `Formula` and `Diagram` are the defaults for code blocks, formulas and diagrams. Without a highlighter or an engine they show the source as written. Give them yours in components of your own:

```tsx
import 'katex/dist/katex.min.css';
import {katexMath} from '@earendil-works/elanor-markdown/engines';
import {Formula, type MarkdownMathProps} from '@earendil-works/elanor-markdown/react';

// Loads KaTeX when a formula first needs it.
const formulas = katexMath(() => import('katex').then((module) => module.default));

function DrawnFormula(props: MarkdownMathProps) {
  return <Formula {...props} engine={formulas} />;
}
```

`./engines` makes each engine. Three draw with a library you install, which they load when a part first needs it:

- `katexMath(load)` draws formulas with KaTeX 0.19, as HTML and MathML. It trusts no command that reaches outside a formula, such as `\href`: a formula with one stays as its TeX, as does one past 1,000 macro expansions. Sizes larger than 20 em shrink to 20 em. A parse error keeps the TeX quietly, and the engine reports any other error.
- `peleDiagrams(load, {size})` draws diagrams with Pele 1, from `pele/lazy`, its text at 14 pixels. Diagrams link only to web and mail addresses and show no pictures. Pele's own errors keep the source quietly, and the engine reports any other error. Its CSS variables are Elanor's tokens in `markdown.css`.
- `mermaidDiagrams(load, {size, theme})` draws diagrams with Mermaid 12, from `mermaid`'s default export, at its strict security level: labels as SVG text without HTML, no click callbacks, links only to web and mail addresses. A diagram's own settings can't change that, nor its look. It drops what `Diagram`'s check would reject in Mermaid's SVG: filters, animations and text that falls back from HTML. Mermaid measures text in the page, so it draws in a browser only: elsewhere a diagram stays as written. It makes an engine for each color scheme, `light` and `dark`: Mermaid computes shades from its colors, so a drawing keeps them. Pass the one for the scheme the page shows. Each reads Elanor's tokens in its scheme as it draws, in a hidden frame with the page's styles and root, so it draws in its scheme's colors whichever scheme the page shows. The frame gets the page's `link` and `style` sheets, not its `adoptedStyleSheets`: Elanor's tokens there don't reach a drawing. A sheet that fails to load in the frame, or takes longer than a second, gives the diagram Mermaid's own colors: a page whose link never loads keeps its diagrams in them. The engine doesn't keep that drawing, so the diagram draws again in its colors when it mounts next, and the diagrams waiting to draw with it don't wait for the sheet again. Mermaid keeps one configuration for the page: the two engines draw one diagram at a time, each setting its own first. Make one pair for the page. `theme` gives Mermaid's theme in each scheme in place of Elanor's tokens, or `null` while it can't. What Mermaid can't parse or draw keeps the source quietly, and the engine reports any other error.

For a highlighter, use `shikiHighlighter` or `highlightsHighlighter` from `@earendil-works/elanor-code-themes`. Each colors only the language names you list, as a code block's fence writes them: list both `ts` and `typescript`, for instance. In development, a KaTeX, Pele or Mermaid version other than the tested one warns in the console. The package depends on none of these libraries: their adapters describe the part of each they use.

The others make an engine from a function of yours:

- `highlighterEngine(highlighter, {size})` for `CodeBlock`'s `highlighter`, from a function like Elanor's `CodeHighlighter`. It keeps the colors of the last `size` finished blocks, 256 by default. It doesn't keep the colors of a block that's still streaming in: `CodeBlock` colors its complete lines, with one request on its way at a time, and the next colors the lines that came meanwhile.
- `mathEngine(load)` for `Formula`'s `engine`, from a function that loads a renderer. It keeps the renderer, so formulas draw at once after it has loaded. It keeps no formulas: drawing one again takes KaTeX about 10 to 50 microseconds.
- `diagramEngine(draw, {size})` for `Diagram`'s `engine`, from a function that draws a Mermaid source as SVG. It keeps the last `size` drawings, 256 by default.

Each engine keeps what it made in itself, not in the module: make one for each app, or one for each request on a server. What an engine has shows on mount at once, such as a diagram drawn before. Otherwise the source shows until it answers, and for what it can't draw. A failure keeps the source and reports the error.

`Diagram` checks each drawing before it shows it, as the drawing comes from a text that may come from anyone. A drawing with anything but still SVG shows its source instead: a script, an event handler, `foreignObject`, a style that loads something or styles more than the drawing, or a link that isn't to a web or mail address. A `style` element passes only with plain rules, each selector starting with the id of the drawing's root. It gives the drawing's ids a prefix of their own, and every reference to them, also in its style, so two diagrams keep their own labels and a drawing can't name the page's elements. The prefix is React's `useId`, unique within one React root: with several roots on a page, such as islands hydrated apart, or two copies of React, give each root its own `identifierPrefix` (`createRoot(element, {identifierPrefix: 'chat-'})`), so their diagrams' ids don't collide. Its links get `rel="noopener noreferrer"`.

A drawn diagram is a picture (`role="img"`), named by its drawing's title, such as Mermaid's `accTitle`, or by `Diagram`'s `label`, "Diagram" by default: pass one in the page's language. It paints nothing outside its box: the figure contains its paint, set on the element itself and in `markdown.css`, so a drawing positioned `fixed`, transformed or overflowing stays in it, as does one the page's own CSS styles, also without `markdown.css`. A drawing's class names keep no prefix, so the page's rules for them reach it, within that box only.

`Diagram` checks a drawing again as it writes it into the page, and shows its source for one that could run or load something. A formula is the renderer's: KaTeX's adapter draws with no trusted command, so no `\href`, `\url`, `\includegraphics` or `\html…`, and a renderer of your own answers for its HTML.

### Trusted types

Markdown's text never needs Trusted Types: it renders as React elements, character references too. Only a diagram's SVG and a formula's HTML go into the page as markup. On a page that enforces Trusted Types (`require-trusted-types-for 'script'`), give their engines a policy of your own as `trustedTypesPolicy`. `Diagram` passes it a drawing only once checked, and `Formula` the renderer's HTML:

```ts
// `trustedTypes` and its types come from `@types/trusted-types`: TypeScript's DOM types lack them.
const policy = globalThis.trustedTypes?.createPolicy('my-app#markdown', {
  createHTML: (html: string) => html,
});

const diagrams = peleDiagrams(loadPele, {trustedTypesPolicy: policy});
const formulas = katexMath(loadKatex, {trustedTypesPolicy: policy});
```

`diagramEngine` and `mathEngine` take it too. An engine for diagrams and one for formulas can take policies of their own, and on a server, where there's no `trustedTypes`, none. A page's `default` policy works as well, without `trustedTypesPolicy`.

As of Mermaid 12.4, Mermaid writes HTML into the page itself as it draws, such as the drawing's `style`, which no engine's policy reaches: on a page that enforces Trusted Types, `mermaidDiagrams` draws only with a `default` policy. Mermaid 13, in beta, makes its SVG as a string, without writing HTML, but Markdown isn't tested with it yet.

On a page that enforces Trusted Types without either policy, formulas and diagrams show their source, and each reports why once. The rest of the text renders. A part whose policy throws, or gives a string where the page takes none, shows its source too.

### Reveal

The default components mark what a text reveal needs as attributes, so your CSS or script can bring the text in as it streams:

| Attribute                 | On                                                                                | Meaning                                                   |
| ------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `data-reveal="whole"`     | Links, table rows, pictures, formulas, diagrams                                   | Comes in at once, never in part                           |
| `data-reveal="with-next"` | List items (their markers), checkboxes, code blocks' `pre`, tables, rules, quotes | Comes in with the text that follows it                    |
| `data-reveal="hold"`      | An empty `span` at the end of what shows                                          | What comes after it waits until it can show in whole      |
| `data-state`              | Pictures, formulas, diagrams                                                      | `loading`, `drawn`, or `source` (shown as written)        |
| `data-line-complete`      | The lines of an open code block                                                   | The line is complete. The last line, still open, has none |

Every paragraph, heading and list item has `dir="auto"`, so each takes the direction of its own text.

## Text from anyone

The text may come from anyone, also through an agent that read a page written to mislead it. Raw HTML shows as text, except a few tags without attributes. Only web and mail addresses become links, and they open in a new tab, with neither this page nor its address. Pictures load only from web addresses. What's left is the app's to check:

- A picture loads from its address as it shows: whoever wrote the address learns that it showed, and whatever it carries, such as what an agent put in it. For text from an agent or a language model, spread `imageLinks` into your components, or give `image` and `images` components of your own that load only from addresses you allow.
- A mention or a file reference is as written: `@javascript:alert(1)` refers to the path `alert(1)` in the place `javascript`, and `@host:../../etc/passwd` to `../../etc/passwd`. A local link keeps its address in the same way. Check each before your app acts on it, such as opening a file.
- `Formula` shows a renderer's HTML as it is: a renderer of your own for `mathEngine` must escape the TeX it shows and write nothing that runs or loads. KaTeX's adapter trusts no command that reaches outside a formula.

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
| A table of 64 columns                                                              | The table as text                                   |
| A table of 20,000 cells, its header's included                                     | The rows past it as text                            |

`src/core/limits.ts` gives the reason for each.

## Development

```sh
pnpm --filter @earendil-works/elanor-markdown check
pnpm --filter @earendil-works/elanor-markdown test
```

`check` runs oxlint, stylelint and the type checks, `test` the tests, as in the other packages: CI runs each once. The tests in `tests/browser` run in Chromium, with Playwright, the Mermaid theme's in Firefox too and the SVG check's in WebKit too: install them once with `pnpm --filter @earendil-works/elanor-markdown exec playwright install chromium-headless-shell firefox webkit`. `build` builds core and engines with `tsc`, and the react subpath and its styles with Rollup.
