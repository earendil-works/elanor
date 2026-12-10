import {renderToString} from 'react-dom/server';
import {expect, test} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import * as FileTree from '../src/file-tree/index.ts';
import type {FileTreeItemState, FileTreeNode, FileTreeRootProps} from '../src/index.ts';
import {render, renderHtml} from './render.tsx';

const items: FileTreeNode[] = [
  {
    id: 'docs',
    name: 'docs',
    children: [
      {id: 'docs/guide.md', name: 'guide.md'},
      {id: 'docs/readme.md', name: 'readme.md'},
    ],
  },
  {id: 'src', name: 'src', children: [{id: 'src/index.ts', name: 'index.ts'}]},
  {id: 'README.md', name: 'README.md'},
  {id: 'package.json', name: 'package.json'},
];

const renderItem = ({node}: FileTreeItemState) => (
  <FileTree.Item>
    <FileTree.ItemIcon />
    <FileTree.ItemLabel>{node.name}</FileTree.ItemLabel>
  </FileTree.Item>
);

function Tree(props: Omit<FileTreeRootProps, 'items' | 'children'>) {
  return (
    <FileTree.Root aria-label="Files" items={items} {...props}>
      {renderItem}
    </FileTree.Root>
  );
}

const row = (name: string) => page.getByRole('treeitem', {name, exact: true});

test('moves the focus with the arrow keys, Home, End and type-ahead, and opens and closes folders', async () => {
  render(<Tree />);
  await userEvent.tab();
  await expect.element(row('docs')).toHaveFocus();
  for (const {keys, focus, docsOpen} of [
    {keys: '{ArrowRight}', focus: 'docs', docsOpen: true},
    {keys: '{ArrowRight}', focus: 'guide.md', docsOpen: true},
    {keys: '{ArrowDown}', focus: 'readme.md', docsOpen: true},
    {keys: '{ArrowLeft}', focus: 'docs', docsOpen: true},
    {keys: '{End}', focus: 'package.json', docsOpen: true},
    {keys: '{ArrowUp}', focus: 'README.md', docsOpen: true},
    {keys: '{Home}', focus: 'docs', docsOpen: true},
    // Repeating a letter goes on to the next name that starts with it.
    {keys: 'rr', focus: 'README.md', docsOpen: true},
    {keys: '{Home}{ArrowLeft}', focus: 'docs', docsOpen: false},
    {keys: '{ArrowDown}', focus: 'src', docsOpen: false},
  ]) {
    await userEvent.keyboard(keys);
    await expect.element(row(focus)).toHaveFocus();
    await expect.element(row('docs')).toHaveAttribute('aria-expanded', String(docsOpen));
  }
});

test('moves the Tab stop to the folder when a folder closes over it', async () => {
  const {rerender} = render(<Tree expanded={['docs']} />);
  await userEvent.click(row('guide.md'));
  await expect.element(row('guide.md')).toHaveAttribute('tabindex', '0');
  rerender(<Tree expanded={[]} />);
  await expect.element(row('guide.md')).not.toBeInTheDocument();
  await expect.element(row('docs')).toHaveAttribute('tabindex', '0');
});

test('opens the current file’s folders and makes it the Tab stop on the server', async () => {
  renderHtml(renderToString(<Tree currentId="docs/readme.md" />));
  await expect.element(row('docs')).toHaveAttribute('aria-expanded', 'true');
  await expect.element(row('readme.md')).toHaveAttribute('aria-current', 'page');
  expect(
    [...document.querySelectorAll('[role="treeitem"][tabindex="0"]')].map(
      (item) => item.textContent,
    ),
  ).toEqual(['readme.md']);
});
