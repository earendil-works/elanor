import type {DiagramEngine} from '../engines/index.ts';
import {CodeBlock} from './code-block.tsx';
import type {MarkdownDiagramProps} from './components.ts';
import {useDrawing} from './drawing.ts';

import styles from './markdown.module.css';

export interface DiagramProps extends MarkdownDiagramProps {
  /**
   * Draws a diagram's source as SVG, such as with Pele. Define it once, outside components: its
   * drawings are kept by the function. Without it, the source shows as a code block.
   */
  readonly engine?: DiagramEngine | undefined;
}

/**
 * A Mermaid diagram, drawn by `engine`. Until the engine has drawn it, and when it can't, its
 * source shows as a `CodeBlock`. Renders `data-state` (`loading`, `drawn` or `source`) and, drawn,
 * `data-reveal="whole"`.
 */
export function Diagram({source, engine}: DiagramProps) {
  const drawing = useDrawing(engine, source, (loaded) => loaded(source));
  return drawing.state === 'drawn' ? (
    <figure
      className={styles.diagram}
      data-state="drawn"
      data-reveal="whole"
      dangerouslySetInnerHTML={{__html: drawing.markup}}
    />
  ) : (
    <CodeBlock code={source} language="mermaid" open={false} data-state={drawing.state} />
  );
}
