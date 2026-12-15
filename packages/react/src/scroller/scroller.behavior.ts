import type {Behavior} from '../utils/enhance.ts';
import {watchOverflow} from './overflow.ts';

/**
 * Makes a server-rendered `CodeSnippet`'s or `Table.Container`'s scroller, `data-elanor="scroller"`,
 * a tab stop while its content overflows, and keeps the `role="region"` and name it renders only
 * while it overflows. It keeps a `tabindex` the markup sets. It marks `data-has-overflow-x` and
 * `data-has-overflow-y`, which `fade` needs. The scrollbar needs no behavior. Once React hydrates
 * the scroller, React's binding shares this one. Destroying the last binding puts back the
 * attributes the markup had.
 */
export function createScroller(element: HTMLElement): Behavior {
  return {destroy: watchOverflow(element)};
}
