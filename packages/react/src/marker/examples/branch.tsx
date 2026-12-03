import {CallSplitIcon} from '@earendil-works/elanor-icons-react';
import {Link, Marker} from '@earendil-works/elanor-react';

import styles from './marker.module.css';

export default function MarkerBranch() {
  return (
    <div className={styles.stack}>
      <Marker.Root>
        <Marker.Label>
          <CallSplitIcon />
          Branched off from{' '}
          <Link variant="inherit" href="#" dir="auto">
            Fix the build
          </Link>
        </Marker.Label>
      </Marker.Root>
      {/* The branch was deleted: its name, without a link. */}
      <Marker.Root>
        <Marker.Label>
          <CallSplitIcon />
          Branched off to <bdi>Fix the CI</bdi>
        </Marker.Label>
      </Marker.Root>
    </div>
  );
}
