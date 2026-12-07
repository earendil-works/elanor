// A table column that wraps, in a page's layout: at least as wide as the text it would fit on a
// line, 24 characters in the first column and 16 in the others, however narrow the table.
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {expect, test} from 'vitest';

import {Markdown} from '../../src/react/index.ts';

test('a wrapping column is at least as wide as its line, in a table narrower than that', () => {
  const page = document.createElement('div');
  page.style.inlineSize = '60px';
  const words = (word: string) => Array.from({length: 8}, () => word).join(' ');
  document.body.append(page);
  const root = createRoot(page);
  flushSync(() => {
    root.render(
      createElement(Markdown, {
        text: `| a | b |\n|-|-|\n| ${words('first')} | ${words('other')} |`,
      }),
    );
  });
  const [first, other] = [...page.querySelectorAll('td')];
  const characters = (count: number, cell: Element | undefined) => {
    const measure = document.createElement('span');
    measure.style.cssText = `display:inline-block;inline-size:${count}ch`;
    cell?.append(measure);
    const width = measure.getBoundingClientRect().width;
    measure.remove();
    return width;
  };
  const width = (cell: Element | undefined) => cell?.getBoundingClientRect().width ?? 0;
  expect(width(first)).toBeGreaterThanOrEqual(characters(24, first));
  expect(width(other)).toBeGreaterThanOrEqual(characters(16, other));
  root.unmount();
  page.remove();
});
