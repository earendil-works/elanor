import type {ReactNode} from 'react';
import {expect, onTestFinished, test} from 'vitest';
import {page} from 'vitest/browser';

import {ButtonLink} from '../src/button/button-link.tsx';
import {Button} from '../src/button/button.tsx';
import {Card} from '../src/card/card.tsx';
import * as Checkbox from '../src/checkbox/index.ts';
import * as Dropdown from '../src/dropdown/index.ts';
import * as SearchableDropdown from '../src/dropdown/searchable-dropdown/index.ts';
import * as Field from '../src/field/index.ts';
import {Input} from '../src/input/input.tsx';
import * as Menu from '../src/menu/index.ts';
import * as Modal from '../src/modal/index.ts';
import {Search} from '../src/search/search.tsx';
import * as Switch from '../src/switch/index.ts';
import * as Tabs from '../src/tabs/index.ts';
import {render} from './render.tsx';

const dropdownParts = [
  'data-dropdown-trigger',
  'data-dropdown-popup',
  'data-dropdown-list',
  'data-dropdown-group',
  'data-dropdown-group-label',
  'data-dropdown-item',
  'data-dropdown-item-indicator',
];

test.each<{
  readonly component: string;
  /** Starts every marker of the component. */
  readonly prefix: string;
  readonly node: ReactNode;
  /** In document order. */
  readonly markers: readonly string[];
}>([
  {
    component: 'Button and ButtonLink',
    prefix: 'data-button',
    node: (
      <>
        <Button>Save</Button>
        <ButtonLink href="#">Docs</ButtonLink>
      </>
    ),
    markers: ['data-button', 'data-button'],
  },
  {
    component: 'Card, without props for its parts',
    prefix: 'data-card',
    node: <Card label="Members" value="12" description="2 invited" />,
    markers: ['data-card', 'data-card-label', 'data-card-value', 'data-card-description'],
  },
  {
    component: 'Dropdown',
    prefix: 'data-dropdown',
    node: (
      <Dropdown.Root open defaultValue="active">
        <Dropdown.Trigger>Status</Dropdown.Trigger>
        <Dropdown.Portal>
          <Dropdown.Positioner>
            <Dropdown.Popup>
              <Dropdown.List>
                <Dropdown.Group>
                  <Dropdown.GroupLabel>Members</Dropdown.GroupLabel>
                  <Dropdown.Item value="active">
                    Active
                    <Dropdown.ItemIndicator />
                  </Dropdown.Item>
                </Dropdown.Group>
              </Dropdown.List>
            </Dropdown.Popup>
          </Dropdown.Positioner>
        </Dropdown.Portal>
      </Dropdown.Root>
    ),
    markers: dropdownParts,
  },
  {
    component: 'SearchableDropdown, which takes the same styles',
    prefix: 'data-dropdown',
    node: (
      <SearchableDropdown.Root open defaultValue="active">
        <SearchableDropdown.Trigger>Status</SearchableDropdown.Trigger>
        <SearchableDropdown.Portal>
          <SearchableDropdown.Positioner>
            <SearchableDropdown.Popup>
              <SearchableDropdown.List>
                <SearchableDropdown.Group>
                  <SearchableDropdown.GroupLabel>Members</SearchableDropdown.GroupLabel>
                  <SearchableDropdown.Item value="active">
                    Active
                    <SearchableDropdown.ItemIndicator />
                  </SearchableDropdown.Item>
                </SearchableDropdown.Group>
              </SearchableDropdown.List>
            </SearchableDropdown.Popup>
          </SearchableDropdown.Positioner>
        </SearchableDropdown.Portal>
      </SearchableDropdown.Root>
    ),
    markers: dropdownParts,
  },
  {
    component: 'Menu',
    prefix: 'data-menu',
    node: (
      <Menu.Root open>
        <Menu.Trigger>File</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item>Rename</Menu.Item>
              <Menu.Separator />
              <Menu.LinkItem href="#">Help</Menu.LinkItem>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ),
    markers: ['data-menu-popup', 'data-menu-item', 'data-menu-separator', 'data-menu-item'],
  },
  {
    component: 'Modal',
    prefix: 'data-modal',
    node: (
      <Modal.Root open>
        <Modal.Portal>
          <Modal.Backdrop />
          <Modal.Viewport>
            <Modal.Popup>
              <Modal.Title>Rename</Modal.Title>
              <Modal.Body>Pick a name.</Modal.Body>
              <Modal.Actions>
                <Modal.Close>Cancel</Modal.Close>
              </Modal.Actions>
            </Modal.Popup>
          </Modal.Viewport>
        </Modal.Portal>
      </Modal.Root>
    ),
    markers: [
      'data-modal-backdrop',
      'data-modal-viewport',
      'data-modal-popup',
      'data-modal-title',
      'data-modal-body',
      'data-modal-actions',
    ],
  },
  {
    component: 'static Modal',
    prefix: 'data-modal',
    node: (
      <Modal.StaticRoot id="rename">
        <Modal.StaticPopup>
          <Modal.StaticTitle>Rename</Modal.StaticTitle>
          <Modal.StaticDescription>Pick a name.</Modal.StaticDescription>
        </Modal.StaticPopup>
      </Modal.StaticRoot>
    ),
    markers: ['data-modal-popup', 'data-modal-title', 'data-modal-description'],
  },
  {
    component: 'Field',
    prefix: 'data-field',
    node: (
      <Field.Root>
        <Field.Label>Name</Field.Label>
        <Input />
        <Field.Description>Shown to your team.</Field.Description>
        <Field.Error match>Enter a name.</Field.Error>
      </Field.Root>
    ),
    markers: ['data-field', 'data-field-label', 'data-field-description', 'data-field-error'],
  },
  {
    component: 'Tabs',
    prefix: 'data-tabs',
    node: (
      <Tabs.Root defaultValue="usage">
        <Tabs.List>
          <Tabs.Tab value="usage">Usage</Tabs.Tab>
          <Tabs.Indicator />
        </Tabs.List>
        <Tabs.Panel value="usage">12 runs</Tabs.Panel>
      </Tabs.Root>
    ),
    markers: ['data-tabs-list', 'data-tabs-tab', 'data-tabs-indicator', 'data-tabs-panel'],
  },
])('marks the parts of $component', async ({prefix, node, markers}) => {
  render(node);
  await expect
    .poll(() =>
      [...document.body.querySelectorAll('*')].flatMap((element) =>
        element.getAttributeNames().filter((name) => name.startsWith(prefix)),
      ),
    )
    .toEqual(markers);
});

test('restyles one component through its markers, without others that share its token', async () => {
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = `
    [data-input] { border-radius: 9px; }
    [data-search] { border-radius: 99px; }
    [data-checkbox][data-checked] [data-checkbox-indicator] { color: rgb(1, 2, 3); }
    [data-switch][data-checked] [data-switch-thumb] { background: rgb(4, 5, 6); }
  `;
  onTestFinished(() => style.remove());
  render(
    <>
      <Button>Save</Button>
      <Input aria-label="Name" />
      <Search aria-label="Find" />
      <Checkbox.Root aria-label="Keep" defaultChecked>
        <Checkbox.Indicator />
      </Checkbox.Root>
      <Switch.Root aria-label="Alerts" defaultChecked>
        <Switch.Thumb />
      </Switch.Root>
    </>,
  );
  const search = page.getByRole('searchbox');
  await expect.element(search).toBeVisible();
  const styleOf = (element: Element | null) => getComputedStyle(element!);
  expect({
    button: styleOf(page.getByRole('button').element()).borderRadius,
    input: styleOf(page.getByRole('textbox').element()).borderRadius,
    search: styleOf(search.element().parentElement).borderRadius,
    check: styleOf(page.getByRole('checkbox').element().firstElementChild).color,
    thumb: styleOf(page.getByRole('switch').element().firstElementChild).backgroundColor,
  }).toEqual({
    button: '3px',
    input: '9px',
    search: '99px',
    check: 'rgb(1, 2, 3)',
    thumb: 'rgb(4, 5, 6)',
  });
});
