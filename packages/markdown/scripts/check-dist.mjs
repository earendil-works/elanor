// The built package as an app imports it: each subpath through the package's exports, from dist,
// and markdown.css where its export points. Run after the build; it fails the build when a subpath
// doesn't load, a small text doesn't render, or a file imports a package it doesn't declare.
import {readdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const {parse} = await import('@earendil-works/elanor-markdown/core');
const {diagramEngine, mathEngine} = await import('@earendil-works/elanor-markdown/engines');
const {Markdown, MarkdownEnginesProvider} = await import('@earendil-works/elanor-markdown/react');

const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};

const text = '# Title\n\nSee [docs](https://example.com).\n\n| a | b |\n|-|-|\n| 1 | 2 |\n\n$x$\n';
expect(
  'core parses a text',
  parse(text)
    .map((node) => node.type)
    .join(' ') === 'heading paragraph table paragraph',
);

const formulas = mathEngine(async () => (tex) => `<b class="drawn">${tex}</b>`);
await formulas.draw('x', 'inline');
const diagrams = diagramEngine(async () => '<svg id="m"><g/></svg>');
await diagrams.draw('graph TD');
const page = renderToStaticMarkup(
  createElement(
    MarkdownEnginesProvider,
    {engines: {math: formulas, diagram: diagrams}},
    createElement(Markdown, {text: `${text}\n\`\`\`mermaid\ngraph TD\n\`\`\`\n`}),
  ),
);
expect('react renders the heading', page.includes('>Title</h1>'));
expect('react renders a web link', page.includes('href="https://example.com"'));
expect('react renders the table', page.includes('<table') && page.includes('>2</td>'));
expect('engines draw the formula', page.includes('<b class="drawn">x</b>'));
expect('engines draw the diagram, checked', /<svg id="d[\w-]+-m">/.test(page));

const require = createRequire(import.meta.url);
const css = readFileSync(require.resolve('@earendil-works/elanor-markdown/markdown.css'), 'utf8');
expect('markdown.css has the styles', css.includes('@layer') && css.length > 1_000);

// The engines' libraries are the app's: the package imports only what its manifest declares, so it
// knows an engine by Elanor's interfaces alone. Comments on lines of their own go first: their
// examples, such as `import('katex')`, import nothing. A triple-slash reference stays.
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const declared = Object.keys({...manifest.dependencies, ...manifest.peerDependencies});
const comments = /^\s*\/\*[\s\S]*?\*\/|^\s*\/\/(?!\/\s*<reference\b).*$/gm;
const specifier =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bdeclare\s+module\s+|<reference\s+types\s*=\s*)(['"`])([^'"`]+)\1/g;
const dist = new URL('../dist/', import.meta.url);
for (const file of readdirSync(dist, {recursive: true})) {
  if (!/\.(?:js|d\.ts)$/.test(file)) continue;
  const code = readFileSync(new URL(file, dist), 'utf8').replaceAll(comments, '');
  for (const [, , module] of code.matchAll(specifier)) {
    const known =
      module.startsWith('.') ||
      declared.some((name) => module === name || module.startsWith(`${name}/`));
    expect(`dist/${file} imports ${module}, which package.json doesn't declare`, known);
  }
}

if (failures.length > 0) {
  console.error(`The built package fails: ${failures.join('; ')}.`);
  process.exit(1);
}
console.log('The built package loads and renders: core, engines, react and markdown.css.');
