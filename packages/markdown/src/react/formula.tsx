import {InlineCode, ScrollArea} from '@earendil-works/elanor-react';
import {useMemo, useState} from 'react';

import type {MathEngine} from '../engines/index.ts';
import type {MarkdownMathProps} from './components.ts';
import {useDrawing} from './drawing.ts';
import {useInserted, useReportedOnce, useStylesApplied} from './inserted.ts';
import {stylesAside, type StylesAside} from './styles-aside.ts';

import styles from './markdown.module.css';

export interface FormulaProps extends MarkdownMathProps {
  /**
   * Draws the formula, such as with KaTeX: make it with `mathEngine`, once, outside components.
   * Once its renderer has loaded, formulas draw at once, also on mount. Without it, the TeX shows
   * as written.
   */
  readonly engine?: MathEngine | undefined;
}

/** A formula on its own scrolls sideways when wider than the text, never up and down. */
const sidewaysOnly = {overflowY: 'hidden'} as const;

/** A formula's HTML is its renderer's: nothing to check as it goes in. */
const asDrawn = () => {};

/**
 * A formula, drawn by `engine`. Until the engine has drawn it, and when it can't, its TeX shows as
 * inline code. Renders `data-state` (`loading`, `drawn` or `source`), `data-reveal="whole"`, and
 * `data-tex` with the TeX and its delimiters, which a copy of the text gives in its place.
 */
export function Formula({tex, layout, engine}: FormulaProps) {
  const drawing = useDrawing(
    engine,
    `${layout}\n${tex}`,
    (drawer) => drawer.peek(tex, layout),
    (drawer) => drawer.draw(tex, layout),
  );
  // Its styles aside, to set once it's in the page; then the engine's Trusted Types policy makes it
  // insertable. Should it refuse the formula, its TeX shows, and the refusal is reported once.
  const drawn = drawing.state === 'drawn' ? drawing.result : null;
  const aside = useMemo((): StylesAside | Error | null => {
    if (drawn === null) return null;
    try {
      return stylesAside(drawn);
    } catch (thrown) {
      // HTML that marks a style itself: refused.
      return thrown instanceof Error ? thrown : new Error('A formula’s HTML was refused.');
    }
  }, [drawn]);
  const kept = aside instanceof Error ? null : aside;
  useReportedOnce(aside instanceof Error ? aside : null);
  const inserted = useInserted(
    kept?.markup ?? null,
    engine?.trustedTypesPolicy,
    asDrawn,
    'The page refused a formula’s HTML, so it shows as its TeX.',
  );
  const shown = inserted !== null && inserted.refusal === null ? inserted.html : null;
  const [part, setPart] = useState<HTMLSpanElement | null>(null);
  useStylesApplied(part, shown, kept?.styles);
  const delimiter = layout === 'inline' ? '$' : '$$';
  const attributes = {
    className: layout === 'display' ? `${styles.formula} ${styles.display}` : styles.formula,
    'data-tex': `${delimiter}${tex}${delimiter}`,
    'data-state': shown === null && drawing.state === 'drawn' ? 'source' : drawing.state,
    'data-reveal': 'whole',
  };
  // Spans also for a formula on its own: one in a line of text is inside a paragraph.
  if (shown === null) {
    return (
      <span {...attributes}>
        <InlineCode>{tex}</InlineCode>
      </span>
    );
  }
  if (layout === 'inline') {
    return <span {...attributes} ref={setPart} dangerouslySetInnerHTML={{__html: shown}} />;
  }
  // Wider than the text, it scrolls sideways, and never up and down.
  return (
    <span {...attributes}>
      <ScrollArea.Root className={styles.displayScroll} render={<span />}>
        <ScrollArea.Viewport render={<span />} style={sidewaysOnly}>
          <ScrollArea.Content className={styles.displayContent} render={<span />}>
            <span ref={setPart} dangerouslySetInnerHTML={{__html: shown}} />
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar orientation="horizontal" visibility="scrolling" render={<span />}>
          <ScrollArea.Thumb render={<span />} />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </span>
  );
}
