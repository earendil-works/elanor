import {
  CallSplitIcon,
  CompressIcon,
  MoveUpIcon,
  SwapHorizIcon,
} from '@earendil-works/elanor-icons-react';
import {Link, Marker} from '@earendil-works/elanor-react';

import styles from './marker.module.css';

export default function MarkerNarrow() {
  return (
    <div className={styles.narrow}>
      <Marker.Root>
        <Marker.Label>
          <MoveUpIcon />
          Context handed off
        </Marker.Label>
      </Marker.Root>
      <Marker.Root active>
        <Marker.Label>
          <CompressIcon />
          Compacting context…
        </Marker.Label>
        {/* Demo only: shows Cancel keeping its size. Yours cancels and moves focus, as in Active. */}
        <Marker.Action aria-label="Cancel compaction">Cancel</Marker.Action>
      </Marker.Root>
      <Marker.Root>
        <Marker.Label>
          <CallSplitIcon />
          Branched off from{' '}
          <Link variant="inherit" href="#" dir="auto">
            Fix the flaky integration tests on CI
          </Link>
        </Marker.Label>
      </Marker.Root>
      <Marker.Root placement="start">
        <Marker.Label>
          <SwapHorizIcon />
          Switched to <bdi>Claude Opus 4 with extended thinking</bdi>
        </Marker.Label>
      </Marker.Root>
    </div>
  );
}
