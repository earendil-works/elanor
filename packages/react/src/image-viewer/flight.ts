// The grow from the element that opened the viewer, such as a thumbnail, and the shrink back into
// it. JS only computes the far end: the box transformed to cover the element, as `object-fit:
// cover` does, and clipped to its rect. CSS runs the flight with Base UI's starting and ending
// styles.

function imageOf(element: Element): HTMLImageElement | null {
  return element instanceof HTMLImageElement ? element : element.querySelector('img');
}

/** The element, whatever it shows, if a picture can fly from or into it: in the page, on screen. */
export function landing(element: Element | null | undefined): Element | null {
  if (!element?.isConnected) return null;
  const rect = element.getBoundingClientRect();
  const view = element.ownerDocument.documentElement;
  const onScreen =
    rect.width > 0 &&
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < view.clientHeight &&
    rect.left < view.clientWidth;
  return onScreen ? element : null;
}

export function placeholderOf(element: Element | null): string | undefined {
  const image = element ? imageOf(element) : null;
  return image?.complete && image.naturalWidth > 0 ? image.currentSrc : undefined;
}

/** Without an element, removes the far end, so the stylesheet's "a little smaller" applies. */
export function aim(slot: HTMLElement, flight: HTMLElement, thumbnail: Element | null): void {
  if (!thumbnail) {
    flight.style.removeProperty('--image-viewer-from-transform');
    flight.style.removeProperty('--image-viewer-from-clip');
    delete flight.dataset.landing;
    return;
  }
  const to = thumbnail.getBoundingClientRect();
  const width = flight.offsetWidth;
  const height = flight.offsetHeight;
  // The box's center at rest: its zoom layer's, by its layout, which the zoom's transform doesn't
  // change. The slot has no transform of its own.
  const layer = flight.parentElement ?? slot;
  const around = slot.getBoundingClientRect();
  const scale = Math.max(to.width / width, to.height / height);
  const x = to.left + to.width / 2 - (around.left + layer.offsetLeft + layer.offsetWidth / 2);
  const y = to.top + to.height / 2 - (around.top + layer.offsetTop + layer.offsetHeight / 2);
  // The clip is in the box's own px, before the scale.
  const insetX = Math.max(0, (width - to.width / scale) / 2);
  const insetY = Math.max(0, (height - to.height / scale) / 2);
  const radius = Number.parseFloat(getComputedStyle(thumbnail).borderTopLeftRadius) / scale || 0;
  flight.style.setProperty(
    '--image-viewer-from-transform',
    `translate(${x}px, ${y}px) scale(${scale})`,
  );
  flight.style.setProperty(
    '--image-viewer-from-clip',
    `inset(${insetY}px ${insetX}px round ${radius}px)`,
  );
  flight.dataset.landing = '';
}

/** The element if focus can return to it. It may be off screen: focusing scrolls it into view. */
export function focusable(element: Element | null | undefined): HTMLElement | null {
  if (!(element instanceof HTMLElement) || !element.isConnected) return null;
  if (element.tabIndex < 0 || element.matches(':disabled') || element.closest('[inert]')) {
    return null;
  }
  // Safari before 17.4 has no `checkVisibility()`.
  if ('checkVisibility' in element && !element.checkVisibility()) return null;
  return element;
}
