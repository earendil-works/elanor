// How raw HTML lays out with `githubTags`, as a browser's HTML parser lays it out, rule by rule: each
// text and its nodes' HTML (support/to-html.ts), written by hand. tests/structure.test.ts checks the
// HTML; tests/react/structure.test.tsx that a browser parses what React renders back as it is.

export const structure: readonly (readonly [rule: string, text: string, html: string])[] = [
  // 1. A void element holds nothing.
  ['void', '<div>a<hr>b</hr>c</div>', '<div>a\n<hr />\nbc</div>\n'],
  [
    'void',
    'a <img src="https://e.com/a.png" alt="A">b</img> c',
    '<p>a <img src="https://e.com/a.png" alt="A" />b c</p>\n',
  ],
  // …and `</br>` is `<br>`.
  ['void', 'Line one</br>Line two', '<p>Line one<br />\nLine two</p>\n'],
  // 2. The `/` in `<b/>` is ignored: it opens.
  ['self-closing', 'a <b/>bold <span/>span', '<p>a <strong>bold <span>span</span></strong></p>\n'],
  ['self-closing', '<details/>x', '<details>x</details>\n'],
  // 3. Implied end tags.
  [
    'implied end',
    '<ul><li>a<li>b<div><li>c</ul>',
    '<ul>\n<li>a</li>\n<li>b\n<div></div>\n</li>\n<li>c</li>\n</ul>\n',
  ],
  ['implied end', '<dl><dt>a<dd>b<dt>c</dl>', '<dl>\n<dt>a</dt>\n<dd>b</dd>\n<dt>c</dt>\n</dl>\n'],
  ['implied end', '<p>a<div>b</div>c</p>', '<p>a</p>\n<div>b</div>\n<p>c</p>\n<p></p>\n'],
  ['implied end', '<h1>a<h2>b</h2>c</h1>', '<h1>a</h1>\n<h2>b</h2>\n<p>c</p>\n'],
  ['implied end', '<h1>a<div>b</div>c</h1>', '<h1>a\n<div>b</div>\nc</h1>\n'],
  ['implied end', '<h1>a</h2>b', '<h1>a</h1>\n<p>b</p>\n'],
  ['implied end', '<p>\n\n**x**\n\n</p>', '<p></p>\n<p><strong>x</strong></p>\n<p></p>\n'],
  [
    'implied end',
    '<details>\n<summary>s</summary>\n\nBody.</details>\n\nAfter.',
    '<details>\n<summary>s</summary>\n<p>Body.</p>\n</details>\n<p>After.</p>\n',
  ],
  [
    'implied end',
    '<details>\n\nHi.</details> Tail.',
    '<details>\n<p>Hi.</p>\n</details>\n<p>Tail.</p>\n',
  ],
  // …and a closing tag that closes nothing is ignored: the run it's in goes on; but `</p>`, which is
  // an empty `<p>`.
  ['implied end', '<p><b>x</div>y</b></p>', '<p><strong>xy</strong></p>\n'],
  ['implied end', '<div>a</p>b</div>', '<div>a\n<p></p>\nb</div>\n'],
  // A link holds the blocks a block tag opens in it: each of their runs is in it, as a link.
  [
    'link around blocks',
    '<div><a href="https://e.test"><figure><img src="https://e.test/p"></figure></a></div>',
    '<div>\n<figure><a href="https://e.test"><img src="https://e.test/p" alt="" /></a></figure>\n</div>\n',
  ],
  [
    'link around blocks',
    '<div><a href="https://e.test"><table><tr><td><img src="https://e.test/p"></td></tr></table></a></div>',
    '<div>\n<table>\n<tbody>\n<tr>\n<td><a href="https://e.test"><img src="https://e.test/p" alt="" /></a></td>\n</tr>\n</tbody>\n</table>\n</div>\n',
  ],
  [
    'implied end',
    '<h2><div>\n\nBody.</div>\n\n# Next\n',
    '<h2>\n<div>\n<p>Body.</p>\n</div>\n</h2>\n<h1>Next</h1>\n',
  ],
  [
    'implied end',
    '<table><tr><td>a<td>b<tr><td>c</table>',
    '<table>\n<tbody>\n<tr>\n<td>a</td>\n<td>b</td>\n</tr>\n<tr>\n<td>c</td>\n</tr>\n</tbody>\n</table>\n',
  ],
  ['implied end', '<ruby>a<rt>b<rp>c</rp></ruby>', '<p><ruby>a<rt>b</rt><rp>c</rp></ruby></p>\n'],
  // …and `<rt>` only right in a `<ruby>`, whatever wraps it rendering as its content.
  ['implied end', '<ruby>漢<rt><a>kan<rt>ji</ruby>', '<p><ruby>漢<rt>kanji</rt></ruby></p>\n'],
  [
    'implied end',
    '<ruby>a<rp>(<a href="javascript:x"><rt>b</rt></a></ruby>',
    '<p><ruby>a<rp>(b</rp></ruby></p>\n',
  ],
  ['implied end', 'a <rt>b</rt> c', '<p>a b c</p>\n'],
  [
    'implied end',
    '<a href="https://e.com/1">a<a href="https://e.com/2">b</a>',
    '<p><a href="https://e.com/1">a</a><a href="https://e.com/2">b</a></p>\n',
  ],
  [
    'implied end',
    '<div><table><tr><td></div>x</td></tr></table></div>',
    '<div>\n<table>\n<tbody>\n<tr>\n<td>x</td>\n</tr>\n</tbody>\n</table>\n</div>\n',
  ],
  // 4. Left open, an element closes at the end of its block.
  ['unclosed', 'a <span>b\n\nc', '<p>a <span>b</span></p>\n<p>c</p>\n'],
  ['unclosed', '<div>\n\nx', '<div>\n<p>x</p>\n</div>\n'],
  ['unclosed', '<details>\n<summary>s', '<details>\n<summary>s</summary>\n</details>\n'],
  // 5a. Rows are in a `<tbody>`.
  [
    'table body',
    '<table><tr><td>x</td></tr></table>',
    '<table>\n<tbody>\n<tr>\n<td>x</td>\n</tr>\n</tbody>\n</table>\n',
  ],
  [
    'table body',
    '<table><thead><tr><th>h</th></tr></thead><td>x</td></table>',
    '<table>\n<thead>\n<tr>\n<th>h</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>x</td>\n</tr>\n</tbody>\n</table>\n',
  ],
  [
    'table body',
    '<table>  \n<tr><td>x</td></tr>\n</table>',
    '<table>\n<tbody>\n<tr>\n<td>x</td>\n</tr>\n</tbody>\n</table>\n',
  ],
  [
    'table body',
    '<table><tr><td>a</td></tr><table><tr><td>b</td></tr></table>',
    '<table>\n<tbody>\n<tr>\n<td>a</td>\n</tr>\n</tbody>\n</table>\n<table>\n<tbody>\n<tr>\n<td>b</td>\n</tr>\n</tbody>\n</table>\n',
  ],
  // 5b. A table's parts outside a table are removed, what they hold staying.
  ['outside a table', '<div><tr><td>x</td></tr></div>', '<div>x</div>\n'],
  ['outside a table', '<div><caption>c</caption></div>', '<div>c</div>\n'],
  ['outside a table', 'a <td>b</td>', '<p>a b</p>\n'],
  ['outside a table', '<p align="center">a<td>b</p>', '<p align="center">ab</p>\n'],
  // 5c. What a browser would move out of a table shows the HTML block that opened it as written.
  [
    'moved out of a table',
    '<table>hello<tr><td>x</td></tr></table>',
    '<p>&lt;table&gt;hello&lt;tr&gt;&lt;td&gt;x&lt;/td&gt;&lt;/tr&gt;&lt;/table&gt;</p>\n',
  ],
  [
    'moved out of a table',
    '<table><div>x</div></table>',
    '<p>&lt;table&gt;&lt;div&gt;x&lt;/div&gt;&lt;/table&gt;</p>\n',
  ],
  [
    'moved out of a table',
    '<table><tr><span>x</span></tr></table>',
    '<p>&lt;table&gt;&lt;tr&gt;&lt;span&gt;x&lt;/span&gt;&lt;/tr&gt;&lt;/table&gt;</p>\n',
  ],
  [
    'moved out of a table',
    '<table>\n\nSome text\n\n</table>',
    '<p>&lt;table&gt;</p>\n<p>Some text</p>\n',
  ],
  [
    'moved out of a table',
    '<div>\n<table>\n<tr>\n\n- a\n\n</table>\n</div>',
    '<p>&lt;div&gt;\n&lt;table&gt;\n&lt;tr&gt;</p>\n<ul>\n<li>a</li>\n</ul>\n',
  ],
  [
    'moved out of a table',
    '<table>\n\n<tr>\n\nstray\n\n</table>',
    '<p>&lt;table&gt;</p>\n<p>stray</p>\n',
  ],
  [
    'moved out of a table',
    '<table><tr><td>\n\n<table><tr><td>\n\n</td></tr>x</table>\n\n</td></tr>y</table>',
    '<p>&lt;table&gt;&lt;tr&gt;&lt;td&gt;</p>\n<p>&lt;table&gt;&lt;tr&gt;&lt;td&gt;</p>\n<p>x</p>\n<p>y</p>\n',
  ],
  // 6. `<li>`, `<dt>` and `<dd>` outside a list close as a browser closes them.
  ['list items', '<div><li>a<li>b</div>', '<div>\n<li>a</li>\n<li>b</li>\n</div>\n'],
  ['list items', '<div><dd>a<dt>b</div>', '<div>\n<dd>a</dd>\n<dt>b</dt>\n</div>\n'],
  ['list items', 'a <li>b</li>', '<p>a b</p>\n'],
  // …through a `<div>` or a `<p>`, not through another block, such as a `<details>` or its
  // `<summary>`…
  [
    'list items',
    '<div><li>a<details><li>b</details></div>',
    '<div>\n<li>a\n<details>\n<li>b</li>\n</details>\n</li>\n</div>\n',
  ],
  [
    'list items',
    '<div><dt>a<details><summary><dd>b</summary></details></div>',
    '<div>\n<dt>a\n<details>\n<summary>\n<dd>b</dd>\n</summary>\n</details>\n</dt>\n</div>\n',
  ],
  // …and never the list item of Markdown's they're in.
  ['list items', '- <li>a\n- b', '<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n'],
  // 7. `<code>` holds its source: a tag in it closes nothing.
  [
    'code',
    '<details>\n\nExample: <code></details></code>\n\nMore\n\n</details>',
    '<details>\n<p>Example: <code>&lt;/details&gt;</code></p>\n<p>More</p>\n</details>\n',
  ],
  // 8. `<pre>` keeps its spaces, but not the line breaks it starts with: a browser drops the first,
  // and React writes none for it to drop.
  ['pre', '<pre>\nline 1\n  line 2\n</pre>', '<pre>line 1\n  line 2\n</pre>\n'],
  ['pre', '<pre>\n\nx</pre>', '<pre>x</pre>\n'],
  ['pre', '<pre>\n</div>\nline 1\n</pre>', '<pre>line 1\n</pre>\n'],
  ['pre', '<pre>\n<tr>\nline 1\n</pre>', '<pre>line 1\n</pre>\n'],
  ['pre', '<pre>&#13;line 1</pre>', '<pre>line 1</pre>\n'],
  ['pre', '<pre><a href="#x"></a>\nhello</pre>', '<pre><span data-local="#x"></span>hello</pre>\n'],
  // …or in a link, which may render as its content.
  ['pre', '<pre><a href="#x">\nhello</a></pre>', '<pre><span data-local="#x">hello</span></pre>\n'],
  // …and a NUL is U+FFFD, as GitHub reads it: a browser's parser would drop it.
  ['NUL', '<div>\u0000</div>', '<div>\uFFFD</div>\n'],
  // 9. What a browser reads as text or as another document shows as written, to its closing tag.
  [
    'as written',
    '<template>\n\n![a](https://e.test/i)\n\n</template>\n\nAfter',
    '<p>&lt;template&gt;</p>\n<p>![a](https://e.test/i)</p>\n<p>&lt;/template&gt;</p>\n<p>After</p>\n',
  ],
  [
    'as written',
    'A **<script>** <img src="https://e.test/i"> </script>ok',
    '<p>A **&lt;script&gt;** &lt;img src=&quot;https://e.test/i&quot;&gt; &lt;/script&gt;ok</p>\n',
  ],
  // …nested, where what it holds is markup…
  [
    'as written',
    '<template><template></template><img src="https://e.test/p"></template>',
    '<p>&lt;template&gt;&lt;template&gt;&lt;/template&gt;&lt;img src=&quot;https://e.test/p&quot;&gt;&lt;/template&gt;</p>\n',
  ],
  [
    'as written',
    '<svg><svg></svg><img src="https://e.test/p"></svg>',
    '<p>&lt;svg&gt;&lt;svg&gt;&lt;/svg&gt;&lt;img src=&quot;https://e.test/p&quot;&gt;&lt;/svg&gt;</p>\n',
  ],
  [
    'as written',
    '<template>\n\n<template>\n\n</template>\n\n![x](https://e.test/p)\n\n</template>\n\nAfter',
    '<p>&lt;template&gt;</p>\n<p>&lt;template&gt;</p>\n<p>&lt;/template&gt;</p>\n<p>![x](https://e.test/p)</p>\n<p>&lt;/template&gt;</p>\n<p>After</p>\n',
  ],
  // …and alone, where it closes itself.
  ['as written', '<svg/>\n\n# Next', '<p>&lt;svg/&gt;</p>\n<h1>Next</h1>\n'],
  ['as written', '<math/>\n\n# Next', '<p>&lt;math/&gt;</p>\n<h1>Next</h1>\n'],
  // What follows its closing tag draws.
  [
    'as written',
    '<template>\n\n</template><b>hello</b>',
    '<p>&lt;template&gt;</p>\n<p>&lt;/template&gt;<strong>hello</strong></p>\n',
  ],
  // A comment in one whose content is markup hides the closing tags in it. GitHub removes the
  // template: `<div></div>`.
  [
    'as written',
    '<div><template><!--\n\n</template>\n\n-->\n\n<img src="https://e.test/p">\n\n</template></div>',
    '<div>&lt;template&gt;&lt;!--\n<p>&lt;/template&gt;</p>\n<p>--&gt;</p>\n<p>&lt;img src=&quot;https://e.test/p&quot;&gt;</p>\n&lt;/template&gt;</div>\n',
  ],
  // A comment left open holds what follows to its `-->`, across blocks: nothing in it draws.
  ['comment', '<div>\n<!-- a\n\n**b**\n\n-->\n</div>', '<div></div>\n'],
  ['comment', '<!-- <img src="https://e.test/p">\n\n', ''],
  ['comment', '<!-- unclosed at line start\n\nNext paragraph.', ''],
  // …but in a paragraph, a `<!--` is a comment only with its `-->` in the paragraph, as CommonMark
  // has it: else it's text, and what follows draws. GitHub's output.
  [
    'comment',
    'abc <!-- <img src="https://e.test/p.png">\n\n-->',
    '<p>abc &lt;!-- <img src="https://e.test/p.png" alt="" /></p>\n<p>--&gt;</p>\n',
  ],
  [
    'comment',
    'Type <!-- to start an HTML comment.\n\nNext paragraph.\n\nLast one.',
    '<p>Type &lt;!-- to start an HTML comment.</p>\n<p>Next paragraph.</p>\n<p>Last one.</p>\n',
  ],
  // 10. An HTML block holds no Markdown, as on GitHub.
  ['no Markdown', '<div>\n**bold** and *em*\n</div>', '<div>**bold** and *em*</div>\n'],
  // 11. Tags nest 32 deep, the deeper ones as written, also around Markdown's quotes and emphasis
  // nested as deep as they go.
  [
    'nesting',
    `${'<div>\n\n'.repeat(33)}${'> '.repeat(31)}${'*a '.repeat(32)}x${' a*'.repeat(32)}`,
    `${'<div>\n'.repeat(31)}<div>&lt;div&gt;\n${'<blockquote>\n'.repeat(31)}<p>${'<em>a '.repeat(32)}x${' a</em>'.repeat(32)}</p>\n${'</blockquote>\n'.repeat(31)}${'</div>\n'.repeat(32)}`,
  ],
];
