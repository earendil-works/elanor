import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {useId, useLayoutEffect, useRef, type FocusEvent} from 'react';

import {Skeleton} from '../skeleton/skeleton.tsx';
import {revealFocusPastCut, useDisclosure} from '../utils/disclosure.ts';
import {observeSize} from '../utils/observe-size.ts';
import {useFileCardContext} from './context.ts';

import styles from './file-card.module.css';

export interface FileCardMediaProps extends useRender.ComponentProps<'div'> {
  /** The label of the button that shows the whole content. */
  readonly showMoreLabel?: string | undefined;
  /** The label of the button that cuts it again. */
  readonly showLessLabel?: string | undefined;
  /** The text in place of the content while the Root's `status` is `error`. */
  readonly errorLabel?: string | undefined;
}

/** The last measured heights: the content's, and the media's maximum. */
interface Heights {
  content: number;
  limit: number;
}

/**
 * The file itself below the header, such as an image, a drawing or an HTML page in an `iframe`,
 * as wide as the card. Up to `semantic.dimension.size.maxHeight.fileCard.media` tall, and never
 * taller than 70% of the window: taller content fades out at the bottom, with Show more below.
 * Only the height is limited, so find in page and assistive technology get the whole content.
 * When the focus moves to an element past the cut, Media shows the whole content, as Show more
 * does. An `img` fills the width. Renders a rule, a `div` and the button.
 */
export function FileCardMedia({
  ref = null,
  render,
  showMoreLabel = 'Show more',
  showLessLabel = 'Show less',
  errorLabel = 'This file could not be loaded.',
  id,
  children,
  ...props
}: FileCardMediaProps) {
  const {state, actions} = useFileCardContext('FileCard.Media');
  const {setOverflowing} = actions;
  const generatedId = useId();
  const mediaId = id ?? generatedId;
  const mediaRef = useRef<HTMLDivElement>(null);
  const limitRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const heights = useRef<Heights>({content: 0, limit: 0});

  useLayoutEffect(() => {
    const content = contentRef.current;
    const limit = limitRef.current;
    if (!content || !limit) return undefined;
    const measured = heights.current;
    // A pixel or more: rounding alone doesn't cut the content.
    const decide = () => setOverflowing(measured.content - measured.limit >= 1);
    // Read now, so the first paint already has Show more.
    measured.content = content.getBoundingClientRect().height;
    measured.limit = limit.getBoundingClientRect().height;
    decide();
    const stop = observeSize([content, limit], (sizes) => {
      measured.content = sizes.get(content) ?? measured.content;
      measured.limit = sizes.get(limit) ?? measured.limit;
      decide();
    });
    return () => {
      stop();
      setOverflowing(false);
    };
  }, [setOverflowing]);

  const startDisclosure = useDisclosure(mediaRef, buttonRef, state.expanded);

  const onToggle = () => {
    const {content, limit} = heights.current;
    const next = !state.expanded;
    startDisclosure(next ? limit : content, next ? content : limit);
    actions.setExpanded(next);
  };

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (state.overflowing && !state.expanded) {
      revealFocusPastCut(event, () => actions.setExpanded(true));
    }
  };

  const element = useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, mediaRef],
    props: mergeProps<'div'>(
      {
        className: styles.media,
        id: mediaId,
        onFocus,
        children: (
          <>
            <span ref={limitRef} className={styles.limit} aria-hidden />
            {/* Mounted in every status, so an `iframe` or an `img` loads under the placeholder. */}
            <div
              ref={contentRef}
              className={styles.content}
              inert={state.status === 'loading'}
              hidden={state.status === 'error'}
            >
              {children}
            </div>
            {state.status === 'loading' ? <Skeleton className={styles.placeholder} /> : null}
            {state.status === 'error' ? <p className={styles.error}>{errorLabel}</p> : null}
          </>
        ),
      },
      props,
    ),
  });
  return (
    <>
      <span className={styles.rule} />
      {element}
      {state.overflowing ? (
        <button
          ref={buttonRef}
          type="button"
          className={styles.more}
          aria-expanded={state.expanded}
          aria-controls={mediaId}
          onClick={onToggle}
        >
          {state.expanded ? showLessLabel : showMoreLabel}
        </button>
      ) : null}
    </>
  );
}
