import {readdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';

const root = join(import.meta.dirname, '../../..');
const require = createRequire(join(import.meta.dirname, '../package.json'));
const guideFile = 'packages/react/docs/application-setup.mdx';
const guide = readFileSync(join(root, guideFile), 'utf8');

const imports = [
  ...guide.matchAll(/^import '@earendil-works\/elanor-fonts\/([\w-]+\.css)';$/gm),
].map(([, stylesheet = '']) => stylesheet);
const replacements = new Map(
  [...guide.matchAll(/For (\w+), also replace `([\w-]+\.css)` with `([\w-]+\.css)`/g)].map(
    ([, brand = '', from = '', to = '']) => [brand.toLowerCase(), {from, to}],
  ),
);

const declared = (stylesheet: string) =>
  [
    ...readFileSync(require.resolve(`@earendil-works/elanor-fonts/${stylesheet}`), 'utf8').matchAll(
      /font-family:\s*'([^']+)'/g,
    ),
  ].map(([, family]) => family);

interface CatalogueToken {
  path: string;
  value: unknown;
}

const tokensDist = dirname(dirname(require.resolve('@earendil-works/design-tokens/radius.css')));
const brands = readdirSync(tokensDist, {withFileTypes: true})
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const problems: string[] = [];
if (!brands.length) problems.push(`${tokensDist}: no brands built.`);
for (const brand of brands) {
  const replacement = replacements.get(brand);
  const stylesheets = imports.map((stylesheet) =>
    stylesheet === replacement?.from ? replacement.to : stylesheet,
  );
  const families = new Set(stylesheets.flatMap(declared));
  const {tokens} = JSON.parse(
    readFileSync(join(tokensDist, brand, 'tokens.catalog.json'), 'utf8'),
  ) as {tokens: CatalogueToken[]};
  const fontTokens = tokens.filter((token) => token.path.startsWith('semantic.fontFamily.'));
  if (!fontTokens.length)
    problems.push(`${brand}: the catalogue has no semantic.fontFamily tokens.`);
  for (const token of fontTokens) {
    const family = Array.isArray(token.value) ? token.value[0] : token.value;
    if (typeof family !== 'string') {
      problems.push(`${brand}: ${token.path} has no font family name.`);
    } else if (!families.has(family)) {
      problems.push(
        `${guideFile}: ${brand} needs ${family} for ${token.path}, but its imports (${stylesheets.join(', ')}) don't declare it.`,
      );
    }
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
