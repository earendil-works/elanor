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
 * Subset of `pele/lazy` that `peleDiagrams` needs. Tests use Pele 1.13. Below a `maxWidth` of 640
 * pixels, Pele can switch a horizontal diagram to a vertical layout.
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
 * Pass `() => import('pele/lazy')` to load Pele and each diagram type on first use. `PeleError`
 * leaves the source visible. Other errors propagate to `Diagram`. Pele variables such as
 * `--pele-fg` control colors.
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
