import {Message} from '@earendil-works/elanor-react';

import styles from './message.module.css';

export default function MessageSkeletonExample() {
  return (
    <div className={styles.transcript} aria-busy="true" aria-label="Loading the conversation">
      <Message.Skeleton />
      <Message.Skeleton align="end" lines={1} style={{inlineSize: '14rem'}} />
      <Message.Skeleton lines={3} style={{inlineSize: '22rem'}} />
      <Message.Skeleton align="end" lines={1} style={{inlineSize: '9rem'}} />
    </div>
  );
}
