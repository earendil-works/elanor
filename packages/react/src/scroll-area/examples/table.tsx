import {ScrollArea, Table} from '@earendil-works/elanor-react';

const columns = ['Requests', 'Errors', 'Median latency', 'Slowest 1%', 'Cache hit rate', 'Cost'];

const regions = [
  {name: 'Frankfurt', values: ['1,284,031', '212', '48 ms', '402 ms', '91%', '€1,920']},
  {name: 'Virginia', values: ['2,031,554', '540', '52 ms', '488 ms', '88%', '€2,615']},
  {name: 'Singapore', values: ['613,902', '97', '61 ms', '533 ms', '86%', '€1,104']},
];

export default function ScrollAreaTable() {
  return (
    <ScrollArea.Root>
      <ScrollArea.Viewport fade>
        {/* The table's cells pad themselves, so the Content doesn't. */}
        <ScrollArea.Content style={{padding: 0}}>
          <Table.Root aria-label="Traffic by region">
            <Table.Head>
              <Table.Row>
                <Table.HeaderCell scope="col" measure="nowrap">
                  Region
                </Table.HeaderCell>
                {columns.map((column) => (
                  <Table.HeaderCell key={column} scope="col" align="end" measure="nowrap">
                    {column}
                  </Table.HeaderCell>
                ))}
              </Table.Row>
            </Table.Head>
            <Table.Body>
              {regions.map((region) => (
                <Table.Row key={region.name}>
                  <Table.HeaderCell scope="row" measure="nowrap">
                    {region.name}
                  </Table.HeaderCell>
                  {region.values.map((value, index) => (
                    <Table.Cell key={columns[index]} align="end" measure="nowrap">
                      {value}
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        </ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar orientation="horizontal">
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  );
}
