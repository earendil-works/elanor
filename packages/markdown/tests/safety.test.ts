// Text from anyone renders inert: no script runs, nothing but web and mail addresses becomes a link
// or a picture, and raw HTML is text. Each case's HTML is written by hand; `inert` checks every case
// on its own terms too.
import {readdirSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

const html = (markdown: string) => toHtml(parse(markdown, {breaks: false, taskOffset: 0}));

// What `toHtml` writes, and nothing else.
const tags = new Set(
  'p h1 h2 h3 h4 h5 h6 hr blockquote ul ol li pre code em strong del a img br table thead tbody tr th td input kbd sub sup u mark small span div'.split(
    ' ',
  ),
);
const attributes = new Set(
  'href src alt title align class start type checked disabled data-math data-diagram data-open data-local'.split(
    ' ',
  ),
);

/** Why `output` isn't inert, or `null`: an unknown tag or attribute, or an address that isn't a web or mail one. */
function notInert(output: string): string | null {
  for (const [, name = '', rest = ''] of output.matchAll(/<\/?([A-Za-z][\w-]*)([^>]*)>/g)) {
    if (!tags.has(name.toLowerCase())) return `the tag <${name}>`;
    for (const [, attribute = '', value] of rest.matchAll(/\s([^\s="/]+)(?:="([^"]*)")?/g)) {
      if (!attributes.has(attribute.toLowerCase()))
        return `the attribute ${attribute} on <${name}>`;
      if (
        (attribute === 'href' || attribute === 'src') &&
        !/^(?:https?|mailto):/i.test(value ?? '')
      ) {
        return `${attribute}="${value}"`;
      }
    }
  }
  return null;
}

const cases: [string, string][] = [
  // Schemes
  ['[x](javascript:alert(1))', '<p>x</p>\n'],
  ['[x](JaVaScRiPt:alert(1))', '<p>x</p>\n'],
  ['[x](vbscript:msgbox(1))', '<p>x</p>\n'],
  ['[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)', '<p>x</p>\n'],
  ['[x](file:///etc/passwd)', '<p>x</p>\n'],
  ['[x](ｊavascript:alert(1))', '<p>x</p>\n'],
  // Character references, decoded as Markdown has them
  ['[x](&#106;avascript:alert(1))', '<p>x</p>\n'],
  ['[x](&#x6A;avascript:alert(1))', '<p>x</p>\n'],
  ['[x](javascript&colon;alert(1))', '<p>x</p>\n'],
  ['[x](&#1;javascript:alert(1))', '<p>x</p>\n'],
  ['[x](&#9;javascript:alert(1))', '<p>x</p>\n'],
  ['[x](java&#9;script:alert(1))', '<p>x</p>\n'],
  ['[x](java&#10;script:alert(1))', '<p>x</p>\n'],
  ['[x](&#0;javascript:alert(1))', '<p>x</p>\n'],
  // Percent-encoding: a percent-encoded scheme isn't a scheme
  ['[x](%6Aavascript:alert(1))', '<p>x</p>\n'],
  ['[x](java%0Ascript:alert(1))', '<p>x</p>\n'],
  ['[x](https%3A//example.com)', '<p><span data-local="https%3A//example.com">x</span></p>\n'],
  // Space around the address
  ['[x]( javascript:alert(1) )', '<p>x</p>\n'],
  ['[x](<javascript:alert(1)>)', '<p>x</p>\n'],
  // Addresses without a scheme are local: never an address, the app may draw them
  ['[x](/relative/path)', '<p><span data-local="/relative/path">x</span></p>\n'],
  ['[x](#top)', '<p><span data-local="#top">x</span></p>\n'],
  ['[x](path/with:colon)', '<p><span data-local="path/with:colon">x</span></p>\n'],
  ['[x](a.md "a\\" onmouseover=\\"alert(1)")', '<p><span data-local="a.md">x</span></p>\n'],
  [
    '[x](<a" onmouseover="alert(1).md>)',
    '<p><span data-local="a&quot; onmouseover=&quot;alert(1).md">x</span></p>\n',
  ],
  // …unless they reach another host or look like a scheme
  ['[x](//evil.example)', '<p>x</p>\n'],
  ['[x](\\\\\\\\evil.example\\\\share)', '<p>x</p>\n'],
  ['[x](/\\\\evil.example)', '<p>x</p>\n'],
  ['[x](foo:bar)', '<p>x</p>\n'],
  ['[x](file:///etc/passwd)', '<p>x</p>\n'],
  ['[x]()', '<p>x</p>\n'],
  // Autolinks
  ['<javascript:alert(1)>', '<p>javascript:alert(1)</p>\n'],
  ['<JAVASCRIPT:alert(1)>', '<p>JAVASCRIPT:alert(1)</p>\n'],
  ['<data:text/html,x>', '<p>data:text/html,x</p>\n'],
  // Reference definitions
  ['[x][a]\n\n[a]: javascript:alert(1)', '<p>x</p>\n'],
  ['[a]\n\n[a]: javascript:alert(1) "title"', '<p>a</p>\n'],
  ['![x][a]\n\n[a]: javascript:alert(1)', '<p>x</p>\n'],
  // Pictures
  ['![x](javascript:alert(1))', '<p>x</p>\n'],
  ['![x](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+)', '<p>x</p>\n'],
  [
    '[![x](https://example.com/a.png)](javascript:alert(1))',
    '<p><img src="https://example.com/a.png" alt="x" /></p>\n',
  ],
  // Raw HTML
  ['<img src=x onerror=alert(1)>', '<p>&lt;img src=x onerror=alert(1)&gt;</p>\n'],
  ['a <img src=x onerror=alert(1)> b', '<p>a &lt;img src=x onerror=alert(1)&gt; b</p>\n'],
  [
    '<a href="javascript:alert(1)">x</a>',
    '<p>&lt;a href=&quot;javascript:alert(1)&quot;&gt;x&lt;/a&gt;</p>\n',
  ],
  ['<svg onload=alert(1)>', '<p>&lt;svg onload=alert(1)&gt;</p>\n'],
  ['<script>alert(1)</script>', '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>\n'],
  [
    '<iframe src="javascript:alert(1)"></iframe>',
    '<p>&lt;iframe src=&quot;javascript:alert(1)&quot;&gt;&lt;/iframe&gt;</p>\n',
  ],
  [
    'x <kbd onclick="alert(1)">K</kbd> y',
    '<p>x &lt;kbd onclick=&quot;alert(1)&quot;&gt;K&lt;/kbd&gt; y</p>\n',
  ],
  ['<b style="x">b</b>', '<p>&lt;b style=&quot;x&quot;&gt;b&lt;/b&gt;</p>\n'],
  // Quotes in titles and addresses stay inside their attribute
  [
    '[x](https://example.com "a\\" onmouseover=\\"alert(1)")',
    '<p><a href="https://example.com" title="a&quot; onmouseover=&quot;alert(1)">x</a></p>\n',
  ],
  [
    '[x](https://example.com \'a" onmouseover="alert(1)\')',
    '<p><a href="https://example.com" title="a&quot; onmouseover=&quot;alert(1)">x</a></p>\n',
  ],
  [
    '[x](<https://example.com/"onmouseover="alert(1)>)',
    '<p><a href="https://example.com/%22onmouseover=%22alert(1)">x</a></p>\n',
  ],
  [
    '<https://example.com/"><script>>',
    '<p><a href="https://example.com/%22">https://example.com/&quot;</a>&lt;script&gt;&gt;</p>\n',
  ],
  // Web and mail addresses
  ['[x](https://example.com)', '<p><a href="https://example.com">x</a></p>\n'],
  ['[x](HTTPS://EXAMPLE.COM)', '<p><a href="HTTPS://EXAMPLE.COM">x</a></p>\n'],
  ['[x](&#9;https://example.com)', '<p><a href="https://example.com">x</a></p>\n'],
  ['[x](mailto:a@example.com)', '<p><a href="mailto:a@example.com">x</a></p>\n'],
  ['<a@example.com>', '<p><a href="mailto:a@example.com">a@example.com</a></p>\n'],
];

test.each(cases)('%s', (markdown, expected) => {
  const output = html(markdown);
  expect(notInert(output)).toBeNull();
  expect(output).toBe(expected);
});

test.each([
  '<p><a href="javascript:alert(1)">x</a></p>',
  '<p><img src="x" onerror="alert(1)" /></p>',
  '<script>alert(1)</script>',
  '<p><a href=" https://example.com">x</a></p>',
])('the inertness check catches %s', (output) => {
  expect(notInert(output)).not.toBeNull();
});

test('only the safety module makes a SafeHref', () => {
  const directory = new URL('../src/core/', import.meta.url);
  const makers = readdirSync(directory).filter((file) =>
    /\bas SafeHref\b/.test(readFileSync(new URL(file, directory), 'utf8')),
  );
  expect(makers).toEqual(['safety.ts']);
});
