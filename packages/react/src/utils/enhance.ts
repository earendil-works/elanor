export interface Behavior {
  destroy(): void;
}

export type BehaviorFactory = (element: HTMLElement) => Behavior;

// Kept out of the markup so enhancing before React hydrates doesn't change attributes React renders.
const attachedBehaviors = new WeakMap<Element, Set<string>>();

/**
 * Attaches each behavior once to descendants of `scope` that name it in `data-elanor`.
 * Defaults to `document`. Returns only the behaviors this call attached.
 *
 * Call `destroy()` on each returned behavior before removing its markup. Otherwise it keeps
 * a reference to the element. A second `destroy()` does nothing. Call `enhance` again to reattach.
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
