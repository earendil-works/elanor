import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';

import styles from './mention.module.css';

export interface MentionProps extends useRender.ComponentProps<'span'> {}

/**
 * A person or an agent named in text, such as "@ann", in the information fill. Renders a `span`
 * with `data-mention`, as tall as its text and centred in the line. Stays on one line, at most
 * three quarters of its container, and its text is cut with an ellipsis.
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
