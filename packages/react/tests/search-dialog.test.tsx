import {useState} from 'react';
import {renderToString} from 'react-dom/server';
import {expect, onTestFinished, test, vi} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import * as SearchDialog from '../src/search-dialog/index.ts';
import {createSearchDialog} from '../src/search-dialog/search-dialog.behavior.ts';
import {render, renderHtml} from './render.tsx';

// Only titles, so a result's text is its title in both dialogs.
const pages = [
  {url: '#project', context: '', title: 'Deploy a project', excerpt: ''},
  {url: '#preview', context: '', title: 'Deploy a preview', excerpt: ''},
  {url: '#rollback', context: '', title: 'Roll back a deploy', excerpt: ''},
];

const search = (query: string) =>
  pages.filter((result) => result.title.toLowerCase().includes(query.trim().toLowerCase()));

function ReactSearch() {
  const [query, setQuery] = useState('');
  const results = query.trim() ? search(query) : [];
  return (
    <SearchDialog.Root>
      <SearchDialog.Trigger>Search documentation</SearchDialog.Trigger>
      <SearchDialog.Popup aria-label="Search documentation" value={query} onValueChange={setQuery}>
        <SearchDialog.Form>
          <SearchDialog.Input aria-label="Search" />
        </SearchDialog.Form>
        <SearchDialog.Results>
          <SearchDialog.List aria-label="Results">
            {results.map((result) => (
              <SearchDialog.Result key={result.url} href={result.url}>
                <SearchDialog.ResultTitle>{result.title}</SearchDialog.ResultTitle>
              </SearchDialog.Result>
            ))}
          </SearchDialog.List>
        </SearchDialog.Results>
      </SearchDialog.Popup>
    </SearchDialog.Root>
  );
}

function renderStatic() {
  const container = renderHtml(
    renderToString(
      <SearchDialog.StaticRoot>
        <SearchDialog.StaticTrigger>Search documentation</SearchDialog.StaticTrigger>
        <SearchDialog.StaticPopup aria-label="Search documentation">
          <SearchDialog.StaticInput aria-label="Search" />
          <SearchDialog.StaticResults>
            <SearchDialog.StaticList aria-label="Results" />
          </SearchDialog.StaticResults>
        </SearchDialog.StaticPopup>
      </SearchDialog.StaticRoot>,
    ),
  );
  const dialog = container.querySelector('dialog');
  if (!dialog) throw new Error('No dialog.');
  const behavior = createSearchDialog(dialog, {load: () => Promise.resolve(), search});
  onTestFinished(behavior.destroy);
}

/** The title of the result the field names as selected. */
function selected(): string | undefined {
  const input = document.querySelector('[role="combobox"]');
  const id = input?.getAttribute('aria-activedescendant');
  return (id && document.getElementById(id)?.textContent) || undefined;
}

test.each(['React', 'static'])(
  'a %s search dialog selects the first result, moves with the arrows, opens one in a new tab and follows one',
  async (kind) => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    onTestFinished(() => {
      open.mockRestore();
      history.replaceState(null, '', location.pathname + location.search);
    });
    if (kind === 'React') render(<ReactSearch />);
    else renderStatic();

    await userEvent.click(page.getByRole('button', {name: 'Search documentation'}));
    const dialog = page.getByRole('dialog', {name: 'Search documentation'});
    // At once, so the first results are the query's: typed key by key, results for a part of it
    // could pass the waits below while the search for the rest is still to come.
    await userEvent.fill(dialog.getByRole('combobox', {name: 'Search'}), 'deploy');
    await expect.poll(selected).toBe('Deploy a project');
    for (const {keys, title} of [
      {keys: '{ArrowDown}', title: 'Deploy a preview'},
      {keys: '{ArrowUp}{ArrowUp}', title: 'Roll back a deploy'},
    ]) {
      await userEvent.keyboard(keys);
      await expect.poll(selected).toBe(title);
    }

    await userEvent.keyboard('{ControlOrMeta>}{Enter}{/ControlOrMeta}');
    expect(open.mock.calls.map(([url]) => String(url))).toEqual(['#rollback']);
    await expect.element(dialog).toBeVisible();

    await userEvent.keyboard('{Enter}');
    await expect.element(dialog).not.toBeInTheDocument();
    expect(location.hash).toBe('#rollback');
  },
);
