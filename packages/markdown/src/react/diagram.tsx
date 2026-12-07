import type {DiagramEngine} from '../engines/index.ts';
import {CodeBlock} from './code-block.tsx';
import type {MarkdownDiagramProps} from './components.ts';
import {useDrawing} from './drawing.ts';
import {svgRisk} from './svg-check.ts';

import styles from './markdown.module.css';

export interface DiagramProps extends MarkdownDiagramProps {
  /**
   * Draws the diagram's source as SVG, such as with Pele: make it with `diagramEngine`, once,
   * outside components. It keeps its drawings, so a diagram drawn before shows at once, also on
   * mount. Without it, the source shows as a code block.
   */
  readonly engine?: DiagramEngine | undefined;
}

/**
 * A Mermaid diagram, drawn by `engine`. Until the engine has drawn it, and when it can't, its
 * source shows as a `CodeBlock`. So does a drawing that could run or load something, such as one
 * with a script, an event handler, `foreignObject` or a link that isn't to a web or mail address:
 * the engine draws what a text says, and the text may come from anyone. Renders `data-state` (`loading`, `drawn` or `source`) and, drawn,
 * `data-reveal="whole"`.
 */
export function Diagram({source, engine}: DiagramProps) {
  const drawing = useDrawing(
    engine,
    source,
    (drawer) => {
      const svg = drawer.peek(source);
      // Reported when it was drawn.
      return svg !== null && svg !== undefined && svgRisk(svg) !== null ? null : svg;
    },
    async (drawer) => {
      const svg = await drawer.draw(source);
      const risk = svg === null ? null : svgRisk(svg);
      if (risk === null) return svg;
      reportError(new Error(`A diagram's drawing has ${risk}, so it shows as its source.`));
      return null;
    },
  );
  return drawing.state === 'drawn' ? (
    <figure
      className={styles.diagram}
      data-state="drawn"
      data-reveal="whole"
      dangerouslySetInnerHTML={{__html: drawing.result}}
    />
  ) : (
    <CodeBlock code={source} language="mermaid" open={false} data-state={drawing.state} />
  );
}
