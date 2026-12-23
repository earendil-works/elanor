# `@earendil-works/elanor-react`

[Elanor](https://elanor.earendil.com) provides React components for forms, menus, dialogs, navigation, layout, tables, and chat. The components use [Base UI](https://base-ui.com) for interactions and Elanor's design tokens for brand styles.

- [Component index for agents](https://elanor.earendil.com/llms.txt): choose a component, then fetch its Markdown page for imports, examples, and props.
- [Live examples](https://elanor.earendil.com/components/): try the components in a browser.

## Install

Use React and React DOM `^19.2.0`. Elanor ships compiled CSS, so your bundler doesn't need CSS Modules support.

```sh
npm install @earendil-works/elanor-react @earendil-works/elanor-fonts @earendil-works/design-tokens react react-dom
```

## Set up

Import the fonts, your brand's tokens, and the component styles once in your app's entry module:

```ts
import '@earendil-works/elanor-fonts/niphra-serif.css';
import '@earendil-works/elanor-fonts/niphra-sans.css';
import '@earendil-works/elanor-fonts/niphra-mono.css';
import '@earendil-works/design-tokens/radius.css';
import '@earendil-works/elanor-react/elanor.min.css';
```

For other brands, Niphra Sans, portals, cascade layers, right-to-left text, content security policy, and server rendering, see [Application setup](https://elanor.earendil.com/application-setup.md).

## Browser support

Elanor supports Chrome and Edge 125 or later, Firefox 126 or later, and Safari 17.5 or later on macOS and iOS. These targets follow [Baseline Widely Available](https://web.dev/baseline).

The `browserslist` field in `package.json` sets the minimum versions. Elanor raises them only in breaking releases, using the output of `npx browserslist --mobile-to-desktop "baseline widely available"`.

## Related packages

- [Design tokens](https://elanor.earendil.com/tokens/)
- [Icons](https://elanor.earendil.com/icons/)
- [Markdown](https://elanor.earendil.com/components/markdown.md) uses `@earendil-works/elanor-markdown/react`, not `@earendil-works/elanor-react`.
