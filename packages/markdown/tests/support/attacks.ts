// Text written to attack a renderer, and a check that what renders of it is inert: tags and
// attributes from a known list only, and addresses only to the web or mail. For the nodes' HTML and
// for each renderer's.

/** The tags and attributes a renderer may write. */
export interface InertMarkup {
  readonly tags: ReadonlySet<string>;
  readonly attributes: (name: string) => boolean;
}

/**
 * `markup` with the tags `githubTags` draws as elements, and the attributes it keeps on them, as
 * GitHub's allowlist names them.
 */
export const withGithubMarkup = (markup: InertMarkup): InertMarkup => ({
  tags: new Set([
    ...markup.tags,
    ...'details summary abbr ins q samp var tt ruby rt rp dl dt dd figure figcaption caption bdo cite dfn time wbr hr tfoot picture source'.split(
      ' ',
    ),
  ]),
  attributes: (name) =>
    markup.attributes(name) ||
    'abbr align axis border char charoff charset cite clear cols colspan compact coords datetime dir frame headers height hreflang hspace id ismap itemprop itemscope itemtype lang media name nohref noshade nowrap open rel rev role rows rowspan rules scope shape size span srcset start summary title type usemap valign value width'
      .split(' ')
      .includes(name),
});

/** The attributes that hold an address, and the schemes each may have. */
const addresses: ReadonlyMap<string, RegExp> = new Map([
  ['href', /^(?:https?|mailto):/i],
  ['src', /^https?:/i],
  ['cite', /^https?:/i],
  ['itemid', /^https?:/i],
  ['srcset', /^https?:\S*(?:\s+[\d.]+[wx])?(?:,\s*https?:\S*(?:\s+[\d.]+[wx])?)*$/i],
]);

/** Why `output` isn't inert, or `null`: an unknown tag or attribute, or an address that isn't a web or mail one. */
export function notInert(output: string, markup: InertMarkup): string | null {
  for (const [, name = '', rest = ''] of output.matchAll(/<\/?([A-Za-z][\w-]*)([^>]*)>/g)) {
    if (!markup.tags.has(name.toLowerCase())) return `the tag <${name}>`;
    for (const [, attribute = '', value] of rest.matchAll(/\s([^\s="/]+)(?:="([^"]*)")?/g)) {
      if (!markup.attributes(attribute.toLowerCase()))
        return `the attribute ${attribute} on <${name}>`;
      const scheme = addresses.get(attribute.toLowerCase());
      if (scheme !== undefined && !scheme.test(value ?? '')) return `${attribute}="${value}"`;
    }
  }
  return null;
}

/** Markdown written to attack, and the nodes' HTML as tests/support/to-html.ts writes them. */
export const attacks: [string, string][] = [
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
  [
    'See [x][a] and [y].\n\n- [z][a]\n\n[a]: javascript:alert(1)\n[y]: data:text/html,x',
    '<p>See x and y.</p>\n<ul>\n<li>z</li>\n</ul>\n',
  ],
  // Pictures
  ['![x](javascript:alert(1))', '<p>x</p>\n'],
  ['![x](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+)', '<p>x</p>\n'],
  ['![x](mailto:a@example.com)', '<p>x</p>\n'],
  ['![x](MAILTO:a@example.com)', '<p>x</p>\n'],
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
  ['x <kbd onclick="alert(1)">K</kbd> y', '<p>x <kbd>K</kbd> y</p>\n'],
  ['<b style="x">b</b>', '<p><strong>b</strong></p>\n'],
  [
    '<details open ontoggle="alert(1)"><summary>x</summary></details>',
    '<p>&lt;details open ontoggle=&quot;alert(1)&quot;&gt;&lt;summary&gt;x&lt;/summary&gt;&lt;/details&gt;</p>\n',
  ],
  [
    'a <img src="https://example.com/a.png" srcset="https://evil.example/b.png 2x"> b',
    '<p>a &lt;img src=&quot;https://example.com/a.png&quot; srcset=&quot;https://evil.example/b.png 2x&quot;&gt; b</p>\n',
  ],
  [
    '<a href="&#106;avascript:alert(1)" title="t">x</a>',
    '<p>&lt;a href=&quot;&amp;#106;avascript:alert(1)&quot; title=&quot;t&quot;&gt;x&lt;/a&gt;</p>\n',
  ],
  [
    '<form action="https://evil.example"><button>Go</button></form>',
    '<p>&lt;form action=&quot;https://evil.example&quot;&gt;&lt;button&gt;Go&lt;/button&gt;&lt;/form&gt;</p>\n',
  ],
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
