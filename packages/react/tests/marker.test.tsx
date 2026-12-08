import {useEffect, useSyncExternalStore} from 'react';
import {expect, test} from 'vitest';
import {page} from 'vitest/browser';

import {announce} from '../src/announce/announce.ts';
import * as Marker from '../src/marker/index.ts';
import {hydrate, render} from './render.tsx';

interface Step {
  readonly active: boolean;
  readonly label: string;
}

/**
 * Announces "Done" urgently once it mounts. Announcements are read after the same delay, in order,
 * so once it's read, every polite announcement made before it has been read too.
 */
function Done() {
  useEffect(() => announce('Done', document.body, 'assertive'), []);
  return null;
}

const subscribeToNothing = () => () => {};

/** Shows "Ready" in the browser: at once, or in the render that follows hydration. */
function Ready() {
  const ready = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  return ready ? <output>Ready</output> : null;
}

function View({step, done = false}: {readonly step: Step; readonly done?: boolean}) {
  return (
    <>
      <Marker.Root active={step.active}>
        <Marker.Label>{step.label}</Marker.Label>
      </Marker.Root>
      <Ready />
      {done ? <Done /> : null}
    </>
  );
}

const compacting = {active: true, label: 'Compacting context…'};
const compacted = {active: false, label: 'Context compacted'};

test.each<{
  readonly case: string;
  readonly hydrates?: boolean;
  readonly steps: readonly Step[];
  readonly says: string | null;
}>([
  {case: 'nothing when it mounts inactive', steps: [compacted], says: null},
  {case: 'its words when it mounts active', steps: [compacting], says: 'Compacting context'},
  {case: 'nothing when it hydrates active', hydrates: true, steps: [compacting], says: null},
  {case: 'the end', steps: [compacting, compacted], says: 'Context compacted'},
])('says $case', async ({hydrates = false, steps, says}) => {
  const [first, ...rest] = steps;
  if (!first) throw new Error('No steps.');
  const {rerender} = hydrates ? hydrate(<View step={first} />) : render(<View step={first} />);
  await expect.element(page.getByText('Ready')).toBeInTheDocument();
  for (const step of rest) {
    rerender(<View step={step} />);
    await expect.element(page.getByText(step.label)).toBeInTheDocument();
  }
  rerender(<View step={steps.at(-1) ?? first} done />);
  await expect.element(page.getByRole('alert')).toHaveTextContent('Done');
  expect(document.querySelector('[role="status"]')?.textContent || null).toBe(says);
});
