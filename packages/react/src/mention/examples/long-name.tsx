import {Mention, Text, Tooltip} from '@earendil-works/elanor-react';

import styles from './mention.module.css';

export default function MentionLongName() {
  return (
    // Demo only: a narrow paragraph, so the name is cut; your layout sets the width.
    <Text className={styles.narrow}>
      <Tooltip.Root>
        <Tooltip.Trigger render={<Mention />}>
          @maximilian-alexander-blazek
          {/* Person or agent, for screen readers: the tooltip opens for a pointer only. */}
          <span className={styles.visuallyHidden}>, person</span>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner>
            <Tooltip.Popup>Maximilian Alexander Blazek · in the session now</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>{' '}
      reviewed the release notes.
    </Text>
  );
}
