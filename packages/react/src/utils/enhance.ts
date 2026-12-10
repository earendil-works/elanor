export interface Behavior {
  destroy(): void;
}

export type BehaviorFactory = (element: HTMLElement) => Behavior;

// Kept out of the markup so enhancing before React hydrates doesn't change attributes React renders.
const attachedBehaviors = new WeakMap<Element, Set<string>>();

/**
 * Attaches each behavior once to the elements in `scope` that name it in `data-elanor`. Its
 * `destroy()` detaches it, so `enhance` can attach it again; a second `destroy()` does nothing. The
 * returned behaviors keep their elements until you destroy them, also once the elements leave the
 * page: destroy the behaviors of markup you remove.
 */
export function enhance(
  behaviors: Readonly<Record<string, BehaviorFactory>>,
  scope: Pick<ParentNode, 'querySelectorAll'> = document,
): Behavior[] {
  const created: Behavior[] = [];
  for (const element of scope.querySelectorAll<HTMLElement>('[data-elanor]')) {
    const attached = attachedBehaviors.get(element) ?? new Set();
    attachedBehaviors.set(element, attached);
    for (const name of element.dataset.elanor?.split(/\s+/) ?? []) {
      const create = behaviors[name];
      if (!create || attached.has(name)) continue;
      attached.add(name);
      // Dropped once destroyed, so code that keeps the wrapper doesn't keep the element.
      let behavior: Behavior | undefined = create(element);
      created.push({
        destroy() {
          behavior?.destroy();
          behavior = undefined;
          attached.delete(name);
        },
      });
    }
  }
  return created;
}
