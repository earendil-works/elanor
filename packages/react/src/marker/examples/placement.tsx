import {RestartAltIcon, StopCircleIcon} from '@earendil-works/elanor-icons-react';
import {Marker} from '@earendil-works/elanor-react';

import styles from './marker.module.css';

export default function MarkerPlacement() {
  return (
    <div className={styles.stack}>
      <Marker.Root>
        <Marker.Label>
          <RestartAltIcon />
          New context
        </Marker.Label>
      </Marker.Root>
      <Marker.Root placement="start">
        <Marker.Label>
          <StopCircleIcon />
          Stopped
        </Marker.Label>
      </Marker.Root>
      {/* Demo only: no case in a conversation uses `end` yet. */}
      <Marker.Root placement="end">
        <Marker.Label>At the end edge</Marker.Label>
      </Marker.Root>
    </div>
  );
}
