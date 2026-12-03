import {CompressIcon} from '@earendil-works/elanor-icons-react';
import {Button, Input, Marker} from '@earendil-works/elanor-react';
import {useRef, useState} from 'react';

import styles from './marker.module.css';

type Compaction = 'running' | 'done' | 'cancelled';

export default function MarkerActive() {
  const [compaction, setCompaction] = useState<Compaction>('running');
  const composer = useRef<HTMLInputElement>(null);
  const running = compaction === 'running';

  return (
    <div className={styles.stack}>
      {compaction === 'cancelled' ? null : (
        <Marker.Root active={running}>
          <Marker.Label>
            <CompressIcon />
            {running ? 'Compacting context…' : 'Context compacted'}
          </Marker.Label>
          {running ? (
            <Marker.Action
              aria-label="Cancel compaction"
              onClick={() => {
                setCompaction('cancelled');
                composer.current?.focus();
              }}
            >
              Cancel
            </Marker.Action>
          ) : null}
        </Marker.Root>
      )}
      <Input ref={composer} aria-label="Message" placeholder="Message" />
      {/* Demo only: your compaction's progress sets `active`, not buttons. */}
      <div className={styles.controls}>
        <Button
          hierarchy="secondary"
          density="compact"
          disabled={!running}
          onClick={() => setCompaction('done')}
        >
          Finish compaction
        </Button>
        <Button
          hierarchy="secondary"
          density="compact"
          disabled={running}
          onClick={() => setCompaction('running')}
        >
          Compact again
        </Button>
      </div>
    </div>
  );
}
