import {fileURLToPath} from 'node:url';

import {createStrictConfig} from '@earendil-works/stylelint-plugin-design-tokens';

export default createStrictConfig({
  catalogue: fileURLToPath(
    new URL('../design-tokens/dist/radius/tokens.catalog.json', import.meta.url),
  ),
});
