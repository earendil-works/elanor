import {WebAssetIcon} from '@earendil-works/elanor-icons-react';
import {FileCard, SegmentedControl, Stack, type FileCardStatus} from '@earendil-works/elanor-react';
import {useState} from 'react';

import styles from './file-card.module.css';

const page = `<!doctype html>
<style>body { margin: 0; padding: 16px 20px; font: 15px/1.5 system-ui, sans-serif; }</style>
<ul><li>Tag the release on main</li><li>Publish the packages</li><li>Tell the team</li></ul>`;

export default function FileCardStatusDemo() {
  const [status, setStatus] = useState<FileCardStatus>('loading');
  return (
    <Stack gap="medium" align="start">
      {/* Demo only: set the status from your content's `load` and `error` events. */}
      <SegmentedControl.Root
        aria-label="Status"
        value={[status]}
        onValueChange={([next]) => {
          if (next !== undefined) setStatus(next);
        }}
      >
        <SegmentedControl.Item value="loading">Loading</SegmentedControl.Item>
        <SegmentedControl.Item value="loaded">Loaded</SegmentedControl.Item>
        <SegmentedControl.Item value="error">Error</SegmentedControl.Item>
      </SegmentedControl.Root>
      <FileCard.Root status={status}>
        <FileCard.Icon>
          <WebAssetIcon />
        </FileCard.Icon>
        <FileCard.Title render={<a href="#" />}>Release checklist</FileCard.Title>
        <FileCard.Description>HTML</FileCard.Description>
        <FileCard.Media>
          <iframe
            className={styles.page}
            title="Release checklist"
            sandbox=""
            srcDoc={page}
            height={160}
          />
        </FileCard.Media>
      </FileCard.Root>
    </Stack>
  );
}
