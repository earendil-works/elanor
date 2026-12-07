// Rendering in a page (happy-dom), for what runs after mounting: effects, engines and updates.
import {act, type ReactElement} from 'react';
import {createRoot, type Root} from 'react-dom/client';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

export interface Mounted {
  readonly container: HTMLElement;
  readonly render: (element: ReactElement) => Promise<void>;
  readonly unmount: () => Promise<void>;
}

export async function mount(element: ReactElement): Promise<Mounted> {
  const container = document.createElement('div');
  document.body.append(container);
  const root: Root = createRoot(container);
  const render = (next: ReactElement) => act(async () => root.render(next));
  await render(element);
  return {
    container,
    render,
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

/** Lets pending promises, such as an engine's, resolve and their updates render. */
export const settle = () => act(async () => {});
