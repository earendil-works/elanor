import {Notice} from '@earendil-works/elanor-react';

import styles from './notice.module.css';

export default function NoticeKinds() {
  return (
    <div className={styles.stack}>
      <Notice.Root live={false}>
        <Notice.Icon />
        <Notice.Title>A new version is ready</Notice.Title>
        <Notice.Actions>
          <Notice.Action>Reload</Notice.Action>
        </Notice.Actions>
      </Notice.Root>
      <Notice.Root semantic="warning" live={false}>
        <Notice.Icon />
        <Notice.Title>Not signed in to Anthropic</Notice.Title>
        <Notice.Actions>
          <Notice.Action>Sign in</Notice.Action>
          <Notice.Action>Change model</Notice.Action>
        </Notice.Actions>
      </Notice.Root>
      <Notice.Root semantic="negative" live={false}>
        <Notice.Icon />
        <Notice.Title>The session could not start</Notice.Title>
        <Notice.Actions>
          <Notice.Action>Try again</Notice.Action>
        </Notice.Actions>
      </Notice.Root>
    </div>
  );
}
