// @vitest-environment jsdom
// A browser parses what React renders of raw HTML back as it is, so hydration can't fail: each
// structure row (support/structure.ts), at every prefix while it's written, and a few thousand short
// texts of GitHub's tags, rendered on the server and parsed again by jsdom, whose parser, parse5,
// is the HTML standard's.
import {renderToString} from 'react-dom/server';
import {expect, test} from 'vitest';

import {githubTags} from '../../src/core/index.ts';
import {Markdown} from '../../src/react/index.ts';
import {seeded, texts} from '../support/random.ts';
import {structure} from '../support/structure.ts';

const page = document.implementation.createHTMLDocument('');

const references = new Map([
  ['&amp;', '&'],
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&quot;', '"'],
  ['&#x27;', "'"],
  ['&nbsp;', '\u00A0'],
]);

/** HTML as written by React or by the parser, alike: void tags without `/`, characters as they are. */
const alike = (html: string) =>
  html
    .replaceAll(/<([a-z][\w-]*)([^<>]*?)\/>/g, '<$1$2>')
    .replaceAll(/&(?:amp|lt|gt|quot|#x27|nbsp);/g, (reference) => references.get(reference) ?? '');

/** What a browser makes of what the server renders of `text`, against what the server renders. */
function parsedBack(text: string, writing: boolean) {
  const served = renderToString(
    <Markdown text={text} allowedTags={githubTags} writing={writing} />,
  );
  page.body.innerHTML = served;
  return {text, writing, html: alike(page.body.innerHTML), served: alike(served)};
}

const asServed = ({text, writing, served}: ReturnType<typeof parsedBack>) => ({
  text,
  writing,
  html: served,
});

test.each(structure)('%s: %j, and every prefix while it is written', (_, text) => {
  for (let end = 1; end <= text.length; end++) {
    const parsed = parsedBack(text.slice(0, end), true);
    expect(parsed).toMatchObject(asServed(parsed));
  }
  const parsed = parsedBack(text, false);
  expect(parsed).toMatchObject(asServed(parsed));
});

/** Pieces of a text: GitHub's tags and others, misplaced on purpose, and Markdown's blocks. */
const pieces = [
  ...'div p details summary span b i em code a ul ol li dl dt dd table thead tbody tfoot tr td th caption h1 h2 blockquote ruby rt rp sub sup kbd ins del q abbr figure figcaption picture marquee script'
    .split(' ')
    .flatMap((tag) => [`<${tag}>`, `</${tag}>`]),
  '<a href="https://e.com">',
  '<a name="n">',
  '<img src="https://e.com/i.png" alt="i">',
  '<source srcset="https://e.com/d.png">',
  '<hr>',
  '<br>',
  '<b/>',
  '<!-- c -->',
  'x',
  'some text ',
  '\n',
  '\n\n',
  '- ',
  '1. ',
  '<li>x',
  '> ',
  '**',
  '`',
  '# ',
  '| a |\n|---|\n| b |\n',
  '[l](https://e.com)',
  '![i](https://e.com/i.png)',
];

test('3,000 short texts of misplaced tags, whole and while written', {timeout: 30_000}, () => {
  for (const text of texts(seeded(11), pieces, 3_000, 12)) {
    for (const parsed of [parsedBack(text, false), parsedBack(text.slice(0, -1), true)]) {
      expect(parsed).toMatchObject(asServed(parsed));
    }
  }
});
