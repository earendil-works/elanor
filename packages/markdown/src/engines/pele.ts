import {diagramEngine, type DiagramEngine, type DiagramEngineOptions} from './diagram.ts';
import {loadedOnce} from './once.ts';

/** The options `peleDiagrams` gives Pele. */
export interface PeleOptions {
  /** The size of a diagram's text, in pixels: Elanor's interface text. */
  readonly fontSize: 14;
  /** Only links to web and mail addresses, as in the text around the diagram. */
  readonly linkSchemes: ['http', 'https', 'mailto'];
  /** No pictures: a diagram loads nothing from elsewhere. */
  readonly images: false;
}

/**
 * What `peleDiagrams` uses of Pele: its `pele/lazy` module. Tested with Pele 1.13. `maxWidth`: the
 * column's width, which Pele fits the drawing to its own way, such as turning a diagram that runs
 * left to right to run top to bottom, below its breakpoint of 640 pixels.
 */
export interface Pele {
  readonly renderAsync: (
    source: string,
    options: PeleOptions & {readonly maxWidth?: number},
  ) => Promise<{readonly svg: string}>;
  readonly PeleError: abstract new (...args: never) => Error;
}

const options: PeleOptions = {
  fontSize: 14,
  linkSchemes: ['http', 'https', 'mailto'],
  images: false,
};

/**
 * A diagram engine drawing with Pele, which `load` loads when a diagram first needs it, such as
 * `() => import('pele/lazy')`. Pele loads each kind of diagram when one first needs it. A source
 * Pele can't draw stays as written; any other error is reported. Pele's CSS variables
 * (`--pele-fg`, …) color the drawing.
 */
export function peleDiagrams(
  load: () => Promise<Pele>,
  kept?: DiagramEngineOptions,
): DiagramEngine {
  const library = loadedOnce(load);

  return diagramEngine(async (source, {maxWidth}) => {
    const pele = await library.get();
    try {
      return (
        await pele.renderAsync(source, maxWidth === undefined ? options : {...options, maxWidth})
      ).svg;
    } catch (error) {
      if (error instanceof pele.PeleError) return null;
      throw error;
    }
  }, kept);
}
