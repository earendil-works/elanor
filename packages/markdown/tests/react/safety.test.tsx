// The text written to attack a renderer (support/attacks.ts), rendered by React with Elanor's
// components: inert, and every link to a page opens in a new tab that gets neither this page nor its
// address.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, test} from 'vitest';

import {githubTags, type AllowedTags} from '../../src/core/index.ts';
import {Markdown} from '../../src/react/index.ts';
import {attacks, notInert, type InertMarkup, withGithubMarkup} from '../support/attacks.ts';

// What the default components render, and nothing else.
const markup: InertMarkup = {
  tags: new Set(
    'div p h1 h2 h3 h4 h5 h6 blockquote ul ol li pre code em strong del a img br table thead tbody tr th td kbd sub sup u mark small span button svg path'.split(
      ' ',
    ),
  ),
  attributes: (name) =>
    name.startsWith('data-') ||
    name.startsWith('aria-') ||
    'href src alt title class start type dir target rel role scope tabindex loading decoding draggable xmlns width height viewbox fill focusable d'
      .split(' ')
      .includes(name),
};

describe.each<[string, AllowedTags | undefined, InertMarkup]>([
  ['by default', undefined, markup],
  ['with githubTags', githubTags, withGithubMarkup(markup)],
])('%s', (_, allowedTags, markup) => {
  test.each(attacks)('%s', (text) => {
    const output = renderToStaticMarkup(<Markdown text={text} allowedTags={allowedTags} />);
    expect(notInert(output, markup)).toBeNull();
    for (const [link] of output.matchAll(/<a [^>]*>/g)) {
      if (/ href="mailto:/i.test(link)) expect(link).not.toMatch(/ target=/);
      else expect(link).toMatch(/ target="_blank" rel="noreferrer noopener"/);
    }
  });

  test.each(attacks)('every prefix of %s, while it is written', (text) => {
    for (let end = 1; end <= text.length; end++) {
      const output = renderToStaticMarkup(
        <Markdown text={text.slice(0, end)} writing allowedTags={allowedTags} />,
      );
      expect(notInert(output, markup)).toBeNull();
    }
  });
});

test.each([
  '<p><a href="javascript:alert(1)">x</a></p>',
  '<div onclick="alert(1)"></div>',
  '<script>alert(1)</script>',
  '<iframe src="https://example.com"></iframe>',
])('the inertness check catches %s', (output) => {
  expect(notInert(output, markup)).not.toBeNull();
});
