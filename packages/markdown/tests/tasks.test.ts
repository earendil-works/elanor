// A task item's `index` counts the text's task items, across lists, which HTML doesn't show.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import type {BlockNode, ListItemTask} from '../src/core/index.ts';

function tasks(nodes: readonly BlockNode[]): (ListItemTask | null)[] {
  return nodes.flatMap((node) => {
    if (node.type !== 'list') return [];
    return node.children.flatMap((item) => [item.task, ...tasks(item.children)]);
  });
}

// Pending: `parse`.
test.fails('task items are numbered across the text, nested ones in order', () => {
  const nodes = parse('- [ ] a\n  - [x] b\n- c\n\nText\n\n- [x] d\n', {breaks: false});
  expect(tasks(nodes)).toEqual([
    {checked: false, index: 0},
    {checked: true, index: 1},
    null,
    {checked: true, index: 2},
  ]);
});
