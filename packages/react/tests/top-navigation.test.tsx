import {renderToString} from 'react-dom/server';
import {expect, onTestFinished, test} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import * as TopNavigation from '../src/top-navigation/index.ts';
import {createTopNavigationMenu} from '../src/top-navigation/top-navigation-menu.behavior.ts';
import {render, renderHtml} from './render.tsx';

/** A menu with a Docs item that slides to the docs panel, which opens with `defaultPanel`. */
function ReactMenu({defaultPanel}: {readonly defaultPanel: string}) {
  return (
    <TopNavigation.Menu defaultPanel={defaultPanel}>
      <TopNavigation.MenuTrigger aria-label="Navigation menu" />
      <TopNavigation.MenuPopup aria-label="Navigation menu">
        <nav aria-label="Main">
          <TopNavigation.MenuPanel panel="main">
            <TopNavigation.MenuList>
              <TopNavigation.MenuItem>
                <TopNavigation.MenuPanelTrigger panel="docs">Docs</TopNavigation.MenuPanelTrigger>
              </TopNavigation.MenuItem>
            </TopNavigation.MenuList>
          </TopNavigation.MenuPanel>
          <TopNavigation.MenuPanel panel="docs" parent="main" backLabel="Main menu">
            <TopNavigation.MenuList>
              <TopNavigation.MenuItem>
                <TopNavigation.MenuLink href="#introduction">Introduction</TopNavigation.MenuLink>
              </TopNavigation.MenuItem>
            </TopNavigation.MenuList>
          </TopNavigation.MenuPanel>
        </nav>
      </TopNavigation.MenuPopup>
    </TopNavigation.Menu>
  );
}

function renderStaticMenu(defaultPanel: string) {
  const container = renderHtml(
    renderToString(
      <TopNavigation.StaticMenu defaultPanel={defaultPanel}>
        <TopNavigation.StaticMenuTrigger aria-label="Navigation menu" />
        <TopNavigation.StaticMenuPopup aria-label="Navigation menu">
          <nav aria-label="Main">
            <TopNavigation.StaticMenuPanel panel="main">
              <TopNavigation.MenuList>
                <TopNavigation.MenuItem>
                  <TopNavigation.StaticMenuPanelTrigger panel="docs">
                    Docs
                  </TopNavigation.StaticMenuPanelTrigger>
                </TopNavigation.MenuItem>
              </TopNavigation.MenuList>
            </TopNavigation.StaticMenuPanel>
            <TopNavigation.StaticMenuPanel panel="docs" parent="main" backLabel="Main menu">
              <TopNavigation.MenuList>
                <TopNavigation.MenuItem>
                  <TopNavigation.StaticMenuLink href="#introduction">
                    Introduction
                  </TopNavigation.StaticMenuLink>
                </TopNavigation.MenuItem>
              </TopNavigation.MenuList>
            </TopNavigation.StaticMenuPanel>
          </nav>
        </TopNavigation.StaticMenuPopup>
      </TopNavigation.StaticMenu>,
    ),
  );
  const popup = container.querySelector<HTMLElement>('[data-elanor~="top-navigation-menu"]');
  if (!popup) throw new Error('No menu.');
  onTestFinished(createTopNavigationMenu(popup).destroy);
}

test.each<{readonly kind: 'React' | 'static'; readonly defaultPanel: string}>([
  {kind: 'React', defaultPanel: 'main'},
  {kind: 'React', defaultPanel: 'docs'},
  {kind: 'static', defaultPanel: 'main'},
  {kind: 'static', defaultPanel: 'docs'},
])(
  'a $kind menu opening on the $defaultPanel panel focuses Docs when going back from the docs panel',
  async ({kind, defaultPanel}) => {
    if (kind === 'React') render(<ReactMenu defaultPanel={defaultPanel} />);
    else renderStaticMenu(defaultPanel);
    await userEvent.click(page.getByRole('button', {name: 'Navigation menu'}));
    const back = page.getByRole('button', {name: 'Main menu'});
    if (defaultPanel === 'main') {
      await userEvent.click(page.getByRole('button', {name: 'Docs'}));
      await expect.element(back).toHaveFocus();
    }
    await userEvent.click(back);
    await expect.element(page.getByRole('button', {name: 'Docs'})).toHaveFocus();
  },
);
