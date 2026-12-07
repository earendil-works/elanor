import {useEffect, useId, useMemo, useRef} from 'react';

import type {DiagramEngine} from '../engines/index.ts';
import {CodeBlock} from './code-block.tsx';
import type {MarkdownDiagramProps} from './components.ts';
import {useDrawing} from './drawing.ts';
import {checkedSvg} from './svg-check.ts';
import {trustedDrawing} from './trusted-html.ts';

import styles from './markdown.module.css';

export interface DiagramProps extends MarkdownDiagramProps {
  /**
   * Draws the diagram's source as SVG, such as with Pele: make it with `diagramEngine`, once,
   * outside components. It keeps its drawings, so a diagram drawn before shows at once, also on
   * mount. Without it, the source shows as a code block.
   */
  readonly engine?: DiagramEngine | undefined;
  /**
   * The diagram's name for assistive technology when its drawing names itself nothing, such as a
   * diagram without `accTitle`: `Diagram` by default.
   */
  readonly label?: string | undefined;
}

/**
 * A Mermaid diagram, drawn by `engine`. Until the engine has drawn it, and when it can't, its
 * source shows as a `CodeBlock`. So does a drawing that could run or load something, such as one
 * with a script, an event handler, `foreignObject`, a link that isn't to a web or mail address, or
 * a style for more than the drawing: the engine draws what a text says, and the text may come from
 * anyone. The drawing's ids get a
 * prefix of their own, so they name nothing outside it, and its links `rel="noopener noreferrer"`.
 * Renders `data-state` (`loading`, `drawn` or `source`) and, drawn, `data-reveal="whole"`.
 */
/** A diagram's box: nothing the drawing paints shows outside it. */
const contained = {contain: 'paint'} as const;

export function Diagram({source, engine, label = 'Diagram'}: DiagramProps) {
  // The drawing's ids, its own on the page: React's id, such as `_r_1_`, after a letter, so that
  // each id and a selector of it starts as CSS has it.
  const prefix = `d${useId().replaceAll(/[^\w-]/g, '')}-`;
  const drawing = useDrawing(
    engine,
    source,
    (drawer) => drawer.peek(source),
    async (drawer) => {
      const svg = await drawer.draw(source);
      const risk = svg === null ? null : checkedSvg(svg, prefix).risk;
      if (risk === null) return svg;
      reportError(new Error(`A diagram's drawing has ${risk}, so it shows as its source.`));
      return null;
    },
  );
  const svg = drawing.state === 'drawn' ? drawing.result : null;
  // Checked once for each drawing, not each time the engine gives it at once. A drawing that fails
  // was reported when it was drawn.
  const checked = useMemo(() => (svg === null ? null : checkedSvg(svg, prefix)), [svg, prefix]);
  // The guard at the page checks it again, as it goes in. Should it refuse the drawing, the source
  // shows, and the refusal is reported once.
  const inserted = useMemo(() => {
    if (checked?.risk !== null) return null;
    try {
      return {html: trustedDrawing(checked.svg)};
    } catch (thrown) {
      // Whatever the page's policy throws, an error that says so.
      return {
        refusal:
          thrown instanceof Error
            ? thrown
            : new Error('The page refused a diagram’s drawing, so it shows as its source.', {
                cause: thrown,
              }),
      };
    }
  }, [checked]);
  const refusal = inserted !== null && 'refusal' in inserted ? inserted.refusal : null;
  // Reported once, also where StrictMode runs the effect twice as the diagram mounts.
  const reported = useRef<Error | null>(null);
  useEffect(() => {
    if (refusal === null || reported.current === refusal) return;
    reported.current = refusal;
    reportError(refusal);
  }, [refusal]);
  return checked !== null && checked.risk === null && inserted !== null && 'html' in inserted ? (
    // A picture: its name and description are the drawing's own, its title's and its `desc`'s.
    <figure
      className={styles.diagram}
      // Contained also without markdown.css, or against a page's rule: what the drawing positions
      // or transforms stays within this box.
      style={contained}
      role="img"
      aria-labelledby={checked.labelledBy ?? undefined}
      aria-label={checked.labelledBy === null ? label : undefined}
      aria-describedby={checked.describedBy ?? undefined}
      data-state="drawn"
      data-reveal="whole"
      dangerouslySetInnerHTML={{__html: inserted.html}}
    />
  ) : (
    <CodeBlock
      code={source}
      language="mermaid"
      open={false}
      data-state={drawing.state === 'drawn' ? 'source' : drawing.state}
    />
  );
}
