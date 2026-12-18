import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';

import styles from './mention.module.css';

export interface MentionProps extends useRender.ComponentProps<'span'> {}

/**
 * A person or agent in text. Include the `@` in the name. Renders a `span` with `data-mention`,
 * centered on the line. Names wider than 75% of the container end in an ellipsis.
 */
export function Mention({ref, render, children, ...props}: MentionProps) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeProps<'span'>(
        {className: styles.root, children: <span className={styles.text}>{children}</span>},
        props,
      ),
      'data-mention': '',
    },
  });
}
