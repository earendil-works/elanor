/** How far content scrolls beneath the menu bar until its shadow is fully shown, in pixels. */
const SHADOW_FADE_DISTANCE = 32;

/**
 * The element the bar sticks within: its nearest ancestor that clips or scrolls its overflow,
 * like `position: sticky` uses, or `null` for the document.
 */
export function scrollContainerOf(element: HTMLElement): HTMLElement | null {
  const ownerDocument = element.ownerDocument;
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node === ownerDocument.body || node === ownerDocument.documentElement) return null;
    if (/auto|scroll|overlay|hidden/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/**
 * Fades the bar's shadow in as content scrolls beneath it: `--sticky-progress` is 0 at its resting
 * position and 1 once content has scrolled the fade distance beneath it. Returns the cleanup.
 */
export function watchStickyShadow(bar: HTMLElement): () => void {
  const container = scrollContainerOf(bar);
  const target = container ?? window;
  let restingTop = 0;
  let stickyTop = 0;
  let frame = 0;

  function scrollTop(): number {
    return container ? container.scrollTop : window.scrollY;
  }

  function update(): void {
    frame = 0;
    const progress = (scrollTop() + stickyTop - restingTop) / SHADOW_FADE_DISTANCE;
    bar.style.setProperty('--sticky-progress', String(Math.min(Math.max(progress, 0), 1)));
  }

  // The resting position, in the container's scrolling coordinates, changes only with the layout;
  // measure it with sticking turned off, then restore any inline position.
  function measure(): void {
    const position = bar.style.position;
    bar.style.position = 'static';
    const containerTop = container
      ? container.getBoundingClientRect().top + container.clientTop
      : 0;
    restingTop = bar.getBoundingClientRect().top - containerTop + scrollTop();
    bar.style.position = position;
    stickyTop = Number.parseFloat(getComputedStyle(bar).insetBlockStart) || 0;
    update();
  }

  function scheduleUpdate(): void {
    if (!frame) frame = requestAnimationFrame(update);
  }

  // Re-measure when the content around the bar changes size: the document's body, or the
  // container and what it holds, since a scroller keeps its own size as its content grows,
  // including children added later.
  const resizeObserver = new ResizeObserver(measure);
  const childObserver = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element) resizeObserver.observe(node);
      }
    }
    measure();
  });
  if (container) {
    for (const element of [container, ...container.children]) resizeObserver.observe(element);
    childObserver.observe(container, {childList: true});
  } else {
    resizeObserver.observe(bar.ownerDocument.body);
  }
  target.addEventListener('scroll', scheduleUpdate, {passive: true});
  measure();
  return () => {
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    childObserver.disconnect();
    target.removeEventListener('scroll', scheduleUpdate);
  };
}
