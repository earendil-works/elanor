// Raw HTML with `githubTags`, as the server renders it, parsed by Chromium and hydrated: no
// mismatch React recovers from, and nothing logged. The texts that broke hydration in review, as
// GitHub's READMEs, a model or a person may write them; tests/react/structure.test.tsx checks the
// rules' rows and many more texts with jsdom's parser.
import {act, createElement} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {expect, test, vi} from 'vitest';

import {githubTags} from '../../src/core/index.ts';
import {Markdown} from '../../src/react/index.ts';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

const texts: readonly (readonly [text: string, writing?: true])[] = [
  [
    '<p align="center">\n  <a href="https://x.test"><img src="https://x.test/l.png" alt="L"></a>\n</p>',
  ],
  ['<div align="center">\n  <h1>Title</h1>\n  <p>Tagline</p>\n</div>'],
  ['<details>\n<summary>Log</summary>\n\n```\nerror\n```\n\n</details>'],
  [
    '<table>\n<thead>\n<tr><th>a</th></tr>\n</thead>\n<tbody>\n<tr><td>\n\n**b**\n\n</td></tr>\n</tbody>\n</table>',
  ],
  ['- item\n\n  <details>\n  <summary>More</summary>\n\n  Body.\n\n  </details>'],
  ['<td>x</td>'],
  ['<tr><td>a</td><td>b</td></tr>'],
  ['<table>\n<td>x</td>\n</table>'],
  ['<table>\n<thead>\n<th>a</th>\n</thead>\n</table>'],
  ['<table>\nSome text\n</table>'],
  ['<table><tr><tr><td>x</td></tr></tr></table>'],
  ['<table><tr><td></td><td', true],
  ['<div><tbody></tbody></div>'],
  ['- <li>x</li>'],
  ['<li><li>x</li></li>'],
  ['<ul><li>a<li>b</li></li></ul>'],
  ['<dl><dt>a<dd>b</dd></dt></dl>'],
  ['<ruby>a<rt>b<rp>c</rp></rt></ruby>'],
  ['<a href="https://a.example">a <a href="https://b.example">b</a></a>'],
  ['<a href="https://a.example"><span><a href="https://b.example">b</a></span></a>'],
  ['<h2>a<hr>b</h2>'],
  ['<p>a $$x^2$$ b</p>'],
  ['<p>\n```js\nx\n```\n</p>'],
  ['<details>\n<summary>\n\n| a |\n|-|\n| 1 |\n\n</summary>\n</details>'],
  ['<dl>\n<dt>\n\n- a\n\n</dt>\n</dl>'],
  ['<ul>\n\ntext\n\n</ul>'],
  ['- <details><summary>s</summary>x</details>\n- b'],
  ['<details>\n\n- [ ] a\n- [x] b\n\n</details>'],
  ['A <span>a</span> and <span>b</span> [hi', true],
];

test('the texts that broke hydration in review hydrate in Chromium without a mismatch', async () => {
  const broke: {text: string; recovered: string[]; logged: string[]}[] = [];
  for (const [text, writing = false] of texts) {
    const element = createElement(Markdown, {text, allowedTags: githubTags, writing});
    const page = document.createElement('div');
    page.innerHTML = renderToString(element);
    document.body.append(page);
    const recovered: string[] = [];
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () =>
      hydrateRoot(page, element, {
        onRecoverableError: (error) => recovered.push(String(error)),
      }),
    );
    const errors = logged.mock.calls.map((call) => String(call[0]));
    logged.mockRestore();
    if (recovered.length > 0 || errors.length > 0) broke.push({text, recovered, logged: errors});
    await act(async () => root.unmount());
    page.remove();
  }
  expect(broke).toEqual([]);
});
