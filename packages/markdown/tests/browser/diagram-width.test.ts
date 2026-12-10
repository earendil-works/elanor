// A diagram drawn to its column's width, with Elanor's tokens on the page, as Pele's `mount` draws
// it (the Diagram spec): at its own size, and fitted only to a column narrower than that, Pele's own
// way, turning one that runs left to right to run top to bottom below its breakpoint, 640 pixels,
// so its text stays readable, and scaling it down from there.
import '@earendil-works/design-tokens/elanor.css';
import * as pele from 'pele/lazy';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot, hydrateRoot} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {expect, test, vi} from 'vitest';

import {diagramEngine, peleDiagrams, type DiagramFit} from '../../src/engines/index.ts';
import {Diagram, Markdown, type MarkdownDiagramProps} from '../../src/react/index.ts';

const lines = (count: number, line: (index: number) => string) =>
  Array.from({length: count}, (_, index) => line(index)).join('\n');

const flowchart = `flowchart LR\n${lines(14, (index) => `  N${index}[Step ${index}] --> N${index + 1}[Step ${index + 1}]`)}`;
const sequence = `sequenceDiagram\n${lines(6, (index) => `  P${index}->>P${index + 1}: Call ${index} with a message`)}`;

/** Pele through an engine of the test's own, which counts the drawings it makes. */
function counted() {
  const fits: DiagramFit[] = [];
  const engine = diagramEngine(async (source, fit) => {
    fits.push(fit);
    const {maxWidth} = fit;
    const options = maxWidth === undefined ? {fontSize: 14} : {fontSize: 14, maxWidth};
    return (await pele.renderAsync(source, options)).svg;
  });
  return {engine, fits};
}

/**
 * `source` as a diagram in a column `width` pixels wide, or styled with `style`, once drawn: by Pele,
 * as Markdown's engine draws.
 */
async function shown(
  source: string,
  width: number,
  engine = peleDiagrams(async () => pele),
  style = `inline-size: ${width}px`,
) {
  const column = document.createElement('div');
  column.style.cssText = style;
  document.body.append(column);
  const root = createRoot(column);
  const components = {
    diagram: (props: MarkdownDiagramProps) => createElement(Diagram, {...props, engine}),
  };
  flushSync(() =>
    root.render(createElement(Markdown, {text: `\`\`\`mermaid\n${source}\n\`\`\``, components})),
  );
  await vi.waitFor(() => expect(column.querySelector('figure svg')).not.toBeNull(), {
    timeout: 15_000,
  });
  return {
    column,
    remove: () => {
      root.unmount();
      column.remove();
    },
  };
}

/** The drawing's size on the page, and the size its text shows at, drawn at 14 pixels. */
function drawing(column: Element) {
  const svg = column.querySelector('figure svg');
  const box = svg?.getBoundingClientRect();
  const drawn = Number(svg?.getAttribute('viewBox')?.split(' ')[2]);
  return {width: box?.width ?? 0, height: box?.height ?? 0, text: (14 * (box?.width ?? 0)) / drawn};
}

/** Waits for the diagram in `column` to run top to bottom. */
const topToBottom = (column: Element) =>
  vi.waitFor(() => expect(drawing(column).height).toBeGreaterThan(drawing(column).width), {
    timeout: 15_000,
  });

test('a flowchart running left to right runs top to bottom in a narrow column, its text readable', async () => {
  const {column, remove} = await shown(flowchart, 300);
  await topToBottom(column);
  const {width, text} = drawing(column);
  expect(width).toBeLessThanOrEqual(300);
  expect(text).toBeGreaterThanOrEqual(12);
  remove();
});

test('in a column as wide as its breakpoint, it runs left to right, scaled down to fit', async () => {
  const {column, remove} = await shown(flowchart, 700);
  const {width, height} = drawing(column);
  expect(width).toBeGreaterThan(height);
  expect(width).toBeLessThanOrEqual(700);
  remove();
});

test('a column narrowed past the breakpoint draws it again once, the last drawing showing meanwhile', async () => {
  const {engine, fits} = counted();
  const {column, remove} = await shown(flowchart, 700, engine);
  // At its own size first, then fitted to the column: Pele keeps it as it is, scaled down.
  await expect.poll(() => fits).toEqual([{}, {maxWidth: 700}]);
  const figure = column.querySelector('figure');
  const gone: string[] = [];
  const watch = new MutationObserver(() => {
    if (!column.contains(figure) || column.querySelector('pre') !== null) gone.push('source');
  });
  watch.observe(column, {childList: true, subtree: true});
  column.style.inlineSize = '500px';
  await topToBottom(column);
  watch.disconnect();
  expect(fits).toEqual([{}, {maxWidth: 700}, {maxWidth: 500}]);
  expect(gone).toEqual([]);
  remove();
});

test('in a box as wide as what it holds, such as a chat bubble, it fits the bubble once', async () => {
  const {engine, fits} = counted();
  const {column, remove} = await shown(
    flowchart,
    300,
    engine,
    'inline-size: fit-content; max-inline-size: 300px',
  );
  await topToBottom(column);
  // The bubble narrows to the drawing: that doesn't make it draw again, narrower.
  await new Promise((done) => setTimeout(done, 600));
  expect(fits).toEqual([{}, {maxWidth: 300}]);
  expect(drawing(column).text).toBeGreaterThanOrEqual(12);
  remove();
});

test('a column dragged from wide to narrow draws it again once it stops, not at every width', async () => {
  const {engine, fits} = counted();
  const {column, remove} = await shown(flowchart, 1200, engine);
  await expect.poll(() => fits).toEqual([{}, {maxWidth: 1200}]);
  for (let width = 1140; width >= 300; width -= 60) {
    column.style.inlineSize = `${width}px`;
    await new Promise((done) => requestAnimationFrame(done));
  }
  await topToBottom(column);
  expect(fits).toEqual([{}, {maxWidth: 1200}, {maxWidth: 300}]);
  remove();
});

/** The width of the drawing's `viewBox` in `column`: the width it was drawn to fit. */
const drawnWidth = (column: Element) =>
  Number(column.querySelector('figure svg')?.getAttribute('viewBox')?.split(' ')[2]);

test('mounted again with its fitted drawing kept, it shows that drawing from its first frame', async () => {
  const engine = peleDiagrams(async () => pele);
  const before = await shown(flowchart, 300, engine);
  await topToBottom(before.column);
  const fitted = drawnWidth(before.column);
  before.remove();
  const column = document.createElement('div');
  column.style.inlineSize = '300px';
  document.body.append(column);
  const root = createRoot(column);
  const components = {
    diagram: (props: MarkdownDiagramProps) => createElement(Diagram, {...props, engine}),
  };
  flushSync(() =>
    root.render(createElement(Markdown, {text: `\`\`\`mermaid\n${flowchart}\n\`\`\``, components})),
  );
  // Before the page paints anything.
  expect(drawnWidth(column)).toBe(fitted);
  root.unmount();
  column.remove();
});

test('in a column of a fraction of a pixel, it’s drawn once, to the whole pixels it has', async () => {
  const {engine, fits} = counted();
  const {remove} = await shown(flowchart, 700.5, engine);
  await expect.poll(() => fits).toEqual([{}, {maxWidth: 700}]);
  // Its first width and the ones after are read alike: no other drawing follows.
  await new Promise((done) => setTimeout(done, 400));
  expect(fits).toEqual([{}, {maxWidth: 700}]);
  remove();
});

test('hidden and shown again, it keeps its fitted drawing', async () => {
  const {column, remove} = await shown(flowchart, 300);
  await topToBottom(column);
  const fitted = drawnWidth(column);
  column.style.display = 'none';
  // Hidden for longer than a change of width takes to count.
  await new Promise((done) => setTimeout(done, 400));
  column.style.display = '';
  const widths: number[] = [];
  for (let frame = 0; frame < 30; frame++) {
    await new Promise((done) => requestAnimationFrame(done));
    widths.push(drawnWidth(column));
  }
  expect(new Set(widths)).toEqual(new Set([fitted]));
  remove();
});

test('a sequence diagram fits a narrow column', async () => {
  const {column, remove} = await shown(sequence, 300);
  expect(drawing(column).width).toBeLessThanOrEqual(300);
  expect(document.scrollingElement?.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  remove();
});

test('rendered on a server at no width, it hydrates as it was, then draws again at its column’s', async () => {
  const engine = peleDiagrams(async () => pele);
  // Drawn before, as an engine the server shares with the page has it at once.
  await engine.draw(flowchart);
  const components = {
    diagram: (props: MarkdownDiagramProps) => createElement(Diagram, {...props, engine}),
  };
  const element = createElement(Markdown, {
    text: `\`\`\`mermaid\n${flowchart}\n\`\`\``,
    components,
  });
  const column = document.createElement('div');
  column.style.inlineSize = '300px';
  column.innerHTML = renderToString(element);
  document.body.append(column);
  // Served at its own size, running left to right.
  expect(drawing(column).width).toBeGreaterThan(drawing(column).height);
  const sources: string[] = [];
  const watch = new MutationObserver(() => {
    if (column.querySelector('pre') !== null) sources.push('source');
  });
  watch.observe(column, {childList: true, subtree: true});
  const logged = vi.spyOn(console, 'error');
  const root = hydrateRoot(column, element);
  await vi.waitFor(() => expect(drawing(column).height).toBeGreaterThan(drawing(column).width), {
    timeout: 15_000,
  });
  watch.disconnect();
  expect(logged).not.toHaveBeenCalled();
  expect(sources).toEqual([]);
  logged.mockRestore();
  root.unmount();
  column.remove();
});
