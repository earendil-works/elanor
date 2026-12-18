// @vitest-environment jsdom
// Formulas, diagrams and code drawn by engines: the source until the engine answers, then the
// drawing; what the engine has at once shows on the next mount without waiting. Without an
// engine, each shows its source, as the server renders it.
import type {HighlightedLines} from '@earendil-works/elanor-react';
import katex from 'katex';
import * as pele from 'pele/lazy';
import {act, Activity, Profiler, type ReactElement} from 'react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';

import {
  diagramEngine,
  highlighterEngine,
  katexMath,
  mathEngine,
  peleDiagrams,
  type DiagramDrawer,
  type DiagramEngine,
  type Highlighter,
  type HighlighterEngine,
  type MathEngine,
  type MathRenderer,
} from '../../src/engines/index.ts';
import {
  CodeBlock,
  Diagram,
  Formula,
  Markdown,
  MarkdownEnginesProvider,
  type MarkdownCodeBlockProps,
  type MarkdownDiagramProps,
  type MarkdownEngines,
  type MarkdownMathProps,
} from '../../src/react/index.ts';
import {mount, settle} from './client.tsx';
import {html} from './support.tsx';

beforeEach(() => {
  vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const stateOf = (container: HTMLElement) =>
  container.querySelector('[data-state]')?.getAttribute('data-state');

/** A promise and the function that resolves it, for an engine that answers when a test says. */
function later<Value>() {
  let resolve: (value: Value) => void = () => {};
  const promise = new Promise<Value>((done) => {
    resolve = done;
  });
  return {promise, resolve};
}

/** `element` as the server renders it, parsed into a page. */
function served(element: ReactElement) {
  const page = document.createElement('div');
  page.innerHTML = html(element);
  return page;
}

test('without an engine, each part shows its source, with a copy button where it’s code', () => {
  const open = served(<CodeBlock code={'a\nb\nc'} language="js" open />);
  // While open, its complete lines are marked, and the line being written isn't.
  expect(
    [...open.querySelectorAll('code > span')].map((line) =>
      line.hasAttribute('data-line-complete'),
    ),
  ).toEqual([true, true, false]);
  expect(open.querySelector('button')?.getAttribute('aria-label')).toBe('Copy');
  expect(open.querySelector('button')?.getAttribute('data-elanor-copy-value')).toBe('a\nb\nc');
  const closed = served(<CodeBlock code={'a\nb'} language="js" open={false} />);
  expect(closed.querySelector('code')?.textContent).toBe('a\nb');
  expect(closed.querySelector('[data-line-complete]')).toBeNull();

  const formulas = [
    served(<Formula tex="x^2" layout="inline" />),
    served(<Formula tex="z" layout="display" />),
  ].map((page) => page.firstElementChild);
  // A copy gives each formula as its TeX with its delimiters.
  expect(formulas.map((formula) => formula?.getAttribute('data-tex'))).toEqual(['$x^2$', '$$z$$']);
  expect(formulas.map((formula) => formula?.getAttribute('data-state'))).toEqual([
    'source',
    'source',
  ]);
  expect(formulas.map((formula) => formula?.querySelector('code')?.textContent)).toEqual([
    'x^2',
    'z',
  ]);

  const diagram = served(<Diagram source="graph TD" />);
  expect(diagram.querySelector('[data-code-snippet]')?.getAttribute('data-state')).toBe('source');
  expect(diagram.querySelector('code')?.textContent).toBe('graph TD');
  expect(diagram.querySelector('button')?.getAttribute('aria-label')).toBe('Copy');
});

test('a formula whose HTML marks a style itself shows its TeX, reported once', async () => {
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const engine = mathEngine(async () => () => '<b data-markdown-style="0">x</b>');
  const shown = await mount(<Formula tex="x" layout="inline" engine={engine} />);
  await settle();
  expect(shown.container.querySelector('[data-tex]')?.getAttribute('data-state')).toBe('source');
  expect(shown.container.querySelector('code')?.textContent).toBe('x');
  expect(reported).toHaveBeenCalledTimes(1);
  await shown.unmount();
  vi.unstubAllGlobals();
});

test('a formula shows its TeX until the renderer loads, and draws at once on the next mount', async () => {
  const render = vi.fn<MathRenderer>((tex, layout) => `<b>${layout}:${tex}</b>`);
  const load = vi.fn<() => Promise<MathRenderer>>(async () => render);
  const engine = mathEngine(load);

  const first = await mount(<Formula tex="x^2" layout="inline" engine={engine} />);
  await settle();
  expect(first.container.innerHTML).toMatch(
    /^<span class="[^"]*" data-tex="\$x\^2\$" data-state="drawn" data-reveal="whole"><b>inline:x\^2<\/b><\/span>$/,
  );
  await first.unmount();

  // The first render of the next mount, before any effect, is already drawn.
  expect(html(<Formula tex="y" layout="inline" engine={engine} />)).toBe(
    '<span data-tex="$y$" data-state="drawn" data-reveal="whole"><b>inline:y</b></span>',
  );
  expect(load).toHaveBeenCalledTimes(1);
});

test('a code block, a table and a formula on its own fade at an edge with more to scroll to', async () => {
  const engine = mathEngine(async () => (tex) => `<b>${tex}</b>`);
  const shown = await mount(
    <>
      <CodeBlock code="a" language={null} open={false} />
      <Markdown text={'| a |\n| - |\n| b |'} />
      <Formula tex="x" layout="display" engine={engine} />
    </>,
  );
  await settle();
  const faded = [
    '[data-code-snippet] [data-fade] pre',
    '[data-fade] table',
    '[data-tex] [data-fade]',
  ];
  expect(faded.map((parts) => shown.container.querySelectorAll(parts).length)).toEqual([1, 1, 1]);
  await shown.unmount();
});

test('while the renderer loads, the TeX shows as inline code', async () => {
  const renderer = later<MathRenderer>();
  const engine = mathEngine(() => renderer.promise);
  const mounted = await mount(<Formula tex="y" layout="display" engine={engine} />);
  expect(mounted.container.innerHTML).toMatch(
    /^<span class="[^"]*" data-tex="\$\$y\$\$" data-state="loading" data-reveal="whole"><code[^>]*>y<\/code><\/span>$/,
  );
  renderer.resolve(() => '<i>y</i>');
  await settle();
  expect(stateOf(mounted.container)).toBe('drawn');
  await mounted.unmount();
});

test('TeX the renderer can’t draw stays as written', async () => {
  const engine = mathEngine(async () => () => null);
  const mounted = await mount(<Formula tex="\bad" layout="inline" engine={engine} />);
  await settle();
  expect(stateOf(mounted.container)).toBe('source');
  expect(mounted.container.textContent).toBe('\\bad');
  await mounted.unmount();
});

test('a failed load or render keeps the source and reports the error once', async () => {
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const offline = new Error('offline');
  const failed = await mount(
    <Formula tex="z" layout="inline" engine={mathEngine(() => Promise.reject(offline))} />,
  );
  await settle();
  expect(stateOf(failed.container)).toBe('source');
  expect(reported).toHaveBeenCalledWith(offline);
  await failed.unmount();

  // A renderer that throws, also when drawing at once on mount, is reported and not rethrown.
  const broken = new Error('broken');
  const engine = mathEngine(async () => () => {
    throw broken;
  });
  await engine.draw('w', 'inline').catch(() => null);
  reported.mockClear();
  const throwing = await mount(<Formula tex="w" layout="inline" engine={engine} />);
  await settle();
  expect(stateOf(throwing.container)).toBe('source');
  expect(reported).toHaveBeenCalledExactlyOnceWith(broken);
  await throwing.unmount();
});

test('a diagram shows its source as a code block until drawn, and when it can’t be', async () => {
  const drawings = new Map<string, ReturnType<typeof later<string | null>>>();
  const engine = diagramEngine((source) => {
    const drawing = later<string | null>();
    drawings.set(source, drawing);
    return drawing.promise;
  });
  const drawn = await mount(<Diagram source="graph TD" engine={engine} />);
  expect(drawn.container.querySelector('[data-code-snippet]')?.getAttribute('data-state')).toBe(
    'loading',
  );
  drawings.get('graph TD')?.resolve('<svg></svg>');
  await settle();
  expect(drawn.container.innerHTML).toMatch(
    /^<figure class="[^"]*" style="contain: paint;" role="img" aria-label="Diagram" data-state="drawn" data-reveal="whole"><svg><\/svg><\/figure>$/,
  );
  await drawn.unmount();

  const notDrawn = await mount(<Diagram source="nonsense" engine={engine} />);
  await settle();
  drawings.get('nonsense')?.resolve(null);
  await settle();
  expect(notDrawn.container.querySelector('[data-code-snippet]')?.getAttribute('data-state')).toBe(
    'source',
  );
  expect(notDrawn.container.querySelector('code')?.textContent).toBe('nonsense');
  await notDrawn.unmount();
});

test('a diagram drawn before shows at once on mount, but only from its own engine', async () => {
  const draw = vi.fn<DiagramDrawer>(async (source) => `<svg data-source="${source}"></svg>`);
  const engine = diagramEngine(draw);
  await engine.draw('a');

  // The first render, before any effect.
  expect(html(<Diagram source="a" engine={engine} />)).toBe(
    '<figure style="contain:paint" role="img" aria-label="Diagram" data-state="drawn" data-reveal="whole"><svg data-source="a"></svg></figure>',
  );
  const other = served(<Diagram source="a" engine={diagramEngine(draw)} />);
  expect(
    other.querySelector(
      ':scope > div[data-code-snippet][data-state="loading"][data-reveal="with-next"]',
    ),
  ).not.toBeNull();
  expect(draw).toHaveBeenCalledTimes(1);
});

test('a drawing that arrives after its source changed is dropped', async () => {
  const drawings = new Map<string, ReturnType<typeof later<string>>>();
  const engine = diagramEngine((source) => {
    const drawing = later<string>();
    drawings.set(source, drawing);
    return drawing.promise;
  });
  const mounted = await mount(<Diagram source="a" engine={engine} />);
  await settle();
  await mounted.render(<Diagram source="b" engine={engine} />);
  await settle();
  drawings.get('b')?.resolve('<svg data-b=""></svg>');
  await settle();
  drawings.get('a')?.resolve('<svg data-a=""></svg>');
  await settle();
  expect(mounted.container.querySelector('svg')?.hasAttribute('data-b')).toBe(true);
  await mounted.unmount();
});

/** What shows once 100 ms pass, as a draft's colors do when no text comes after it. */
const lateColors = () => act(async () => vi.advanceTimersByTime(100));

const colorsOf = (code: string): HighlightedLines =>
  code.split('\n').map((line) => [{content: line, color: 'red'}]);

test('a finished code block keeps its colors in the engine, an open one doesn’t', async () => {
  const highlighter = vi.fn<Highlighter<HighlightedLines>>(async (code) => colorsOf(code));
  const engine = highlighterEngine(highlighter);
  const colored = (container: HTMLElement) => container.querySelectorAll('code [style]').length;

  const open = await mount(<CodeBlock code={'a\nb'} language="js" open highlighter={engine} />);
  await settle();
  await lateColors();
  // Only the complete line is colored, and the engine doesn't keep it.
  expect(colored(open.container)).toBe(1);
  expect(engine.peek('a', 'js')).toBeUndefined();

  await open.render(<CodeBlock code={'a\nb'} language="js" open={false} highlighter={engine} />);
  await settle();
  expect(colored(open.container)).toBe(2);
  await open.unmount();
  expect(highlighter).toHaveBeenCalledTimes(2);

  // The finished block shows its colors on the first render of the next mount, before any effect.
  expect(html(<CodeBlock code={'a\nb'} language="js" open={false} highlighter={engine} />)).toMatch(
    /<pre><code><span><span style="color:red">a<\/span>\n<\/span>/,
  );
  expect(highlighter).toHaveBeenCalledTimes(2);
});

test('an open block has one draft on its way, whose colors come with the next text or 100 ms after the first draft back that hasn’t shown', async () => {
  const drafts: {code: string; resolve: (lines: HighlightedLines | null) => void}[] = [];
  const engine = highlighterEngine<HighlightedLines>((code) => {
    const draft = later<HighlightedLines | null>();
    drafts.push({code, resolve: draft.resolve});
    return draft.promise;
  });
  const colored = (container: HTMLElement) => container.querySelectorAll('code [style]').length;
  const block = (code: string) => <CodeBlock code={code} language="js" open highlighter={engine} />;

  const mounted = await mount(block('a\n'));
  await settle();
  await mounted.render(block('a\nb\n'));
  await mounted.render(block('a\nb\nc\nd'));
  await settle();
  expect(drafts.map((draft) => draft.code)).toEqual(['a']);

  drafts[0]?.resolve(colorsOf('a'));
  await settle();
  // `a\nb` never colors on its own: the next draft is the code as it is now.
  expect(drafts.map((draft) => draft.code)).toEqual(['a', 'a\nb\nc']);
  // The colors wait for the text that comes next, and show with it.
  expect(colored(mounted.container)).toBe(0);
  await mounted.render(block('a\nb\nc\nde'));
  expect(colored(mounted.container)).toBe(1);

  drafts[1]?.resolve(colorsOf('a\nb\nc'));
  await settle();
  expect(colored(mounted.container)).toBe(1);
  // No text comes: they show on their own.
  await lateColors();
  expect(colored(mounted.container)).toBe(3);
  expect(drafts).toHaveLength(2);

  await mounted.render(block('a\nb\nc\nde\nf\n'));
  await mounted.render(block('a\nb\nc\nde\nf\ng\n'));
  drafts[2]?.resolve(colorsOf('a\nb\nc\nde\nf'));
  await settle();
  // The next draft comes back before the first has shown: it shows by that one's time.
  await act(async () => vi.advanceTimersByTime(90));
  drafts[3]?.resolve(colorsOf('a\nb\nc\nde\nf\ng'));
  await settle();
  await act(async () => vi.advanceTimersByTime(10));
  expect(colored(mounted.container)).toBe(6);
  await mounted.unmount();
});

test('a queued highlighter that throws is reported once and the next language still gets colors', async () => {
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const failure = new Error('broken highlighter');
  const first = later<HighlightedLines>();
  const engine = highlighterEngine<HighlightedLines>((code, language) => {
    if (code === 'a') return first.promise;
    if (language === 'js') throw failure;
    return Promise.resolve(colorsOf(code));
  });
  const block = (code: string, language: string) => (
    <CodeBlock code={code} language={language} open highlighter={engine} />
  );
  const mounted = await mount(block('a\n', 'js'));
  await mounted.render(block('a\nb\n', 'js'));
  first.resolve(colorsOf('a'));
  await settle();
  await mounted.render(block('body {}\n', 'css'));
  await lateColors();
  expect(mounted.container.querySelector('code [style]')?.textContent).toBe('body {}');
  expect(reported).toHaveBeenCalledExactlyOnceWith(failure);
  await mounted.unmount();
});

test('revealing a code block highlights the current text without requesting the old text again', async () => {
  const first = later<HighlightedLines>();
  const highlighter = vi.fn<Highlighter<HighlightedLines>>(async (code) =>
    code === 'old' ? first.promise : colorsOf(code),
  );
  const engine = highlighterEngine(highlighter);
  const block = (mode: 'visible' | 'hidden', code: string) => (
    <Activity mode={mode}>
      <CodeBlock code={code} language="js" open highlighter={engine} />
    </Activity>
  );

  const mounted = await mount(block('visible', 'old\n'));
  await mounted.render(block('hidden', 'old\n'));
  first.resolve(colorsOf('old'));
  await settle();
  await mounted.render(block('visible', 'new\n'));
  await lateColors();
  expect(highlighter.mock.calls).toEqual([
    ['old', 'js'],
    ['new', 'js'],
  ]);
  expect(mounted.container.querySelector('code [style]')?.textContent).toBe('new');
  await mounted.unmount();
});

test('a draft that comes back once its block is closed takes no render', async () => {
  const drafts: ((lines: HighlightedLines | null) => void)[] = [];
  const engine: HighlighterEngine<HighlightedLines> = {
    highlight: async (code) => colorsOf(code),
    draft: () => {
      const draft = later<HighlightedLines | null>();
      drafts.push(draft.resolve);
      return draft.promise;
    },
    peek: () => undefined,
  };
  let commits = 0;
  const block = (code: string, open: boolean) => (
    <Profiler id="block" onRender={() => commits++}>
      <CodeBlock code={code} language="js" open={open} highlighter={engine} />
    </Profiler>
  );
  const mounted = await mount(block('a\n', true));
  await settle();
  expect(drafts).toHaveLength(1);
  await mounted.render(block('a\nb', false));
  await settle();
  expect(mounted.container.querySelectorAll('code [style]')).toHaveLength(2);
  const finished = commits;
  drafts[0]?.(colorsOf('a'));
  await settle();
  await lateColors();
  expect(commits).toBe(finished);
  await mounted.unmount();
});

test('an open block in a language the highlighter doesn’t color drafts once', async () => {
  const highlighter = vi.fn<Highlighter<HighlightedLines>>(async () => null);
  const engine = highlighterEngine(highlighter);
  const block = (code: string) => <CodeBlock code={code} language="x" open highlighter={engine} />;
  const mounted = await mount(block('a\n'));
  await settle();
  await mounted.render(block('a\nb\n'));
  await settle();
  await mounted.render(block('a\nb\nc\n'));
  await settle();
  expect(highlighter).toHaveBeenCalledOnce();
  await mounted.unmount();
});

/**
 * Engines that are Elanor's interfaces and nothing more, each drawing at once and marking what it
 * drew with `color`.
 */
function fakeEngines(color: string) {
  const formula = (tex: string) => `<b data-by="${color}">${tex}</b>`;
  const drawing = () => `<svg data-by="${color}"></svg>`;
  const lines = (code: string) => code.split('\n').map((line) => [{content: line, color}]);
  const math: MathEngine = {draw: async (tex) => formula(tex), peek: formula};
  const diagram: DiagramEngine = {draw: async () => drawing(), peek: drawing};
  const highlighter: HighlighterEngine<HighlightedLines> = {
    highlight: async (code) => lines(code),
    draft: async (code) => lines(code),
    peek: lines,
  };
  return {math, diagram, highlighter};
}

const red = fakeEngines('red');
const blue = fakeEngines('blue');

/** A part of each kind with its own engine, blue. */
const blueParts = {
  math: (props: MarkdownMathProps) => <Formula {...props} engine={blue.math} />,
  diagram: (props: MarkdownDiagramProps) => <Diagram {...props} engine={blue.diagram} />,
  codeBlock: (props: MarkdownCodeBlockProps) => (
    <CodeBlock {...props} highlighter={blue.highlighter} />
  ),
};

const drawnText = '$y$\n\n```mermaid\ngraph TD\n```\n\n```js\na\n```';

/**
 * Which engine drew the formula, the diagram and the code on the server, `source` for none: the
 * text inside `providers`, the first outermost, with `components`.
 */
function drawnBy(providers: readonly MarkdownEngines[], components?: typeof blueParts) {
  const page = served(
    providers.reduceRight(
      (inside, engines) => (
        <MarkdownEnginesProvider engines={engines}>{inside}</MarkdownEnginesProvider>
      ),
      <Markdown text={drawnText} components={components} />,
    ),
  );
  return {
    formula: page.querySelector('[data-tex] [data-by]')?.getAttribute('data-by') ?? 'source',
    diagram: page.querySelector('figure [data-by]')?.getAttribute('data-by') ?? 'source',
    code: page.querySelector<HTMLElement>('code [style]')?.style.color ?? 'source',
  };
}

test.each<[string, MarkdownEngines[], typeof blueParts | undefined, ReturnType<typeof drawnBy>]>([
  [
    'no provider: the sources',
    [],
    undefined,
    {formula: 'source', diagram: 'source', code: 'source'},
  ],
  ['the provider’s engines', [red], undefined, {formula: 'red', diagram: 'red', code: 'red'}],
  [
    'the nearest provider’s engines, the sources for the ones it leaves out',
    [red, {math: blue.math}],
    undefined,
    {formula: 'blue', diagram: 'source', code: 'source'},
  ],
  [
    'the nearest provider’s engines, the source for an undefined one',
    [red, {math: undefined, diagram: blue.diagram, highlighter: blue.highlighter}],
    undefined,
    {formula: 'source', diagram: 'blue', code: 'blue'},
  ],
  [
    'a part’s own engine before the provider’s',
    [red],
    blueParts,
    {formula: 'blue', diagram: 'blue', code: 'blue'},
  ],
])('the default parts draw with %s', (_, providers, components, expected) => {
  expect(drawnBy(providers, components)).toEqual(expected);
});

test('KaTeX and Pele, through Elanor’s adapters, draw from the provider', async () => {
  const math = katexMath(async () => katex);
  const diagram = peleDiagrams(async () => pele);
  await math.draw('y', 'inline');
  await diagram.draw('graph TD');
  const page = served(
    <MarkdownEnginesProvider engines={{math, diagram}}>
      <Markdown text={drawnText} />
    </MarkdownEnginesProvider>,
  );
  // KaTeX's MathML and Pele's SVG: the server's HTML, its class names taken out.
  expect({
    formula: page.querySelector('[data-tex] annotation')?.textContent,
    diagram: page.querySelector('figure[data-state="drawn"] svg[viewBox]') !== null,
  }).toEqual({formula: 'y', diagram: true});
});
