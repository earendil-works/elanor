import {Dropdown, Stack} from '@earendil-works/elanor-react';

const timezones = [
  'Amsterdam',
  'Auckland',
  'Berlin',
  'Chicago',
  'Denver',
  'Dubai',
  'Hong Kong',
  'Honolulu',
  'Lisbon',
  'London',
  'Los Angeles',
  'Mexico City',
  'Mumbai',
  'New York',
  'Paris',
  'São Paulo',
  'Singapore',
  'Sydney',
  'Tokyo',
  'Vienna',
];

export default function DropdownScrollArrows() {
  return (
    <Dropdown.Root defaultValue="Vienna">
      <Stack gap="small">
        <Dropdown.Label>Time zone</Dropdown.Label>
        <Dropdown.Trigger>
          <Dropdown.Value />
          <Dropdown.Icon />
        </Dropdown.Trigger>
      </Stack>
      <Dropdown.Portal>
        <Dropdown.Positioner>
          <Dropdown.Popup>
            <Dropdown.ScrollUpArrow />
            <Dropdown.List>
              {timezones.map((timezone) => (
                <Dropdown.Item key={timezone} value={timezone}>
                  <Dropdown.ItemText>{timezone}</Dropdown.ItemText>
                  <Dropdown.ItemIndicator />
                </Dropdown.Item>
              ))}
            </Dropdown.List>
            <Dropdown.ScrollDownArrow />
          </Dropdown.Popup>
        </Dropdown.Positioner>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
