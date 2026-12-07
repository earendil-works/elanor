import {InlineCode} from '@earendil-works/elanor-react';

import type {MathEngine} from '../engines/index.ts';
import type {MarkdownMathProps} from './components.ts';
import {useDrawing} from './drawing.ts';

import styles from './markdown.module.css';

type MathRenderer = Awaited<ReturnType<MathEngine>>;

/** Each engine's renderer, loaded once. A load that failed is tried again by the next formula. */
const renderers = new WeakMap<MathEngine, Promise<MathRenderer>>();

function rendererOf(engine: MathEngine): Promise<MathRenderer> {
  let renderer = renderers.get(engine);
  if (renderer === undefined) {
    renderer = engine();
    renderers.set(engine, renderer);
    renderer.catch(() => renderers.delete(engine));
  }
  return renderer;
}

export interface FormulaProps extends MarkdownMathProps {
  /**
   * Loads the renderer that draws formulas, such as KaTeX. Define it once, outside components:
   * its drawings are kept by the function. Without it, the TeX shows as written.
   */
  readonly engine?: MathEngine | undefined;
}

/**
 * A formula, drawn by `engine`. Until the engine has drawn it, and when it can't, its TeX shows as
 * inline code. Renders `data-state` (`loading`, `drawn` or `source`), `data-reveal="whole"`, and
 * `data-tex` with the TeX and its delimiters, which a copy of the text gives in its place.
 */
export function Formula({tex, layout, engine}: FormulaProps) {
  const drawing = useDrawing(engine, `${layout}\n${tex}`, async (loaded) =>
    (await rendererOf(loaded))(tex, layout),
  );
  const delimiter = layout === 'inline' ? '$' : '$$';
  const attributes = {
    className: layout === 'display' ? styles.display : undefined,
    'data-tex': `${delimiter}${tex}${delimiter}`,
    'data-state': drawing.state,
    'data-reveal': 'whole',
  };
  // A span also for a formula on its own: one in a line of text is inside a paragraph.
  return drawing.state === 'drawn' ? (
    <span {...attributes} dangerouslySetInnerHTML={{__html: drawing.markup}} />
  ) : (
    <span {...attributes}>
      <InlineCode>{tex}</InlineCode>
    </span>
  );
}
