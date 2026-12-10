import {useId, useLayoutEffect, useMemo, useState} from 'react';

import {steppedFit} from '../engines/diagram.ts';
import type {DiagramEngine} from '../engines/index.ts';
import {CodeBlock} from './code-block.tsx';
import type {MarkdownDiagramProps} from './components.ts';
import {useDrawing} from './drawing.ts';
import {useInserted, useReportedOnce, useStylesApplied} from './inserted.ts';
import {checkedSvg, svgRisk} from './svg-check.ts';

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

/** The check again, on a drawing as it wrote it: a `TypeError` for what it missed in writing. */
function checkedAgain(svg: string) {
  const risk = svgRisk(svg);
  if (risk !== null) throw new TypeError(`A diagram's drawing as written again has ${risk}.`);
}

/** The width a diagram is drawn to, in steps, once measured: none on a server, nor at first. */
interface Fit {
  readonly measured: boolean;
  readonly maxWidth: number | undefined;
}

const unmeasured: Fit = {measured: false, maxWidth: undefined};

/**
 * The width `part` has, in the engine's steps, kept as it changes. Not known on a server, nor in the
 * first render after, which hydration matches; a part without a width, such as one hidden, gets a
 * drawing at its own size.
 */
function useFit(part: HTMLElement | null): Fit {
  const [fit, setFit] = useState(unmeasured);
  useLayoutEffect(() => {
    if (part === null) return undefined;
    const measure = () => {
      const {maxWidth} = steppedFit({maxWidth: part.getBoundingClientRect().width});
      setFit((last) =>
        last.measured && last.maxWidth === maxWidth ? last : {measured: true, maxWidth},
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(part);
    return () => observer.disconnect();
  }, [part]);
  return fit;
}

/** A diagram's box: nothing the drawing paints shows outside it. */
const contained = {contain: 'paint'} as const;

/**
 * A Mermaid diagram, drawn by `engine`. Until the engine has drawn it, and when it can't, its
 * source shows as a `CodeBlock`. So does a drawing that could run or load something, such as one
 * with a script, an event handler, `foreignObject`, a link that isn't to a web or mail address, or
 * a `style` element: the engine draws what a text says, and the text may come from anyone. The
 * drawing's ids get a prefix of their own, so they name nothing outside it, and its links
 * `rel="noopener noreferrer"`. Renders `data-state` (`loading`, `drawn` or `source`) and,
 * drawn, `data-reveal="whole"`.
 */
export function Diagram({source, engine, label = 'Diagram'}: DiagramProps) {
  // The drawing's ids, its own on the page: React's id, such as `_r_1_`, after a letter, so that
  // each id starts as an id does.
  const prefix = `d${useId().replaceAll(/[^\w-]/g, '')}-`;
  // Its element, which it measures: the figure, or the code block while its source shows.
  const [part, setPart] = useState<HTMLElement | null>(null);
  const fit = useFit(part);
  const drawing = useDrawing(
    engine,
    `${fit.maxWidth ?? ''}\n${source}`,
    (drawer) => drawer.peek(source, {maxWidth: fit.maxWidth}),
    (drawer) => drawer.draw(source, {maxWidth: fit.maxWidth}),
    // While it's drawn at another width, the last drawing shows on; it draws once measured.
    {group: source, ready: fit.measured},
  );
  const svg = drawing.state === 'drawn' ? drawing.result : null;
  // Checked once for each drawing, not each time the engine gives it at once. A drawing that fails
  // shows its source, and each diagram that shows it reports why once.
  const checked = useMemo(() => (svg === null ? null : checkedSvg(svg, prefix)), [svg, prefix]);
  const failure = useMemo(
    () =>
      checked === null || checked.risk === null
        ? null
        : new Error(`A diagram's drawing has ${checked.risk}, so it shows as its source.`),
    [checked],
  );
  useReportedOnce(failure);
  // Defence in depth: as it goes in, the check reads what it wrote itself, a string the drawing
  // didn't give, so that nothing a slip in writing let through reaches the page. Then the engine's
  // Trusted Types policy makes it insertable. Should either refuse it, the source shows, and the
  // refusal is reported once.
  const inserted = useInserted(
    checked?.risk === null ? checked.svg : null,
    engine?.trustedTypesPolicy,
    checkedAgain,
    'The page refused a diagram’s drawing, so it shows as its source.',
  );
  useStylesApplied(
    part,
    inserted?.html ?? null,
    checked?.risk === null ? checked.styles : undefined,
  );
  return checked !== null &&
    checked.risk === null &&
    inserted !== null &&
    inserted.refusal === null ? (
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
      ref={setPart}
      dangerouslySetInnerHTML={{__html: inserted.html}}
    />
  ) : (
    <CodeBlock
      ref={setPart}
      code={source}
      language="mermaid"
      open={false}
      data-state={drawing.state === 'drawn' ? 'source' : drawing.state}
    />
  );
}
