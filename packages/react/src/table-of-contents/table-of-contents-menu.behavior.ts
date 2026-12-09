import {popoverCloseEvent} from '../popover/popover.behavior.ts';
import type {Behavior} from '../utils/enhance.ts';
import {scrollContainerOf, watchStickyShadow} from './sticky-shadow.ts';
import {tableOfContentsChangeEvent} from './table-of-contents.behavior.ts';

/**
 * Runs a server-rendered `TableOfContents.StaticMenu` without React: shows the current section in
 * the trigger, closes the list when a link is chosen or the page scrolls, and fades the bar's
 * shadow in as content scrolls beneath it (`--sticky-progress`). The list opens and closes with
 * `createPopover`, and its entries follow the page with `createTableOfContents`.
 */
export function createTableOfContentsMenu(bar: HTMLElement): Behavior {
  const value = bar.querySelector('[data-elanor-table-of-contents-value]');
  const positioner = bar.querySelector<HTMLElement>('[popover]');
  const scrollTarget = scrollContainerOf(bar) ?? window;

  function closeList(): void {
    positioner?.dispatchEvent(new Event(popoverCloseEvent));
  }

  function onChange(event: Event): void {
    if (value && event instanceof CustomEvent && event.detail instanceof HTMLElement) {
      value.textContent = event.detail.textContent;
    }
  }

  function onListClick(event: MouseEvent): void {
    if (event.target instanceof Element && event.target.closest('a[href]')) closeList();
  }

  const stopShadow = watchStickyShadow(bar);
  bar.addEventListener(tableOfContentsChangeEvent, onChange);
  positioner?.addEventListener('click', onListClick);
  scrollTarget.addEventListener('scroll', closeList, {passive: true});
  return {
    destroy() {
      stopShadow();
      bar.removeEventListener(tableOfContentsChangeEvent, onChange);
      positioner?.removeEventListener('click', onListClick);
      scrollTarget.removeEventListener('scroll', closeList);
    },
  };
}
