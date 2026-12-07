import {DirectionProvider} from '@base-ui/react/direction-provider';
import type {HTMLAttributes, ReactNode, Ref} from 'react';

import {useScrollAreaParts} from '../scroll-area/scroll-area-parts.ts';
import {classes} from '../utils/class-names.ts';

import styles from './code-snippet.module.css';

export interface CodeSnippetProps extends Omit<HTMLAttributes<HTMLPreElement>, 'children'> {
  readonly ref?: Ref<HTMLPreElement> | undefined;
  /** The code, rendered inside `<code>`. */
  readonly children?: ReactNode;
  /** Controls at the end of the snippet, such as a copy button. */
  readonly actions?: ReactNode;
  /**
   * Fades the code out at each side with more of a long line to scroll to, as `ScrollArea.Viewport`'s
   * `fade` does. Off by default.
   */
  readonly fade?: boolean | undefined;
}

/**
 * Long lines scroll sideways in a [ScrollArea](/components/scroll-area/), left to right on every
 * page. Actions stay beside the code.
 */
export function CodeSnippet({ref, children, actions, fade, className, ...props}: CodeSnippetProps) {
  const ScrollArea = useScrollAreaParts();
  return (
    <pre {...props} ref={ref} className={classes(styles.root, className)}>
      {/* Code reads left to right, also on a right-to-left page, and so does its scrolling. */}
      <DirectionProvider direction="ltr">
        <ScrollArea.Root dir="ltr" className={styles.scrollArea}>
          <ScrollArea.Viewport fade={fade}>
            <ScrollArea.Content className={styles.content}>
              <code className={styles.code}>{children}</code>
            </ScrollArea.Content>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar orientation="horizontal">
            <ScrollArea.Thumb />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
      </DirectionProvider>
      {actions ? <span className={styles.actions}>{actions}</span> : null}
    </pre>
  );
}
