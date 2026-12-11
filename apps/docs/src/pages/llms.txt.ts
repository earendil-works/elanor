import type {APIRoute} from 'astro';

import {text, tokenBrands} from '../lib/api.ts';
import {componentIndexLine} from '../lib/component-docs.ts';
import {componentGroups} from '../lib/component-groups.ts';

export const GET: APIRoute = async () => {
  const components = (await componentGroups())
    .map((group) => `### ${group.label}\n\n${group.entries.map(componentIndexLine).join('\n')}`)
    .join('\n\n');
  return text(`# Elanor

> Earendil's design system: tokens for ${(await tokenBrands()).join(', ')}, React components, icons, and logos.

- Import components and behaviors from \`@earendil-works/elanor-react\`, icons from \`@earendil-works/elanor-icons-react\`, and the stylesheets as in [Application setup](/application-setup.md).
- Use only the components, parts, and props in each page's API section; the props differ from other libraries.
- To change a part's element, pass \`render\` where its API lists it, as in Base UI; there's no \`asChild\`.
- To make a part a trigger, render the trigger as the part, \`Tooltip.Trigger render={<Mention />}\`, rather than putting the part inside the trigger's own \`<button>\`.
- In \`Composer.Root\`'s \`renderChip\`, return the chip itself, with no element around it.
- To give your own part a \`render\` prop, use \`useRender\` and \`mergeProps\` from \`@earendil-works/elanor-react\`.
- Under a Content Security Policy that blocks inline \`<style>\` elements, wrap your root component in \`CSPProvider\` from \`@earendil-works/elanor-react\`, not \`@base-ui/react\` ([Content security policy](/application-setup.md#content-security-policy)).
- Button has \`hierarchy\`, \`semantic\`, and \`pending\`, not \`variant\`, \`color\`, or \`loading\`. A select is [Dropdown](/components/dropdown.md); a dialog is [Modal](/components/modal.md).

All endpoints serve static files. Start with an index, then fetch individual resources; bulk dumps are not available.

## Design tokens

- [Brands](/api/tokens/index.json)
- \`/api/tokens/<brand>/index.json\`: groups, token names, and semantic descriptions.
- \`/api/tokens/<brand>/groups/<group>.json\`: a group, e.g. \`semantic.color.text\`.
- \`/api/tokens/<brand>/<token.path>.json\`: a token.

Tokens include light/dark CSS and DTCG values, CSS variables, descriptions, and aliases. Colors include \`hex\`; print colors include CMYK under \`extensions["com.earendil-works.print"]\`. Use \`semantic.*\` tokens in components; \`primitive.*\` defines the palette.

## Components

React components from \`@earendil-works/elanor-react\`. Each page has usage, example source, and props. Before using components, follow [Application setup](/application-setup.md): stylesheets, fonts, portals, RTL, Content Security Policy, and static pages.

Full Base UI index: [base-ui.com/llms.txt](https://base-ui.com/llms.txt).

${components}

## Icons

- [Icon names](/api/icons/index.json)
- \`/api/icons/keywords/<word>.json\`: name and keyword matches, e.g. \`arrow\`.
- \`/api/icons/<name>.json\`: keywords, React import, and SVG URL.
- \`/api/icons/<name>.svg\`: SVG artwork.

## Brand

- [Brand guidelines](/brand/llms.txt): usage rules and files. Read before using logos.
- [Logo index](/api/logos/index.json): brands, backgrounds, grid unit, and guideline links.
- [Guidelines index](/api/logos/guidelines/index.json)
- \`/api/logos/guidelines/<section>.json\`: a section, e.g. \`clear-space\`.
- \`/api/logos/brands/<brand>.json\`: SVGs, PNGs, CMYK PDFs, favicons, avatars, and press kit.

## Optional

- [API index](/api/index.json): the indexes above as JSON.
- [Token pages](/tokens/), [font page](/fonts/), [icon browser](/icons/), and [brand page](/brand/): HTML pages for people.
`);
};
