// The built package as an app imports it: each subpath through the package's exports, from dist,
// and markdown.css where its export points. Run after the build; it fails the build when a subpath
// doesn't load or a small text doesn't render.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const {parse} = await import('@earendil-works/elanor-markdown/core');
const {diagramEngine, mathEngine} = await import('@earendil-works/elanor-markdown/engines');
const {Markdown, Diagram, Formula} = await import('@earendil-works/elanor-markdown/react');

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
const components = {
  math: (props) => createElement(Formula, {...props, engine: formulas}),
  diagram: (props) => createElement(Diagram, {...props, engine: diagrams}),
};
const page = renderToStaticMarkup(
  createElement(Markdown, {text: `${text}\n\`\`\`mermaid\ngraph TD\n\`\`\`\n`, components}),
);
expect('react renders the heading', page.includes('>Title</h1>'));
expect('react renders a web link', page.includes('href="https://example.com"'));
expect('react renders the table', page.includes('<table') && page.includes('>2</td>'));
expect('engines draw the formula', page.includes('<b class="drawn">x</b>'));
expect('engines draw the diagram, checked', /<svg id="d[\w-]+-m">/.test(page));

const require = createRequire(import.meta.url);
const css = readFileSync(require.resolve('@earendil-works/elanor-markdown/markdown.css'), 'utf8');
expect('markdown.css has the styles', css.includes('@layer') && css.length > 1_000);

if (failures.length > 0) {
  console.error(`The built package fails: ${failures.join('; ')}.`);
  process.exit(1);
}
console.log('The built package loads and renders: core, engines, react and markdown.css.');
