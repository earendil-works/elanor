import {relative} from 'node:path';
import {fileURLToPath} from 'node:url';

import swc from '@rollup/plugin-swc';
import autoprefixer from 'autoprefixer';
import {defineConfig} from 'rollup';
import postcss from 'rollup-plugin-postcss';

import elanorReact from '../react/package.json' with {type: 'json'};
import manifest from './package.json' with {type: 'json'};

// Builds `./react` and its stylesheet. `tsc -p tsconfig.build.json` builds core and engines, which
// `./react` imports from their own output, not a copy.
const packages = Object.keys({...manifest.dependencies, ...manifest.peerDependencies});
const builtByTsc = ['core', 'engines'].map((name) =>
  fileURLToPath(new URL(`src/${name}/`, import.meta.url)),
);
const source = fileURLToPath(new URL('src/', import.meta.url));

export default defineConfig({
  input: 'src/react/index.ts',
  external: (id) =>
    packages.some((name) => id === name || id.startsWith(`${name}/`)) ||
    builtByTsc.some((directory) => id.startsWith(directory)),
  output: {
    dir: 'dist',
    format: 'es',
    preserveModules: true,
    preserveModulesRoot: 'src',
    entryFileNames: '[name].js',
    // Core's and engines' output, in `dist` as in `src`. Rollup makes it relative to each module.
    paths: (id) =>
      builtByTsc.some((directory) => id.startsWith(directory))
        ? `./${relative(source, id).replace(/\.ts$/, '.js')}`
        : id,
  },
  plugins: [
    swc({
      include: ['src/react/**/*.ts', 'src/react/**/*.tsx'],
      swc: {
        jsc: {
          target: 'es2022',
          transform: {react: {runtime: 'automatic'}},
        },
      },
    }),
    postcss({
      config: false,
      modules: true,
      // The browsers Elanor's components support, explicitly, so environment or stray configs
      // can't change them.
      plugins: [autoprefixer({overrideBrowserslist: elanorReact.browserslist})],
      extract: 'markdown.css',
      inject: false,
      minimize: true,
      sourceMap: false,
    }),
  ],
});
