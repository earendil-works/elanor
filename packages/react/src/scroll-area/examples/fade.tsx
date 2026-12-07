import {ScrollArea, Text} from '@earendil-works/elanor-react';

import styles from './scroll-area.module.css';

const regions = [
  'Frankfurt',
  'Dublin',
  'Stockholm',
  'Virginia',
  'Oregon',
  'São Paulo',
  'Mumbai',
  'Singapore',
  'Tokyo',
  'Sydney',
];

export default function ScrollAreaFade() {
  return (
    <ScrollArea.Root className={styles.frame}>
      <ScrollArea.Viewport fade role="region" aria-label="Deployment log">
        <ScrollArea.Content className={styles.entries}>
          {regions.map((region, index) => (
            <Text key={region} className={styles.line}>
              Step {index + 1}: built the release, ran 1,284 tests, and uploaded 312 assets to{' '}
              {region}, then switched its traffic to the new version.
            </Text>
          ))}
        </ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar>
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
      <ScrollArea.Scrollbar orientation="horizontal">
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
      <ScrollArea.Corner />
    </ScrollArea.Root>
  );
}
