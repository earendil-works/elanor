import {Heading, Table} from '@earendil-works/elanor-react';
import {useId} from 'react';

const columns = [
  'Requests',
  'Errors',
  'Median latency',
  'Slowest 5%',
  'Slowest 1%',
  'Cache hit rate',
  'Cost this month',
];

const regions = [
  {name: 'Frankfurt', values: ['1,284,031', '212', '48 ms', '131 ms', '402 ms', '91%', '€1,920']},
  {name: 'Virginia', values: ['2,031,554', '540', '52 ms', '149 ms', '488 ms', '88%', '€2,615']},
  {name: 'Singapore', values: ['613,902', '97', '61 ms', '170 ms', '533 ms', '86%', '€1,104']},
];

export default function TableScrolling() {
  const titleId = useId();
  return (
    <>
      <Heading level={3} id={titleId}>
        Traffic by region
      </Heading>
      <Table.Container fade aria-labelledby={titleId}>
        <Table.Root aria-labelledby={titleId}>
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
      </Table.Container>
    </>
  );
}
