import type {Behavior} from '../utils/enhance.ts';

/**
 * Updates the URL hash on a static `LinkedHeading` button click. The wrapper must contain
 * a heading with an ID and a button. Register `createCopyButton` too to copy the URL.
 */
export function createLinkedHeading(root: HTMLElement): Behavior {
  const heading = root.querySelector('[id]');
  const button = root.querySelector('button');
  if (!heading || !button)
    throw new Error('LinkedHeading needs a heading with an id and a button.');
  const {id} = heading;

  function onClick(): void {
    location.hash = id;
  }

  button.addEventListener('click', onClick);
  return {
    destroy() {
      button.removeEventListener('click', onClick);
    },
  };
}
