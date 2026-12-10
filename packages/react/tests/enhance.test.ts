import {expect, test} from 'vitest';

import {enhance, type Behavior} from '../src/utils/enhance.ts';
import {renderHtml} from './render.tsx';

test('attaches a behavior once per element, destroys it once, and attaches it again after', () => {
  renderHtml('<div id="a" data-elanor="toggle"></div>');
  const log: string[] = [];
  const create = (element: HTMLElement): Behavior => {
    log.push(`attach ${element.id}`);
    return {destroy: () => log.push(`destroy ${element.id}`)};
  };
  const [behavior] = enhance({toggle: create});
  expect(enhance({toggle: create})).toHaveLength(0);
  behavior?.destroy();
  behavior?.destroy();
  expect(enhance({toggle: create})).toHaveLength(1);
  expect(log).toEqual(['attach a', 'destroy a', 'attach a']);
});
