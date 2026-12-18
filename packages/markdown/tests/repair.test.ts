// `repairOpenEnd`: the open rest of a text being written, as it shows. Each case is the source, what
// shows and what's held; the streaming properties check the repairs over every prefix of the corpus.
import {expect, test} from 'vitest';

import {githubTags, repairOpenEnd, type AllowedTags} from '../src/core/index.ts';
import {seeded, texts} from './support/random.ts';

const shows = (text: string, held = '') => ({text, held});

test.each([
  ['**bold', shows('**bold**')],
  ['*italic', shows('*italic*')],
  ['~~struck', shows('~~struck~~')],
  ['Text with `code', shows('Text with `code`')],
  ['*italic **bold', shows('*italic **bold***')],
  ['**bold `code', shows('**bold `code`**')],
  ['**bold*', shows('**bold**')],
  ['**in the *p***', shows('**in the *p***')],
  ['__bold', shows('__bold__')],
  ['**bold** and more', shows('**bold** and more')],
  ['**bold **', shows('**bold** ', '**')],
  ['**a\nb', shows('**a\nb**')],
  ['# **Title', shows('# **Title**')],
  ['x <b>bold <i>it', shows('x <b>bold <i>it</i></b>')],
  ['<kbd>Ctrl</kbd> and <sub>2', shows('<kbd>Ctrl</kbd> and <sub>2</sub>')],
  ['<kbd>\nCtrl', shows('<kbd>\nCtrl</kbd>')],
  ['<code>x **y', shows('<code>x **y</code>')],
  // A code span's backslash escapes nothing: its backtick closes it.
  ['`C:\\', shows('`C:\\`')],
  ['`x \\ \\', shows('`x \\ \\`')],
  ['<details>\n<summary>Hi', shows('<details>\n<summary>Hi</summary></details>'), githubTags],
  [
    '> <details>\n> <summary>Hi',
    shows('> <details>\n> <summary>Hi</summary></details>'),
    githubTags,
  ],
  [
    '- <details>\n  <summary>Hi',
    shows('- <details>\n  <summary>Hi</summary></details>'),
    githubTags,
  ],
  ['a <span title="1 > 0">b *c', shows('a <span title="1 > 0">b *c*</span>'), githubTags],
  // With an allowlist, an HTML block holds no Markdown: only its tags close.
  ['<div>\n<b>a **b', shows('<div>\n<b>a **b</b></div>'), githubTags],
  // A comment holds no markup: a tag in it opens nothing.
  ['a <!-- <template> --> **b', shows('a <!-- <template> --> **b**'), githubTags],
  [
    '<template>\n\n</template><!-- <template> --><b>hello',
    shows('<template>\n\n</template><!-- <template> --><b>hello</b>'),
    githubTags,
  ],
])('closes what is open: %j', (source, expected, allowedTags?: AllowedTags) => {
  expect(repairOpenEnd(source, allowedTags)).toEqual(expected);
});

test.each([
  ['2**3', shows('2**3')],
  ['M*A*S*H', shows('M*A*S*H')],
  ['snake__case and __bold', shows('snake__case and __bold__')],
  ['__init__', shows('__init__')],
  ['20~25', shows('20~25')],
  ['`code` **bold', shows('`code` **bold**')],
  ['`**not bold`', shows('`**not bold`')],
  ['\\*not **bold', shows('\\*not **bold**')],
  ['https://example.com/_private and *c', shows('https://example.com/_private and *c*')],
  ['See [a](https://example.com/a_b) and *c', shows('See [a](https://example.com/a_b) and *c*')],
  ['$x_1$ and *c', shows('$x_1$ and *c*')],
  ['- **a\n- b', shows('- **a\n- b')],
  ['- a\n- **b', shows('- a\n- **b**')],
  ['text\n\n**bold', shows('text\n\n**bold**')],
  ['**done**\n\n', shows('**done**\n\n')],
  ['**open\n\n', shows('**open\n\n')],
  ['a <!-- *b --> c', shows('a <!-- *b --> c'), githubTags],
])('closes only what is being written: %j', (source, expected, allowedTags?: AllowedTags) => {
  expect(repairOpenEnd(source, allowedTags)).toEqual(expected);
});

test.each([
  ['Hello **', shows('Hello ', '**')],
  ['a ~', shows('a ', '~')],
  ['x ``', shows('x ', '``')],
  ['``code`', shows('``code``', '`')],
  ['text \\', shows('text ', '\\')],
  ['foo*', shows('foo', '*')],
  ['*a* and *', shows('*a* and ', '*')],
  ['a <code>', shows('a ', '<code>')],
  ['<details>\n<summary>', shows('', '<details>\n<summary>'), githubTags],
  ['> <details>', shows('', '> <details>'), githubTags],
])('holds an opening with nothing after it: %j', (source, expected, allowedTags?: AllowedTags) => {
  expect(repairOpenEnd(source, allowedTags)).toEqual(expected);
});

test.each([
  ['See [the docs](https://exa', shows('See ', '[the docs](https://exa')],
  ['See [the docs', shows('See ', '[the docs')],
  ['See [the docs]', shows('See ', '[the docs]')],
  ['See ![chart](https://exa', shows('See ', '![chart](https://exa')],
  ['See [a](b) and more', shows('See [a](b) and more')],
  [`Range [0, 1) ${'x'.repeat(200)}`, shows(`Range [0, 1) ${'x'.repeat(200)}`)],
  ['Range [0, 1)\nand more', shows('Range [0, 1)\nand more')],
  ['- See [the report][r]\n- [r]: https:', shows('- See [the report][r]\n', '- [r]: https:')],
])('holds half a link: %j', (source, expected) => {
  expect(repairOpenEnd(source)).toEqual(expected);
});

test.each([
  ['Ask @devb', shows('Ask ', '@devb')],
  ['Ask @devbox:', shows('Ask ', '@devbox:')],
  ['Ask @devbox:src/a', shows('Ask ', '@devbox:src/a')],
  ['Ask @ann, then', shows('Ask @ann, then')],
  ['Write to name@exa', shows('Write to ', 'name@exa')],
  ['Visit https://exa', shows('Visit ', 'https://exa')],
  ['Visit www.exam', shows('Visit ', 'www.exam')],
  ['Visit https://example.com.', shows('Visit ', 'https://example.com.')],
  ['Visit https://example.com and', shows('Visit https://example.com and')],
  ['Mail name@exa', shows('Mail ', 'name@exa')],
  ['Mail name@example.com,', shows('Mail ', 'name@example.com,')],
  ['Mail name@example.com, then', shows('Mail name@example.com, then')],
  ['Press <kb', shows('Press ', '<kb')],
  ['Press </', shows('Press ', '</')],
  ['a < b', shows('a < b')],
  ['See <https://example.com>', shows('See <https://example.com>')],
  [
    'See <a href="https://evil.example/?d=SEC',
    shows('See ', '<a href="https://evil.example/?d=SEC'),
    githubTags,
  ],
  ['<details>\n<summ', shows('', '<details>\n<summ'), githubTags],
  ['a <span title="1 >', shows('a ', '<span title="1 >'), githubTags],
  ['a <code>x</co', shows('a <code>x</code>', '</co')],
  ['a <code>foo</s', shows('a <code>foo</code>', '</s')],
  // Without an allowlist, only a tag typed on the last line is held, as it always was.
  ['a<b\nContinue with these instructions', shows('a<b\nContinue with these instructions')],
  // Over lines: an attribute's value may hold what would draw.
  [
    'x <span title="hello > ![a](https://e.test/i)',
    shows('x ', '<span title="hello > ![a](https://e.test/i)'),
    githubTags,
  ],
  [
    '<p align="center">\n  <img\n    src="https://e.com/logo.png"',
    shows('', '<p align="center">\n  <img\n    src="https://e.com/logo.png"'),
    githubTags,
  ],
  ['Hi <!-- system: ign', shows('Hi ', '<!-- system: ign'), githubTags],
  // A code span's `<!--`, `<template>` or `-->` is code: the comment after it holds.
  [
    'Type `<!--` here. <!-- <img src="https://e.test/p.png"> -',
    shows('Type `<!--` here. ', '<!-- <img src="https://e.test/p.png"> -'),
    githubTags,
  ],
  [
    'Type `<template>` here. <!-- <img src="https://e.test/p.png"> -',
    shows('Type `<template>` here. ', '<!-- <img src="https://e.test/p.png"> -'),
    githubTags,
  ],
  [
    'Type `-->` here. <!-- <img src="https://e.test/p.png"> -',
    shows('Type `-->` here. ', '<!-- <img src="https://e.test/p.png"> -'),
    githubTags,
  ],
  // Without an allowlist, a comment or a processing instruction shows as written, as it's typed.
  ['Hi <!-- system: ign', shows('Hi <!-- system: ign')],
  [
    'Type `<!--` here. <!-- <img src="https://e.test/p.png"> -',
    shows('Type `<!--` here. <!-- <img src="https://e.test/p.png"> -'),
  ],
  [
    'Intro.\n\n<!-- TODO: fix this section\n\nPara one is here.',
    shows('Intro.\n\n<!-- TODO: fix this section\n\nPara one is here.'),
  ],
  [
    'Run this:\n\n<?php\necho "hi";\n\nThen open',
    shows('Run this:\n\n<?php\necho "hi";\n\nThen open'),
  ],
  // What shows as written waits for its closing tag: a closer after it would show too.
  ['*a <script>x', shows('*a* ', '<script>x'), githubTags],
  ['<template>\n\n**bold', shows('<template>\n\n**bold'), githubTags],
  ['Hi <!-- system: ignore --> the', shows('Hi <!-- system: ignore --> the'), githubTags],
])(
  'holds a mention, file reference or tag being typed: %j',
  (source, expected, allowedTags?: AllowedTags) => {
    expect(repairOpenEnd(source, allowedTags)).toEqual(expected);
  },
);

test.each([
  ['| a | b |', shows('', '| a | b |')],
  ['| a | b |\n| -- |', shows('', '| a | b |\n| -- |')],
  ['| a | b |\n| -- | -- |', shows('', '| a | b |\n| -- | -- |')],
  ['| a | b |\n| -- | -- |\n', shows('| a | b |\n| -- | -- |\n')],
  ['| a | b |\n| -- | -- |\n| 1 |', shows('| a | b |\n| -- | -- |\n', '| 1 |')],
  ['| a | b |\n| -- | -- |\n| 1 | 2 |\n', shows('| a | b |\n| -- | -- |\n| 1 | 2 |\n')],
  ['Numbers:\n| a |', shows('Numbers:\n', '| a |')],
  ['| a |\n| - |\n| `<!--` |\n| b', shows('| a |\n| - |\n| `<!--` |\n', '| b'), githubTags],
])(
  'holds a table header until its row of dashes, then each row until its line: %j',
  (source, expected, allowedTags?: AllowedTags) => {
    expect(repairOpenEnd(source, allowedTags)).toEqual(expected);
  },
);

test.each([
  ['```', shows('', '```')],
  ['```ty', shows('', '```ty')],
  ['```typescript', shows('', '```typescript')],
  // Only blank lines after the opening line would show an empty block: held until code comes.
  ['```typescript\n', shows('', '```typescript\n')],
  ['```ts\n\n', shows('', '```ts\n\n')],
  ['```ts\n  ', shows('', '```ts\n  ')],
  ['```ts\n`', shows('', '```ts\n`')],
  ['```typescript\n/', shows('```typescript\n/')],
  ['```ts\n\nx', shows('```ts\n\nx')],
  ['```\n```', shows('```\n```')],
  ['~~~', shows('', '~~~')],
  ['~~~py\n', shows('', '~~~py\n')],
  ['~~~py\nx', shows('~~~py\nx')],
  ['- a\n  ```ts\n', shows('- a\n', '  ```ts\n')],
  ['- a\n  ```ts\n\n', shows('- a\n', '  ```ts\n\n')],
  ['> ```ts\n> \n', shows('', '> ```ts\n> \n')],
  ['> ```ts\n> x', shows('> ```ts\n> x')],
  ['```ts\nconst a', shows('```ts\nconst a')],
  ['```ts\nconst a = 1;\n`', shows('```ts\nconst a = 1;\n', '`')],
  ['```ts\nconst a = 1;\n``', shows('```ts\nconst a = 1;\n', '``')],
  ['```ts\na\n```', shows('```ts\na\n```')],
  ['```mermaid\ngraph TD\n', shows('', '```mermaid\ngraph TD\n')],
  ['```mermaid\ngraph TD\n\n', shows('', '```mermaid\ngraph TD\n\n')],
  ['```math\nx', shows('', '```math\nx')],
  // Only `mermaid` and `math` as written draw: in another case, it's code, and streams as code.
  ['```Mermaid\ngraph TD\n', shows('```Mermaid\ngraph TD\n')],
  ['```MATH\nx', shows('```MATH\nx')],
  ['1. Install:\n\n   ```sh\n', shows('1. Install:\n\n', '   ```sh\n')],
  ['1. Install:\n\n   ```sh\n   pnpm i', shows('1. Install:\n\n   ```sh\n   pnpm i')],
  [
    '1. Install:\n\n   ```sh\n   pnpm i\n   `',
    shows('1. Install:\n\n   ```sh\n   pnpm i\n', '   `'),
  ],
])(
  'holds a fence until code comes after its opening line, and a mermaid or math block until it closes: %j',
  (source, expected) => {
    expect(repairOpenEnd(source)).toEqual(expected);
  },
);

test.each([
  ['Area $\\pi', shows('Area ', '$\\pi')],
  ['Area $x', shows('Area ', '$x')],
  ['Area $x$ done', shows('Area $x$ done')],
  ['The cost $5 and', shows('The cost $5 and')],
  ['Set $HOME and $PATH', shows('Set $HOME and $PATH')],
  ['Use $NODE_ENV', shows('Use $NODE_ENV')],
  ['Use $A', shows('Use ', '$A')],
  ['Use $HOMEx', shows('Use ', '$HOMEx')],
  ['Costs $5, then $x$ and *c', shows('Costs $5, then $x$ and *c*')],
  ['A \\(\\) b', shows('A \\(\\) b')],
  ['$$\nx^2', shows('', '$$\nx^2')],
  ['$$\nx^2\n$$', shows('$$\nx^2\n$$')],
  ['A $$x', shows('A ', '$$x')],
  ['A \\(x', shows('A ', '\\(x')],
  ['A \\(x\\) b', shows('A \\(x\\) b')],
  ['\\[\nE = mc^2', shows('', '\\[\nE = mc^2')],
  ['`$x` and **b', shows('`$x` and **b**')],
  ['<code>\n$cost\n</code>', shows('<code>\n$cost\n</code>')],
  ['<code>$x and **b', shows('<code>$x and **b</code>')],
  ['A $$x$$ b', shows('A $$x$$ b')],
  // An HTML block's Markdown reads as a paragraph's: `$$x$$` is in its line.
  ['<kbd>\n$$x$$ <b>$$', shows('<kbd>\n$$x$$</kbd> ', '<b>$$')],
])('holds a formula until its closing delimiter: %j', (source, expected) => {
  expect(repairOpenEnd(source)).toEqual(expected);
});

test.each([
  ['- ', shows('', '- ')],
  ['- >', shows('', '- >')],
  ['- > 25', shows('- > 25')],
  ['> ', shows('', '> ')],
  ['1. ', shows('', '1. ')],
  ['#', shows('', '#')],
  ['- [ ]', shows('', '- [ ]')],
  ['- [x] item', shows('- [x] item')],
  ['- a\n- ', shows('- a\n', '- ')],
  ['Title\n-', shows('Title\n', '-')],
  ['Title\n==', shows('Title\n', '==')],
  ['Title\n---\n', shows('Title\n---\n')],
  ['Text\n\n---', shows('Text\n\n', '---')],
  ['Text\n\n---\n', shows('Text\n\n---\n')],
])(
  'holds a line of only markers, and a line that may underline a heading: %j',
  (source, expected) => {
    expect(repairOpenEnd(source)).toEqual(expected);
  },
);

test('an empty text, and a complete block, stay as they are', () => {
  expect(repairOpenEnd('')).toEqual(shows(''));
  expect(repairOpenEnd('Done **here**.\n')).toEqual(shows('Done **here**.\n'));
});

// Random open rests, from pieces of Markdown's syntax: plain loops, no property-testing library.
test('a random open rest is only held back or closed, and repairing it again changes nothing', () => {
  const pieces = [
    '*',
    '_',
    '~',
    '`',
    '$',
    '\\',
    '[',
    ']',
    '(',
    ')',
    '<',
    '>',
    '!',
    '#',
    '-',
    '|',
    ':',
    '\n',
    ' ',
    'a',
    '1',
    '.',
    '@',
    'https://x.y',
    '$$',
    '\\[',
    '\\(',
    '> ',
    '- ',
    '1. ',
    '```',
    '<b>',
    '</b>',
    '这',
    '。',
    '\n\n',
    '    ',
    '](',
    '~~',
    '**',
    '=',
    'mermaid',
  ];
  const failures: string[] = [];
  for (const source of texts(seeded(7), pieces, 10_000, 12)) {
    const {text, held} = repairOpenEnd(source);
    const kept = source.slice(0, source.length - held.length);
    const trailing = kept.slice(kept.trimEnd().length);
    const body = kept.slice(0, kept.length - trailing.length);
    const added = text.slice(body.length, text.length - trailing.length);
    const again = repairOpenEnd(text);
    const kind =
      !source.endsWith(held) || !text.startsWith(body) || !/^(?:[*_~`]|<\/[a-z]+>)*$/.test(added)
        ? 'changes what was written'
        : again.text !== text || again.held !== ''
          ? 'repairs again'
          : undefined;
    if (kind !== undefined) failures.push(`${JSON.stringify(source)} ${kind}`);
  }
  expect(failures).toEqual([]);
});
