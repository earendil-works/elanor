import {useSyncExternalStore} from 'react';

function subscribeToNothing(): () => void {
  return () => {};
}

/**
 * `true` on the server and while React hydrates the component's server HTML, after which it
 * renders again with `false`. `false` in every other client render, such as a component that
 * mounts after hydration or under `createRoot`.
 */
export function useHydrating(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => false,
    () => true,
  );
}
