import {useState, type ReactNode} from 'react';
import {expect, test} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import * as Dropdown from '../src/dropdown/index.ts';
import {render} from './render.tsx';

const statuses = [
  {value: 'active', label: 'Active'},
  {value: 'expired', label: 'Expired'},
  {value: 'revoked', label: 'Revoked'},
];

/** A status filter's control: the trigger shows the value, or "All" without one. */
function Control() {
  return (
    <Dropdown.Control>
      <Dropdown.Trigger>
        <Dropdown.Value placeholder="All" />
      </Dropdown.Trigger>
      <Dropdown.Clear aria-label="Clear Status filter" />
    </Dropdown.Control>
  );
}

function Controlled() {
  const [value, setValue] = useState<string | null>('expired');
  return (
    <Dropdown.Root items={statuses} value={value} onValueChange={setValue}>
      <Control />
    </Dropdown.Root>
  );
}

test.each<{
  readonly case: string;
  readonly dropdown: ReactNode;
  readonly before: string;
  readonly after: string;
  readonly cleared: boolean;
}>([
  {
    case: 'an uncontrolled value to none',
    dropdown: (
      <Dropdown.Root items={statuses} defaultValue="expired">
        <Control />
      </Dropdown.Root>
    ),
    before: 'Expired',
    after: 'All',
    cleared: true,
  },
  {
    case: 'a controlled value to none',
    dropdown: <Controlled />,
    before: 'Expired',
    after: 'All',
    cleared: true,
  },
  {
    case: 'several values to the clear value',
    dropdown: (
      <Dropdown.Root
        items={statuses}
        multiple
        defaultValue={['expired', 'revoked']}
        clearValue={['active']}
      >
        <Control />
      </Dropdown.Root>
    ),
    before: 'Expired, Revoked',
    after: 'Active',
    cleared: true,
  },
  {
    case: 'nothing when onValueChange cancels',
    dropdown: (
      <Dropdown.Root
        items={statuses}
        defaultValue="expired"
        onValueChange={(_, details) => details.cancel()}
      >
        <Control />
      </Dropdown.Root>
    ),
    before: 'Expired',
    after: 'Expired',
    cleared: false,
  },
])('Clear sets $case', async ({dropdown, before, after, cleared}) => {
  render(dropdown);
  const trigger = page.getByRole('combobox');
  const clear = page.getByRole('button', {name: 'Clear Status filter'});
  await expect.element(trigger).toHaveTextContent(before);
  await userEvent.click(clear);
  await expect.element(trigger).toHaveTextContent(after);
  // Clear shows only while there's something to clear, and gives the focus to the trigger.
  if (cleared) {
    await expect.element(clear).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
  } else {
    await expect.element(clear).toHaveFocus();
  }
});

test.each<{
  readonly case: string;
  readonly values: readonly string[];
  readonly count?: number;
  readonly label?: (count: number) => string;
  /** What shows, hidden from screen readers, and what they read instead. */
  readonly shows: string;
  readonly reads: string;
}>([
  {case: 'nothing for one value', values: ['expired'], shows: '', reads: ''},
  {
    case: 'the values after the first',
    values: ['active', 'expired', 'revoked'],
    shows: '+2',
    reads: 'and 2 more',
  },
  {
    case: 'your count, in your words',
    values: ['active'],
    count: 4,
    label: (count) => `${count} more statuses`,
    shows: '+4',
    reads: '4 more statuses',
  },
])('ValueCount shows $case', async ({values, count, label, shows, reads}) => {
  render(
    <Dropdown.Root items={statuses} multiple defaultValue={values}>
      <Dropdown.Trigger>
        <Dropdown.Value>{(selected: string[]) => selected[0]}</Dropdown.Value>
        <Dropdown.ValueCount count={count} label={label} />
      </Dropdown.Trigger>
    </Dropdown.Root>,
  );
  const trigger = page.getByRole('combobox');
  await expect.element(trigger).toHaveTextContent(`${values[0]}${shows}${reads}`);
  const hidden = trigger.element().querySelectorAll('[aria-hidden="true"]');
  expect([...hidden].map((element) => element.textContent)).toEqual(shows ? [shows] : []);
});

test("Clear's divider is the only line between it and the trigger, and its icon sits centered", async () => {
  await render(<Controlled />);
  const clear = page.getByRole('button', {name: 'Clear Status filter'});
  await expect.element(clear).toBeVisible();
  const button = clear.element();
  const trigger = button.previousElementSibling as HTMLElement;
  const icon = button.querySelector('svg')!;

  // The trigger draws no end border beside the divider.
  expect(getComputedStyle(trigger).borderInlineEndColor).toBe('rgba(0, 0, 0, 0)');

  // As much room before the icon (the divider inside it) as after it (the border inside it).
  const box = button.getBoundingClientRect();
  const iconBox = icon.getBoundingClientRect();
  expect(iconBox.left - box.left).toBe(8);
  expect(box.right - iconBox.right).toBe(8);
});
