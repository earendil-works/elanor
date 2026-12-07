import {enhance, type Behavior, type BehaviorFactory} from '@earendil-works/elanor-react';

/**
 * The page outside Astro's islands. React hydrates an island's server-rendered markup and then
 * replaces static parts there, such as a code snippet's scroll area, so behaviors bind only to
 * markup React won't hydrate.
 */
const outsideIslands = {
  querySelectorAll: (selectors: string) =>
    document.querySelectorAll<HTMLElement>(`:is(${selectors}):not(astro-island *)`),
};

/**
 * Attaches `behaviors` to the page outside its islands now, and again to each page the client
 * router swaps in, after detaching them from the page it replaces. Returns a function that attaches
 * them to elements added since, such as the rest of the page after a script that runs during
 * parsing.
 *
 * `enhance` knows only the behaviors it attached itself, and each script bundles its own copy, so
 * two scripts must not attach the same behavior.
 */
export function enhancePages(behaviors: Readonly<Record<string, BehaviorFactory>>): () => void {
  let attached: Behavior[] = enhance(behaviors, outsideIslands);

  document.addEventListener('astro:before-swap', () => {
    for (const behavior of attached) behavior.destroy();
    attached = [];
  });
  // Before the new page is shown, so restored states don't flash.
  document.addEventListener('astro:after-swap', () => {
    attached = enhance(behaviors, outsideIslands);
  });

  return () => {
    attached.push(...enhance(behaviors, outsideIslands));
  };
}
