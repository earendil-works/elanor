import {use, useEffectEvent, useId, useLayoutEffect, useMemo, useState} from 'react';

import type {DiagramEngine} from '../engines/index.ts';
import {CodeBlock} from './code-block.tsx';
import type {MarkdownDiagramProps} from './components.ts';
import {MarkdownEnginesContext} from './context.ts';
import {useDrawing} from './drawing.ts';
import {useInserted, useReportedOnce, useStylesApplied} from './inserted.ts';
import {checkedSvg, svgRisk} from './svg-check.ts';

import styles from './markdown.module.css';

export interface DiagramProps extends MarkdownDiagramProps {
  /**
   * Draws the diagram's source as SVG, such as with Pele: make it with `diagramEngine`, once,
   * outside components. It keeps its drawings, so a diagram drawn before shows at once, also on
   * mount. Without it, the diagram draws with the nearest `MarkdownEnginesProvider`'s `diagram`,
   * and without that, the source shows as a code block.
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

/**
 * How long a column keeps its width before a diagram is fitted to it again, in milliseconds: one
 * being resized, such as by dragging a window's edge, gets one drawing once it stops.
 */
const settleAfter = 150;

/** A drawing's width at its own size: its root's `width`, else its `viewBox`'s. */
function drawingWidth(svg: string | null): number | undefined {
  const root = svg === null ? undefined : /^\s*<svg\b[^>]*>/i.exec(svg)?.[0];
  if (root === undefined) return undefined;
  const width =
    /\swidth="([\d.]+)"/.exec(root)?.[1] ??
    /\sviewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)/.exec(root)?.[1];
  return width === undefined ? undefined : Number(width);
}

/**
 * The width to fit a diagram to, as Pele's `mount` fits it: none while its own size fits the
 * column (`measured`), else the column's. A fitted drawing that fits stays while the column is no
 * wider than it was drawn for: a box as wide as what it holds, such as a chat bubble, narrows to the
 * drawing, which mustn't make it draw again, narrower. A column of no width, such as a hidden one,
 * keeps the fit it had.
 */
function nextFit(
  measured: number,
  natural: number | undefined,
  drawn: number | undefined,
  current: number | undefined,
): number | undefined {
  if (!(measured >= 1)) return current;
  if (natural === undefined || measured >= natural) return undefined;
  if (current !== undefined && drawn !== undefined && drawn <= measured && measured <= current) {
    return current;
  }
  return Math.floor(measured);
}

/**
 * The width of `element`'s content box, as a `ResizeObserver` gives it: in fractions of a pixel, and
 * as laid out, which a transform on the page doesn't change.
 */
function contentWidth(element: Element): number {
  const style = getComputedStyle(element);
  const width = Number.parseFloat(style.inlineSize);
  if (style.boxSizing !== 'border-box') return width;
  const around = [
    'padding-inline-start',
    'padding-inline-end',
    'border-inline-start-width',
    'border-inline-end-width',
  ];
  return around.reduce(
    (left, property) => left - Number.parseFloat(style.getPropertyValue(property)),
    width,
  );
}

/**
 * Fits the diagram in `part` with `setFit`: at once to the width it has, then each time a change of
 * width settles. Its own size, `natural`, and the shown drawing's, `drawn`, as they are then.
 */
function useFitting(
  part: HTMLElement | null,
  natural: number | undefined,
  drawn: number | undefined,
  setFit: (fit: (current: number | undefined) => number | undefined) => void,
) {
  const fitTo = useEffectEvent((measured: number) =>
    setFit((current) => nextFit(measured, natural, drawn, current)),
  );
  // Before the page paints: a diagram mounted again with its fitted drawing kept shows that, not
  // its own size first.
  useLayoutEffect(() => {
    if (part === null) return undefined;
    fitTo(contentWidth(part));
    // A page without one, such as jsdom in an app's own tests, which lays nothing out: the diagram
    // keeps the first fit.
    if (!('ResizeObserver' in globalThis)) return undefined;
    let settling: ReturnType<typeof setTimeout> | undefined;
    // Its content box: a transform on the page changes none of it.
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentBoxSize[0]?.inlineSize ?? contentWidth(part);
      clearTimeout(settling);
      settling = setTimeout(() => fitTo(width), settleAfter);
    });
    observer.observe(part);
    return () => {
      observer.disconnect();
      clearTimeout(settling);
    };
  }, [part, natural]);
}

/** A diagram's box: nothing the drawing paints shows outside it. */
const contained = {contain: 'paint'} as const;

/**
 * A Mermaid diagram, drawn by its engine. Until the engine has drawn it, and when it can't, its
 * source shows as a `CodeBlock`. So does a drawing that could run or load something, such as one
 * with a script, an event handler, `foreignObject`, a link that isn't to a web or mail address, or
 * a `style` element: the engine draws what a text says, and the text may come from anyone. The
 * drawing's ids get a prefix of their own, so they name nothing outside it, and its links
 * `rel="noopener noreferrer"`. Renders `data-state` (`loading`, `drawn` or `source`) and,
 * drawn, `data-reveal="whole"`.
 */
export function Diagram({source, engine: own, label = 'Diagram'}: DiagramProps) {
  const engine = own ?? use(MarkdownEnginesContext).diagram;
  // The drawing's ids, its own on the page: React's id, such as `_r_1_`, after a letter, so that
  // each id starts as an id does.
  const prefix = `d${useId().replaceAll(/[^\w-]/g, '')}-`;
  // Its element, which it measures: the figure, or the code block while its source shows.
  const [part, setPart] = useState<HTMLElement | null>(null);
  // At its own size first, as Pele's `mount` draws it; fitted to the column only when narrower.
  const natural = useDrawing(
    engine,
    source,
    (drawer) => drawer.peek(source),
    (drawer) => drawer.draw(source),
  );
  const [fit, setFit] = useState<number>();
  const fitted = useDrawing(
    engine,
    `${fit ?? ''}\n${source}`,
    (drawer) => drawer.peek(source, {maxWidth: fit}),
    (drawer) => drawer.draw(source, {maxWidth: fit}),
    // While it's drawn at another width, the last drawing shows on.
    {group: source, ready: fit !== undefined},
  );
  // Its own size until a fitted drawing has come.
  const drawing = fit === undefined || fitted.state === 'loading' ? natural : fitted;
  const svg = drawing.state === 'drawn' ? drawing.result : null;
  useFitting(
    part,
    drawingWidth(natural.state === 'drawn' ? natural.result : null),
    drawingWidth(svg),
    setFit,
  );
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
