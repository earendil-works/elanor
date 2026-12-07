import {fileURLToPath} from 'node:url';

import {createStrictConfig} from '@earendil-works/stylelint-plugin-design-tokens';

export default createStrictConfig({
  catalogue: fileURLToPath(
    new URL('../design-tokens/dist/radius/tokens.catalog.json', import.meta.url),
  ),
  // Pele reads these to color and set the diagrams it draws.
  allowCustomProperties: [
    '--pele-bg',
    '--pele-fg',
    '--pele-fg-on-light',
    '--pele-fg-on-dark',
    '--pele-muted',
    '--pele-line',
    '--pele-surface',
    '--pele-surface-alt',
    '--pele-border',
    '--pele-accent',
    '--pele-critical',
    '--pele-error',
    '--pele-series-1',
    '--pele-series-2',
    '--pele-series-3',
    '--pele-series-4',
    '--pele-series-5',
    '--pele-series-6',
    '--pele-series-7',
    '--pele-series-8',
    '--pele-font',
    '--pele-font-mono',
    '--pele-radius',
    '--pele-title-weight',
    '--pele-heading-weight',
    '--pele-bold-weight',
  ],
});
