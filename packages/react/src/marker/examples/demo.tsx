import {CompressIcon, StopCircleIcon} from '@earendil-works/elanor-icons-react';
import {Input, Marker, Message, Prose} from '@earendil-works/elanor-react';
import {useRef, useState} from 'react';

import styles from './marker.module.css';

export default function MarkerDemo() {
  const [compacting, setCompacting] = useState(true);
  const composer = useRef<HTMLInputElement>(null);

  return (
    <div className={styles.transcript}>
      <Message.Root aria-label="You" align="end">
        <Message.Bubble>
          <Message.Text>Why does the build fail on CI but not on my machine?</Message.Text>
        </Message.Bubble>
      </Message.Root>
      <Message.Root aria-label="Agent">
        <Prose>
          <p>
            CI runs Node 22, and the lockfile was written with Node 20. Pin Node 20 in the workflow.
          </p>
        </Prose>
      </Message.Root>
      <Marker.Root>
        <Marker.Label>
          <CompressIcon />
          Context compacted
        </Marker.Label>
      </Marker.Root>
      <Message.Root aria-label="You" align="end">
        <Message.Bubble>
          <Message.Text>Pin it and run the workflow again.</Message.Text>
        </Message.Bubble>
      </Message.Root>
      <Marker.Root placement="start">
        <Marker.Label>
          <StopCircleIcon />
          Stopped
        </Marker.Label>
      </Marker.Root>
      <Message.Root aria-label="You" align="end">
        <Message.Bubble>
          <Message.Text>Go on, but keep the cache.</Message.Text>
        </Message.Bubble>
      </Message.Root>
      {compacting ? (
        <Marker.Root active>
          <Marker.Label>
            <CompressIcon />
            Compacting context…
          </Marker.Label>
          <Marker.Action
            aria-label="Cancel compaction"
            onClick={() => {
              setCompacting(false);
              composer.current?.focus();
            }}
          >
            Cancel
          </Marker.Action>
        </Marker.Root>
      ) : null}
      <Input ref={composer} aria-label="Message" placeholder="Message" />
    </div>
  );
}
