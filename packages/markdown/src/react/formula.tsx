import {InlineCode, ScrollArea} from '@earendil-works/elanor-react';
import {use, useMemo, useState} from 'react';

import type {MathEngine} from '../engines/index.ts';
import type {MarkdownMathProps} from './components.ts';
import {MarkdownEnginesContext} from './context.ts';
import {useDrawing} from './drawing.ts';
import {useInserted, useReportedOnce, useStylesApplied} from './inserted.ts';
import {stylesAside} from './styles-aside.ts';

import styles from './markdown.module.css';

export interface FormulaProps extends MarkdownMathProps {
  /**
   * Draws the formula, such as with KaTeX: make it with `mathEngine`, once, outside components.
   * Once its renderer has loaded, formulas draw at once, also on mount. Without it, the formula
   * draws with the nearest `MarkdownEnginesProvider`'s `math`, and without that, the TeX shows as
   * written.
   */
  readonly engine?: MathEngine | undefined;
}

/** A formula on its own scrolls sideways when wider than the text, never up and down. */
const sidewaysOnly = {overflowY: 'hidden'} as const;

/** A formula's HTML is its renderer's: nothing to check as it goes in. */
const asDrawn = () => {};

/**
 * A formula, drawn by its engine. Until the engine has drawn it, and when it can't, its TeX shows as
 * inline code. Renders `data-state` (`loading`, `drawn` or `source`), `data-reveal="whole"`, and
 * `data-tex` with the TeX and its delimiters, which a copy of the text gives in its place.
 */
export function Formula({tex, layout, engine: own}: FormulaProps) {
  const engine = own ?? use(MarkdownEnginesContext).math;
  const drawing = useDrawing(
    engine,
    `${layout}\n${tex}`,
    (drawer) => drawer.peek(tex, layout),
    (drawer) => drawer.draw(tex, layout),
  );
  // Its styles aside, to set once it's in the page; then the engine's Trusted Types policy makes it
  // insertable. Should it refuse the formula, its TeX shows, and the refusal is reported once.
  const drawn = drawing.state === 'drawn' ? drawing.result : null;
  const kept = useMemo(() => (drawn === null ? null : stylesAside(drawn)), [drawn]);
  // HTML that marks a style itself is refused: its TeX shows, and why is reported once.
  const refusal = useMemo(
    () =>
      drawn !== null && kept === null
        ? new TypeError('A formula’s HTML has its own data-markdown-style, so it shows as its TeX.')
        : null,
    [drawn, kept],
  );
  useReportedOnce(refusal);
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
  // Wider than the text, it scrolls sideways, never up and down, fading at an edge with more.
  return (
    <span {...attributes}>
      <ScrollArea.Root className={styles.displayScroll} render={<span />}>
        <ScrollArea.Viewport render={<span />} style={sidewaysOnly} fade>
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
