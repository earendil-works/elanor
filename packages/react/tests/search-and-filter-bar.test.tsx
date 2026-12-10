import {expect, test} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import * as Drawer from '../src/drawer/index.ts';
import * as SearchAndFilterBar from '../src/search-and-filter-bar/index.ts';
import {render} from './render.tsx';

/** A bar `width` pixels wide, with one filter: a drawer below 24rem, inline from it. */
function Bar({width}: {readonly width: number}) {
  return (
    <div style={{inlineSize: width}}>
      <SearchAndFilterBar.Root role="search" aria-label="Members">
        <SearchAndFilterBar.Search>
          <input type="search" aria-label="Search members" />
        </SearchAndFilterBar.Search>
        <SearchAndFilterBar.Filters>
          <select id="status" aria-label="Status">
            <option>Active</option>
            <option>Invited</option>
          </select>
        </SearchAndFilterBar.Filters>
        <SearchAndFilterBar.FiltersTrigger>Filters</SearchAndFilterBar.FiltersTrigger>
        <SearchAndFilterBar.FiltersDrawer>
          <Drawer.Title>Filters</Drawer.Title>
          <SearchAndFilterBar.FiltersSlot />
        </SearchAndFilterBar.FiltersDrawer>
      </SearchAndFilterBar.Root>
    </div>
  );
}

test('closes the filters drawer when the bar widens, and moves the focus to the inline filter', async () => {
  const {rerender} = render(<Bar width={300} />);
  const drawer = page.getByRole('dialog', {name: 'Filters'});
  const status = page.getByRole('combobox', {name: 'Status'});
  await userEvent.click(page.getByRole('button', {name: 'Filters'}));
  await expect.element(drawer.getByRole('combobox', {name: 'Status'})).toBeVisible();
  // One instance of the filter at a time keeps its id unique.
  expect(document.querySelectorAll('#status')).toHaveLength(1);

  rerender(<Bar width={600} />);
  await expect.element(drawer).not.toBeInTheDocument();
  await expect.element(status).toHaveFocus();
  expect(document.querySelectorAll('#status')).toHaveLength(1);
});
