// A task item's `index` counts the whole text's task items, across lists, which HTML doesn't show.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import {taskItems} from './support/tasks.ts';

// Pending: `parse`.
test.fails('task items are numbered across the text, nested ones in order', () => {
  const nodes = parse('- [ ] a\n  - [x] b\n- c\n\nText\n\n- [x] d\n', {
    breaks: false,
    taskOffset: 0,
  });
  expect(taskItems(nodes)).toEqual([
    {checked: false, index: 0},
    {checked: true, index: 1},
    null,
    {checked: true, index: 2},
  ]);
});

// Pending: `parse`.
test.fails('a block parsed alone numbers its task items from the task offset', () => {
  const nodes = parse('- [x] d\n- [ ] e\n', {breaks: false, taskOffset: 2});
  expect(taskItems(nodes)).toEqual([
    {checked: true, index: 2},
    {checked: false, index: 3},
  ]);
});
