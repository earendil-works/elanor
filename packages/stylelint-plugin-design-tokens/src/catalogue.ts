import {readFileSync} from 'node:fs';
import path from 'node:path';

export interface CatalogueToken {
  path: string;
  cssVariable: string;
  type: string;
  tier: string;
  description: string;
  deprecated: boolean | string;
  css: string;
  sourceToken?: string;
}

export interface TokenCatalogue {
  schemaVersion: number;
  brand: string;
  tokens: CatalogueToken[];
}

export interface LoadedCatalogue extends TokenCatalogue {
  tokensByVariable: ReadonlyMap<string, CatalogueToken>;
  /** The prefixes of the tokens' CSS variables, one per tier, such as `--semantic-`. */
  namespaces: readonly string[];
}

const cache = new Map<string, LoadedCatalogue>();

/**
 * Loads a generated token catalogue, indexes its tokens by CSS variable and collects the
 * namespaces of their CSS variables.
 *
 * Catalogues are cached by absolute path after their first load.
 *
 * @param filename The path to the generated catalogue.
 * @returns The catalogue with a CSS-variable lookup map.
 */
export function loadCatalogue(filename: string): LoadedCatalogue {
  const absolutePath = path.resolve(filename);
  const cached = cache.get(absolutePath);
  if (cached) return cached;

  const catalogue = JSON.parse(readFileSync(absolutePath, 'utf8')) as TokenCatalogue;
  if (catalogue.schemaVersion !== 2 || !Array.isArray(catalogue.tokens)) {
    throw new Error(`Unsupported token catalogue at ${absolutePath}. Expected schemaVersion 2.`);
  }

  const loaded: LoadedCatalogue = {
    ...catalogue,
    tokensByVariable: new Map(catalogue.tokens.map((token) => [token.cssVariable, token])),
    namespaces: [
      ...new Set(
        catalogue.tokens.flatMap((token) => /^--[^-]+-/.exec(token.cssVariable)?.[0] ?? []),
      ),
    ],
  };
  cache.set(absolutePath, loaded);
  return loaded;
}
