#!/usr/bin/env node
// Fetches the CommonMark spec's examples and the GFM spec's extension examples (tables, task lists,
// strikethrough, autolinks, disallowed raw HTML) at pinned versions into tests/commonmark/examples.json.
// Run it again only to move to other versions, then review the diff.
//
//   node scripts/import-spec-examples.mjs
import {writeFileSync} from 'node:fs';

const commonmark = {
  version: '0.31.2',
  url: 'https://spec.commonmark.org/0.31.2/spec.json',
};
const gfm = {
  version: '0.29.0.gfm.13',
  url: 'https://raw.githubusercontent.com/github/cmark-gfm/0.29.0.gfm.13/test/spec.txt',
};

async function fetchText(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(60_000)});
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return response.text();
}

const fence = '`'.repeat(32);

/**
 * The examples of the GFM spec's sections marked "(extension)", numbered as the spec numbers them.
 * They include those its own test runner skips (`example disabled`): task lists need an extension
 * cmark-gfm's runner doesn't enable.
 */
function gfmExtensionExamples(spec) {
  const examples = [];
  let section = '';
  let number = 0;
  const lines = spec.split('\n');
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const heading = /^#{1,6} (.+)$/.exec(line);
    if (heading) section = heading[1];
    if (!line.startsWith(`${fence} example`)) continue;
    number++;
    const end = lines.indexOf(fence, index);
    const body = lines.slice(index + 1, end);
    const separator = body.indexOf('.');
    index = end;
    if (!section.endsWith('(extension)')) continue;
    // The spec writes tabs as arrows.
    const join = (part) =>
      part
        .map((text) => `${text}\n`)
        .join('')
        .replaceAll('→', '\t');
    examples.push({
      id: `gfm-${number}`,
      section: section.replace(/ \(extension\)$/, ''),
      markdown: join(body.slice(0, separator)),
      html: join(body.slice(separator + 1)),
    });
  }
  return examples;
}

const [commonmarkSpec, gfmSpec] = await Promise.all([
  fetchText(commonmark.url).then(JSON.parse),
  fetchText(gfm.url),
]);
const examples = [
  ...commonmarkSpec.map((example) => ({
    id: `commonmark-${example.example}`,
    section: example.section,
    markdown: example.markdown,
    html: example.html,
  })),
  ...gfmExtensionExamples(gfmSpec),
];
const target = new URL('../tests/commonmark/examples.json', import.meta.url);
writeFileSync(target, `${JSON.stringify({commonmark, gfm, examples}, null, 2)}\n`);
console.log(`Wrote ${examples.length} examples to ${target.pathname}`);
