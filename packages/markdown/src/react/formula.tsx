import {InlineCode} from '@earendil-works/elanor-react';

import type {MathEngine} from '../engines/index.ts';
import type {MarkdownMathProps} from './components.ts';
import {useDrawing} from './drawing.ts';
import {useInserted, useStylesApplied} from './inserted.ts';

import styles from './markdown.module.css';

export interface FormulaProps extends MarkdownMathProps {
  /**
   * Draws the formula, such as with KaTeX: make it with `mathEngine`, once, outside components.
   * Once its renderer has loaded, formulas draw at once, also on mount. Without it, the TeX shows
   * as written.
   */
  readonly engine?: MathEngine | undefined;
}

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
  // The engine's Trusted Types policy makes it insertable. Should it refuse the formula, its TeX
  // shows, and the refusal is reported once.
  const inserted = useInserted(
    drawing.state === 'drawn' ? drawing.result : null,
    engine?.trustedTypesPolicy,
    asDrawn,
    'The page refused a formula’s HTML, so it shows as its TeX.',
  );
  const shown = inserted !== null && inserted.refusal === null ? inserted.html : null;
  const drawn = useStylesApplied<HTMLSpanElement>(shown);
  const delimiter = layout === 'inline' ? '$' : '$$';
  const attributes = {
    className: layout === 'display' ? `${styles.formula} ${styles.display}` : styles.formula,
    'data-tex': `${delimiter}${tex}${delimiter}`,
    'data-state': shown === null && drawing.state === 'drawn' ? 'source' : drawing.state,
    'data-reveal': 'whole',
  };
  // A span also for a formula on its own: one in a line of text is inside a paragraph.
  return shown !== null ? (
    <span {...attributes} ref={drawn} dangerouslySetInnerHTML={{__html: shown}} />
  ) : (
    <span {...attributes}>
      <InlineCode>{tex}</InlineCode>
    </span>
  );
}
