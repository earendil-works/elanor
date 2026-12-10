import {Table} from '@earendil-works/elanor-react';

const releases = [
  {
    version: '2.4.0',
    date: 'March 12, 2025',
    summary: 'Adds keyboard shortcuts to the editor and a compact density for dense data views.',
  },
  {
    version: '2.3.1',
    date: 'February 27, 2025',
    summary: 'Fixes the date picker in right-to-left layouts.',
  },
  {
    version: '2.3.0',
    date: 'February 3, 2025',
    summary: 'Moves billing settings into the organization menu, next to members and groups.',
  },
];

export default function TableColumnWidths() {
  return (
    <Table.Container>
      <Table.Root aria-label="Releases">
        <Table.Head>
          <Table.Row>
            <Table.HeaderCell scope="col" measure="nowrap">
              Version
            </Table.HeaderCell>
            <Table.HeaderCell scope="col" measure="nowrap">
              Released
            </Table.HeaderCell>
            <Table.HeaderCell scope="col" measure={24}>
              Summary
            </Table.HeaderCell>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {releases.map((release) => (
            <Table.Row key={release.version}>
              <Table.Cell measure="nowrap">{release.version}</Table.Cell>
              <Table.Cell measure="nowrap">{release.date}</Table.Cell>
              <Table.Cell measure={24}>{release.summary}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Table.Container>
  );
}
