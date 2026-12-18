import type {APIRoute} from 'astro';

import {text, tokenBrands} from '../lib/api.ts';
import {componentIndexLine} from '../lib/component-docs.ts';
import {componentGroups} from '../lib/component-groups.ts';

export const GET: APIRoute = async () => {
  const components = (await componentGroups())
    .map((group) => `### ${group.label}\n\n${group.entries.map(componentIndexLine).join('\n')}`)
    .join('\n\n');
  return text(`# Elanor

> Earendil's React components, [design tokens](#design-tokens), [icons](#icons), and [logos](#brand).

1. Follow [Application setup](/application-setup.md) for stylesheets, fonts, portals, and providers.
2. Choose a [component](#components) and fetch its Markdown page for imports, examples, and props. When its API links to a Base UI part, follow that link for inherited props.
3. Import components and behaviors from \`@earendil-works/elanor-react\`. For [Markdown](/components/markdown.md), import from \`@earendil-works/elanor-markdown/react\` instead.

Use the part and prop names in each guide, not those of another library:

- For a select, use [Dropdown](/components/dropdown.md). For a dialog, use [Modal](/components/modal.md).
- [Button](/components/button.md) takes \`hierarchy\`, \`semantic\`, and \`pending\`, not \`variant\`, \`color\`, or \`loading\`.
- To change a part's element, use \`render\` where the part supports it. There's no \`asChild\`. To implement \`render\` yourself, import \`useRender\` and \`mergeProps\` from \`@earendil-works/elanor-react\`.
- If your [Content Security Policy](/application-setup.md#content-security-policy) blocks inline \`<style>\` elements, import \`CSPProvider\` from \`@earendil-works/elanor-react\`, not \`@base-ui/react\`.

## Components

${components}

## Design tokens

Use \`semantic.*\` tokens in components. \`primitive.*\` tokens define the underlying values. Fetch your brand index, then the group or token you need.

- [Brands](/api/tokens/index.json): indexes for ${(await tokenBrands()).join(', ')}.
- \`/api/tokens/<brand>/index.json\`: groups, token names, semantic descriptions, and modifiers.
- \`/api/tokens/<brand>/groups/<group>.json\`: a group such as [Radius text colors](/api/tokens/radius/groups/semantic.color.text.json).
- \`/api/tokens/<brand>/<token.path>.json\`: one token. Keep the dots in the path.

Use \`cssVariable\` for the CSS variable name, \`css\` for the default CSS value, and \`value\` for the DTCG value. Check \`contexts\` for overrides such as dark mode and \`aliasOf\` for aliases. Colors include \`hex\`. Print colors include CMYK under \`extensions["com.earendil-works.print"]\`.

## Icons

- [Icon names](/api/icons/index.json): all names and URL templates.
- \`/api/icons/keywords/<word>.json\`: icons with the word in their name or tags. Try [arrow](/api/icons/keywords/arrow.json).
- \`/api/icons/<name>.json\`: tags, React import, and SVG URL.
- \`/api/icons/<name>.svg\`: SVG artwork.

The API returns hand-drawn icons. For plain icons, keep the same export and icon name but use \`@earendil-works/elanor-icons-react/<name>\` instead of \`@earendil-works/elanor-icons-boiled-react/<name>\`.

## Brand

- [Brand guidelines](/brand/llms.txt): read the usage rules before you use a logo.
- [Logo index](/api/logos/index.json): brands, backgrounds, grid unit, and guideline links.
- [Guidelines index](/api/logos/guidelines/index.json): links to individual sections.
- \`/api/logos/guidelines/<section>.json\`: one section, such as \`clear-space\`.
- \`/api/logos/brands/<brand>.json\`: SVGs, PNGs, CMYK PDFs, favicons, avatars, and press kit.

## Optional

- [API index](/api/index.json): links to the token, icon, and logo indexes as JSON.
- [Base UI index](https://base-ui.com/llms.txt): upstream component and utility documentation.
- HTML pages: [tokens](/tokens/), [fonts](/fonts/), [icons](/icons/), and [brand](/brand/).
`);
};
