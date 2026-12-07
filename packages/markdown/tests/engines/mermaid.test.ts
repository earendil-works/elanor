// `mermaidDiagrams` with a Mermaid of its own: what it gives Mermaid, what stays as written, which
// errors it reports, and what it changes in Mermaid's SVG. tests/browser/mermaid.test.ts draws with
// Mermaid itself.
import {afterEach, expect, test, vi} from 'vitest';

import {mermaidDiagrams, type Mermaid, type MermaidConfig} from '../../src/engines/index.ts';
import {withoutRejected} from '../../src/engines/mermaid-markup.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A page whose text color token is `color(srgb 0.1 0.2 0.3)`, without Elanor's other tokens. */
function stubPage() {
  const probe = {style: {color: '', fontFamily: ''}, remove: vi.fn<() => void>()};
  vi.stubGlobal('document', {createElement: () => probe, body: {append: () => {}}});
  vi.stubGlobal('getComputedStyle', (element: typeof probe) => ({
    color: element.style.color.includes('--semantic-color-text-primary,')
      ? 'color(srgb 0.1 0.2 0.3)'
      : 'color(srgb 0 0 0 / 0)',
    fontFamily: element.style.fontFamily === '' ? 'serif' : '"Inter Variable", sans-serif',
  }));
  return probe;
}

/** A Mermaid that draws each source as an SVG of it, and records what it's given. */
function fakeMermaid({
  initialize = () => {},
  parse = async () => ({diagramType: 'flowchart'}),
  render = async (id, source) => ({
    svg: source === 'info' ? '<svg>v12.4.0</svg>' : `<svg id="${id}"><text>${source}</text></svg>`,
  }),
}: Partial<Mermaid> = {}) {
  const configs: MermaidConfig[] = [];
  const calls: string[] = [];
  const mermaid = {
    initialize: vi.fn<Mermaid['initialize']>((config) => {
      configs.push(config);
      calls.push('configure');
      initialize(config);
    }),
    parse: vi.fn<Mermaid['parse']>(parse),
    render: vi.fn<Mermaid['render']>((id, source) => {
      calls.push(`draw ${source}`);
      return render(id, source);
    }),
  };
  return {mermaid, configs, calls};
}

test('without a page, a diagram stays as written and Mermaid isn’t loaded', async () => {
  const load = vi.fn<() => Promise<Mermaid>>(async () => fakeMermaid().mermaid);
  expect(await mermaidDiagrams(load).draw('flowchart LR\n  A --> B')).toBeNull();
  expect(load).not.toHaveBeenCalled();
});

test('Mermaid draws safely, in Elanor’s tokens as the page has them', async () => {
  stubPage();
  const {mermaid, configs} = fakeMermaid();
  const engine = mermaidDiagrams(async () => mermaid);
  expect(await engine.draw('flowchart LR\n  A --> B')).toMatch(/^<svg id="mermaid-/);
  const config = configs.at(-1);
  expect(config).toMatchObject({
    startOnLoad: false,
    securityLevel: 'strict',
    htmlLabels: false,
    look: 'classic',
    theme: 'base',
    fontFamily: '"Inter Variable", sans-serif',
    fontSize: 14,
    suppressErrorRendering: true,
  });
  // The source's directives can't change what keeps it safe, nor Elanor's look.
  expect(config?.secure).toEqual(
    expect.arrayContaining(['securityLevel', 'htmlLabels', 'themeCSS', 'themeVariables', 'look']),
  );
  // A token the page has, as hexadecimal; Mermaid's own color for one it hasn't.
  expect(config?.themeVariables).toMatchObject({textColor: '#1a334d', darkMode: false});
  expect(config?.themeVariables).not.toHaveProperty('background');
});

test('the engine configures Mermaid before each diagram, as another may have', async () => {
  stubPage();
  const {mermaid, calls} = fakeMermaid();
  const engine = mermaidDiagrams(async () => mermaid);
  await engine.draw('a');
  await engine.draw('b');
  // In development, loading Mermaid draws its version.
  expect(calls).toEqual(['configure', 'draw info', 'configure', 'draw a', 'configure', 'draw b']);
});

test('a source Mermaid can’t parse or draw stays as written; other errors are reported', async () => {
  stubPage();
  const unparsed = fakeMermaid({parse: async () => false});
  expect(await mermaidDiagrams(async () => unparsed.mermaid).draw('nonsense')).toBeNull();
  expect(unparsed.mermaid.render).not.toHaveBeenCalledWith(expect.anything(), 'nonsense');

  const undrawn = fakeMermaid({
    render: async (_, source) => {
      if (source === 'info') return {svg: '<svg>v12.4.0</svg>'};
      throw new Error('Mermaid can’t lay this out');
    },
  });
  expect(await mermaidDiagrams(async () => undrawn.mermaid).draw('graph TD')).toBeNull();

  const failure = new Error('broken');
  const broken = fakeMermaid({
    initialize: () => {
      throw failure;
    },
  });
  await expect(mermaidDiagrams(async () => broken.mermaid).draw('graph TD')).rejects.toBe(failure);
});

test('a load that failed loads again for the next diagram', async () => {
  stubPage();
  const failure = new Error('offline');
  const {mermaid} = fakeMermaid();
  const load = vi
    .fn<() => Promise<Mermaid>>()
    .mockRejectedValueOnce(failure)
    .mockResolvedValue(mermaid);
  const engine = mermaidDiagrams(load);
  await expect(engine.draw('a')).rejects.toBe(failure);
  expect(await engine.draw('a')).not.toBeNull();
  expect(load).toHaveBeenCalledTimes(2);
});

test('a source longer than Mermaid draws stays as written', async () => {
  stubPage();
  const {mermaid} = fakeMermaid();
  expect(await mermaidDiagrams(async () => mermaid).draw('a'.repeat(50_001))).toBeNull();
  expect(mermaid.parse).not.toHaveBeenCalled();
});

test('each drawing has its own id, and each engine its own start', async () => {
  stubPage();
  const {mermaid} = fakeMermaid();
  const one = mermaidDiagrams(async () => mermaid);
  const other = mermaidDiagrams(async () => mermaid);
  await one.draw('a');
  await one.draw('b');
  await other.draw('a');
  const ids = mermaid.render.mock.calls.map(([id]) => id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.every((id) => /^mermaid-[a-z\d]+-\d+$/.test(id))).toBe(true);
  expect(new Set(ids.map((id) => id.split('-')[1])).size).toBe(2);
});

test('in development, another Mermaid version warns once', async () => {
  stubPage();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const {mermaid} = fakeMermaid({
    render: async (id, source) => ({
      svg: source === 'info' ? '<svg>v11.2.0</svg>' : `<svg id="${id}"/>`,
    }),
  });
  const engine = mermaidDiagrams(async () => mermaid);
  await Promise.all([engine.draw('a'), engine.draw('b')]);
  expect(warn).toHaveBeenCalledOnce();
  expect(warn.mock.calls[0]?.[0]).toContain('Mermaid 12, not 11.2.0');
});

test('links go to web and mail addresses only; anything else is text', () => {
  expect(
    withoutRejected(
      '<svg id="m"><a xlink:href="https://example.com/"><text>1</text></a><a href="mailto:a@example.com"><text>2</text></a><a xlink:href="/relative"><text>3</text></a><a href="about:blank"><text>4</text></a><a href="tel:1"><text>5</text></a></svg>',
    ),
  ).toBe(
    '<svg id="m"><a xlink:href="https://example.com/"><text>1</text></a><a href="mailto:a@example.com"><text>2</text></a><a><text>3</text></a><a><text>4</text></a><a><text>5</text></a></svg>',
  );
});

test('a drawing loses its filters, animations and HTML text', () => {
  expect(
    withoutRejected(
      '<svg id="m"><style>#m{fill:red;}@keyframes dash{to{stroke-dashoffset:0;}}#m .a{animation:dash 1s;stroke:red}#m .b{fill:red; animation-name: dash; animation-duration:1s}#m .c{--edge-animation:dash}</style><defs><filter id="m-shadow"><feDropShadow dx="4"></feDropShadow></filter></defs><switch><foreignObject><div>Go</div></foreignObject><text>Go</text></switch></svg>',
    ),
  ).toBe(
    '<svg id="m"><style>#m{fill:red;}#m .a{stroke:red}#m .b{fill:red;  }#m .c{--edge-animation:dash}</style><defs></defs><text>Go</text></svg>',
  );
});
