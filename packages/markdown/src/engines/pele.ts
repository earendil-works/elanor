import {diagramEngine, type DiagramEngine} from './diagram.ts';
import type {EngineOptions} from './kept.ts';
import {loadedOnce} from './once.ts';
import {inDevelopment, warnIfUntested} from './untested.ts';

/** The Pele version `peleDiagrams` is tested with; another warns in development. */
const testedPele = '1';

/** The options `peleDiagrams` gives Pele. */
export interface PeleOptions {
  /** The size of a diagram's text, in pixels: Elanor's interface text. */
  readonly fontSize: 14;
  /** Only links to web and mail addresses, as in the text around the diagram. */
  readonly linkSchemes: ['http', 'https', 'mailto'];
  /** No pictures: a diagram loads nothing from elsewhere. */
  readonly images: false;
}

/** What `peleDiagrams` uses of Pele: its `pele/lazy` module. Tested with Pele 1.13. */
export interface Pele {
  readonly renderAsync: (source: string, options: PeleOptions) => Promise<{readonly svg: string}>;
  readonly PeleError: abstract new (...args: never) => Error;
}

const options: PeleOptions = {
  fontSize: 14,
  linkSchemes: ['http', 'https', 'mailto'],
  images: false,
};

/** Pele's `info` diagram is its name and version. */
async function versionOf(pele: Pele): Promise<string | undefined> {
  const {svg} = await pele.renderAsync('info', options);
  return /\bv(\d+\.\d+\.\d+)\b/.exec(svg)?.[1];
}

/**
 * A diagram engine drawing with Pele, which `load` loads when a diagram first needs it, such as
 * `() => import('pele/lazy')`. Pele loads each kind of diagram when one first needs it. A source
 * Pele can't draw stays as written; any other error is reported. Pele's CSS variables
 * (`--pele-fg`, …) color the drawing.
 */
export function peleDiagrams(load: () => Promise<Pele>, kept?: EngineOptions): DiagramEngine {
  const library = loadedOnce(async () => {
    const pele = await load();
    if (inDevelopment()) {
      warnIfUntested('Pele', await versionOf(pele).catch(() => undefined), testedPele);
    }
    return pele;
  });

  return diagramEngine(async (source) => {
    const pele = await library.get();
    try {
      return (await pele.renderAsync(source, options)).svg;
    } catch (error) {
      if (error instanceof pele.PeleError) return null;
      throw error;
    }
  }, kept);
}
