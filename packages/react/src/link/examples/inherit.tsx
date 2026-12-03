import {Link, Stack, Text} from '@earendil-works/elanor-react';

import styles from './link.module.css';

export default function LinkInherit() {
  return (
    <Stack>
      <Text className={styles.metadata}>
        Edited by{' '}
        <Link variant="inherit" href="#">
          Max Kaplan
        </Link>{' '}
        2 hours ago
      </Text>
      <Text className={styles.caption}>
        Ridge at dawn. Photo by{' '}
        <Link variant="inherit" href="#">
          Ana Ruiz
        </Link>
        , licensed under{' '}
        <Link variant="inherit" href="#">
          CC BY 4.0
        </Link>
        .
      </Text>
    </Stack>
  );
}
