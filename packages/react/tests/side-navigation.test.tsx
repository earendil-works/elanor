import {renderToString} from 'react-dom/server';
import {expect, onTestFinished, test, vi} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import {createCollapsible} from '../src/collapsible/collapsible.behavior.ts';
import * as SideNavigation from '../src/side-navigation/index.ts';
import {createSideNavigation} from '../src/side-navigation/side-navigation.behavior.ts';
import {enhance} from '../src/utils/enhance.ts';
import {render, renderHtml} from './render.tsx';

test('a link limits its label to two lines unless the link turns the limit off', async () => {
  render(
    <SideNavigation.Link href="#guides" style={{lineHeight: '20px', paddingBlock: 0}}>
      Guides
      <br />
      Deployments
      <br />
      Rollbacks
    </SideNavigation.Link>,
  );
  const link = page.getByRole('link');
  await expect.element(link).toHaveStyle({height: '40px'});

  link.element().style.setProperty('--side-navigation-label-clamp', 'none');
  await expect.element(link).toHaveStyle({height: '60px'});
});

const sections = [
  {name: 'guides', title: 'Guides', open: true, pages: ['Deploying', 'Rollbacks', 'Domains']},
  {name: 'reference', title: 'Reference', open: false, pages: ['Commands', 'Configuration']},
  {name: 'api', title: 'API', open: true, pages: ['Projects', 'Deployments', 'Teams', 'Tokens']},
];

/** A page's server-rendered navigation, in a scroller 120px tall, with its behaviors. */
function loadPage(current?: string) {
  const container = renderHtml(
    renderToString(
      <div data-scroller="" style={{blockSize: 120, overflowY: 'auto'}}>
        <SideNavigation.StaticRoot aria-label="Documentation" persist="docs">
          <SideNavigation.List>
            {sections.map(({name, title, open, pages}) => (
              <SideNavigation.Item key={name}>
                <SideNavigation.StaticCollapsible defaultOpen={open} persist={name}>
                  <SideNavigation.StaticCollapsibleTrigger>
                    {title}
                  </SideNavigation.StaticCollapsibleTrigger>
                  <SideNavigation.StaticCollapsiblePanel>
                    <SideNavigation.List>
                      {pages.map((link) => (
                        <SideNavigation.Item key={link}>
                          <SideNavigation.Link href={`#${link}`} active={link === current}>
                            {link}
                          </SideNavigation.Link>
                        </SideNavigation.Item>
                      ))}
                    </SideNavigation.List>
                  </SideNavigation.StaticCollapsiblePanel>
                </SideNavigation.StaticCollapsible>
              </SideNavigation.Item>
            ))}
          </SideNavigation.List>
        </SideNavigation.StaticRoot>
      </div>,
    ),
  );
  const behaviors = enhance(
    {'side-navigation': createSideNavigation, collapsible: createCollapsible},
    container,
  );
  const scroller = container.querySelector<HTMLElement>('[data-scroller]');
  if (!scroller) throw new Error('No scroller.');
  return {
    scroller,
    /** Leaves the page, as a client-side router does: destroys the behaviors and the markup. */
    leave() {
      for (const behavior of behaviors) behavior.destroy();
      container.remove();
    },
  };
}

const section = (title: string) => page.getByRole('button', {name: title});

test('restores its sections and scroll position on the next page, keeping the current page’s section open', async () => {
  sessionStorage.clear();
  onTestFinished(() => sessionStorage.clear());
  const first = loadPage();
  onTestFinished(first.leave);
  for (const title of ['Guides', 'Reference', 'API']) await userEvent.click(section(title));
  first.scroller.scrollTop = 30;
  first.leave();

  const next = loadPage('Deploying');
  onTestFinished(next.leave);
  await expect.element(section('Guides')).toHaveAttribute('aria-expanded', 'true');
  await expect.element(section('Reference')).toHaveAttribute('aria-expanded', 'true');
  await expect.element(section('API')).toHaveAttribute('aria-expanded', 'false');
  expect(next.scroller.scrollTop).toBe(30);
});

test('works without session storage, and reports that it can’t keep its state', async () => {
  vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  });
  const reportError = vi.spyOn(window, 'reportError').mockImplementation(() => {});
  onTestFinished(() => {
    vi.restoreAllMocks();
  });

  onTestFinished(loadPage().leave);
  await userEvent.click(section('Reference'));
  await expect.element(section('Reference')).toHaveAttribute('aria-expanded', 'true');
  expect(reportError.mock.calls).toEqual([
    [expect.objectContaining({cause: expect.objectContaining({name: 'SecurityError'})})],
  ]);
});
