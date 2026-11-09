# `@earendil-works/elanor-react`

The React components of [Elanor](https://elanor.earendil.com), Earendil's design system: forms, menus and dialogs, navigation, page layout, tables, and chat parts such as Composer and Message. They're built on [Base UI](https://base-ui.com), keyboard and screen reader accessible, and styled by Elanor's design tokens, so one set of components takes on each brand.

**[Browse the components with live examples →](https://elanor.earendil.com/components/)**

## Install

```sh
npm install @earendil-works/elanor-react @earendil-works/elanor-fonts @earendil-works/design-tokens react react-dom
```

Requires React 19.2 or later. The styles come precompiled, so your bundler doesn't need CSS Modules support.

## Set up

Import the fonts, your brand's tokens, and the component styles once, in your app's entry module:

```ts
import '@earendil-works/elanor-fonts/simbelle-serif.css';
import '@earendil-works/elanor-fonts/simbelle-mono.css';
import '@earendil-works/design-tokens/radius.css'; // or pi, earendil, lefos, elanor
import '@earendil-works/elanor-react/elanor.min.css';
```

Popups, cascade layers, right-to-left text and server rendering need a little more: see [Application setup](https://elanor.earendil.com/application-setup/).

## Browser support

Elanor supports Chrome and Edge 125 or later, Firefox 126 or later, and Safari 17.5 or later on macOS and iOS. In these versions, every web feature Elanor uses is [Baseline Widely Available](https://web.dev/baseline). The list is the `browserslist` field in this package's `package.json`. It moves forward only in a breaking release, to the output of `npx browserslist --mobile-to-desktop "baseline widely available"`.

## Documentation

- [Components](https://elanor.earendil.com/components/): every component with live examples, its parts and props, and when to use it
- [Application setup](https://elanor.earendil.com/application-setup/)
- [Design tokens](https://elanor.earendil.com/tokens/) and [icons](https://elanor.earendil.com/icons/)
- For AI agents: [llms.txt](https://elanor.earendil.com/llms.txt) indexes the same documentation as Markdown
