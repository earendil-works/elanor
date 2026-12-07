import {Heading, List, Prose, Text} from '@earendil-works/elanor-react';

import styles from './file-card.module.css';

export function ReleaseNotes() {
  return (
    <Prose className={styles.document}>
      <Heading level={2} size={4}>
        Release 2.4
      </Heading>
      <Text>
        Builds are faster. The cache now keeps the compiled modules between runs, so a build after a
        small change takes seconds instead of minutes.
      </Text>
      <Text>The tests need no change. Every suite from 2.3 runs as it is.</Text>
      <Heading level={3} size={5}>
        New
      </Heading>
      <List.Root>
        <List.Item>A watch mode that rebuilds only the packages you changed.</List.Item>
        <List.Item>A summary at the end of each build, with the time each step took.</List.Item>
        <List.Item>Source maps for the production bundle, off unless you turn them on.</List.Item>
      </List.Root>
      <Heading level={3} size={5}>
        Fixed
      </Heading>
      <List.Root>
        <List.Item>A build no longer fails when a path has a space in it.</List.Item>
        <List.Item>The cache no longer grows without limit on the build server.</List.Item>
        <List.Item>Warnings about unused files list each file once.</List.Item>
        <List.Item>The watch mode no longer misses a file that you rename.</List.Item>
      </List.Root>
      <Heading level={3} size={5}>
        Upgrading
      </Heading>
      <Text>
        Update the package and delete the old cache folder once. The first build after the update
        fills the new cache, so it takes as long as before.
      </Text>
      <Text>
        If you set the cache folder yourself, keep it outside the folder you deploy: it holds a copy
        of every module.
      </Text>
    </Prose>
  );
}
