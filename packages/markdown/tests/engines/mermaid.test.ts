// `mermaidDiagrams` with a Mermaid of its own: what it gives Mermaid, what stays as written, which
// errors it reports, and what it changes in Mermaid's SVG. tests/browser/mermaid.test.ts draws with
// Mermaid itself, and reads Elanor's tokens from a page.
import {afterEach, expect, test, vi} from 'vitest';

import {
  mermaidDiagrams,
  type Mermaid,
  type MermaidConfig,
  type MermaidScheme,
} from '../../src/engines/index.ts';
import {withoutRejected} from '../../src/engines/mermaid-markup.ts';

/** Elanor's tokens in each scheme, as a page has them: a text color of each. */
const theme = async (scheme: MermaidScheme) => ({
  textColor: scheme === 'light' ? '#1a334d' : '#e6e6e6',
  darkMode: scheme === 'dark',
  fontFamily: '"Inter Variable", sans-serif',
  fontSize: '14px' as const,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A page that takes HTML as a string: the engines draw only in one. */
function stubPage() {
  vi.stubGlobal('document', {createElement: () => ({innerHTML: ''})});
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
  expect(await mermaidDiagrams(load, {theme}).light.draw('flowchart LR\n  A --> B')).toBeNull();
  expect(load).not.toHaveBeenCalled();
});

test('Mermaid draws safely, in Elanor’s tokens in the engine’s scheme', async () => {
  stubPage();
  const {mermaid, configs} = fakeMermaid();
  const engine = mermaidDiagrams(async () => mermaid, {theme}).light;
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
  expect(config?.themeVariables).toMatchObject({textColor: '#1a334d', darkMode: false});
});

test('the engine configures Mermaid before each diagram, as another may have', async () => {
  stubPage();
  const {mermaid, calls} = fakeMermaid();
  const engine = mermaidDiagrams(async () => mermaid, {theme}).light;
  await engine.draw('a');
  await engine.draw('b');
  // In development, loading Mermaid draws its version.
  expect(calls).toEqual(['configure', 'draw info', 'configure', 'draw a', 'configure', 'draw b']);
});

test('a source Mermaid can’t parse or draw stays as written; other errors are reported', async () => {
  stubPage();
  const unparsed = fakeMermaid({parse: async () => false});
  expect(
    await mermaidDiagrams(async () => unparsed.mermaid, {theme}).light.draw('nonsense'),
  ).toBeNull();
  expect(unparsed.mermaid.render).not.toHaveBeenCalledWith(expect.anything(), 'nonsense');

  const undrawn = fakeMermaid({
    render: async (_, source) => {
      if (source === 'info') return {svg: '<svg>v12.4.0</svg>'};
      throw new Error('Mermaid can’t lay this out');
    },
  });
  expect(
    await mermaidDiagrams(async () => undrawn.mermaid, {theme}).light.draw('graph TD'),
  ).toBeNull();

  const failure = new Error('broken');
  const broken = fakeMermaid({
    initialize: () => {
      throw failure;
    },
  });
  await expect(
    mermaidDiagrams(async () => broken.mermaid, {theme}).light.draw('graph TD'),
  ).rejects.toBe(failure);
});

test('on a page that refuses HTML as a string, only the page’s refusal blames the page', async () => {
  // A page that enforces Trusted Types without a default policy.
  vi.stubGlobal('document', {
    createElement: () => ({
      set innerHTML(_: string) {
        throw new TypeError('This document requires TrustedHTML assignment.');
      },
    }),
  });
  const failing = (error: Error) =>
    fakeMermaid({
      render: async (_, source) => {
        if (source === 'info') return {svg: '<svg>v12.4.0</svg>'};
        throw error;
      },
    }).mermaid;
  // Mermaid failing to lay a source out stays quiet, as on any page.
  expect(
    await mermaidDiagrams(async () => failing(new Error('can’t lay this out')), {theme}).light.draw(
      'graph TD',
    ),
  ).toBeNull();
  // The page refusing Mermaid's HTML is reported.
  await expect(
    mermaidDiagrams(async () => failing(new TypeError('refused')), {theme}).light.draw('graph TD'),
  ).rejects.toThrow('default policy');
});

test('a load that failed loads again for the next diagram', async () => {
  stubPage();
  const failure = new Error('offline');
  const {mermaid} = fakeMermaid();
  const load = vi
    .fn<() => Promise<Mermaid>>()
    .mockRejectedValueOnce(failure)
    .mockResolvedValue(mermaid);
  const engine = mermaidDiagrams(load, {theme}).light;
  await expect(engine.draw('a')).rejects.toBe(failure);
  expect(await engine.draw('a')).not.toBeNull();
  expect(load).toHaveBeenCalledTimes(2);
});

test('a source longer than Mermaid draws stays as written', async () => {
  stubPage();
  const {mermaid} = fakeMermaid();
  expect(
    await mermaidDiagrams(async () => mermaid, {theme}).dark.draw('a'.repeat(50_001)),
  ).toBeNull();
  expect(mermaid.parse).not.toHaveBeenCalled();
});

test('each drawing has its own id, and each pair of engines its own start', async () => {
  stubPage();
  const {mermaid} = fakeMermaid();
  const one = mermaidDiagrams(async () => mermaid, {theme});
  const other = mermaidDiagrams(async () => mermaid, {theme});
  await one.light.draw('a');
  await one.dark.draw('a');
  await other.light.draw('a');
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
  const {light, dark} = mermaidDiagrams(async () => mermaid, {theme});
  await Promise.all([light.draw('a'), dark.draw('b')]);
  expect(warn).toHaveBeenCalledOnce();
  expect(warn.mock.calls[0]?.[0]).toContain('Mermaid 12, not 11.2.0');
});

test('the two engines draw one diagram at a time, each in its own colors', async () => {
  stubPage();
  // Mermaid's configuration is the page's: a drawing has the colors configured last, and parsing
  // takes a while, as it loads what the kind of diagram needs.
  let configured: MermaidConfig | undefined;
  const {mermaid} = fakeMermaid({
    initialize: (config) => {
      configured = config;
    },
    parse: async () => {
      await new Promise((done) => setTimeout(done, 5));
      return {diagramType: 'flowchart'};
    },
    render: async (id, source) => ({
      svg:
        source === 'info'
          ? '<svg>v12.4.0</svg>'
          : `<svg id="${id}"><text fill="${configured?.themeVariables.textColor}">${source}</text></svg>`,
    }),
  });
  const {light, dark} = mermaidDiagrams(async () => mermaid, {theme});
  const drawn = await Promise.all([light.draw('a'), dark.draw('b'), light.draw('c')]);
  expect(drawn.map((svg) => /fill="([^"]*)"/.exec(svg ?? '')?.[1])).toEqual([
    '#1a334d',
    '#e6e6e6',
    '#1a334d',
  ]);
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

test('a theme it can’t read yet draws in Mermaid’s own colors, and the engine doesn’t keep it', async () => {
  stubPage();
  const {mermaid, configs} = fakeMermaid();
  let readable = false;
  const {light} = mermaidDiagrams(async () => mermaid, {
    theme: async (scheme) => (readable ? theme(scheme) : null),
  });
  expect(await light.draw('a')).toMatch(/^<svg /);
  expect(configs.at(-1)?.themeVariables).toEqual({
    darkMode: false,
    fontFamily: 'sans-serif',
    fontSize: '14px',
  });
  expect(light.peek('a')).toBeUndefined();

  readable = true;
  await light.draw('a');
  expect(configs.at(-1)?.themeVariables).toMatchObject({textColor: '#1a334d'});
  expect(light.peek('a')).toMatch(/^<svg /);
});

test('once a theme couldn’t be read, the diagrams waiting with it don’t read it again', async () => {
  stubPage();
  const {mermaid} = fakeMermaid();
  const read = vi.fn<(scheme: MermaidScheme) => Promise<null>>(async () => null);
  const {light, dark} = mermaidDiagrams(async () => mermaid, {theme: read});
  await Promise.all([light.draw('a'), dark.draw('b'), light.draw('c')]);
  // Once for the three diagrams: Mermaid's version, which it draws first in development, needs no
  // theme.
  expect(read).toHaveBeenCalledOnce();
  // A diagram after them reads it again.
  await light.draw('d');
  expect(read).toHaveBeenCalledTimes(2);
});
