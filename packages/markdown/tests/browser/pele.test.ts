// Pele's drawings as `Diagram` shows them in a page: checked, ids prefixed, in a figure, each keeps
// its ids, references and labels within itself.
import * as pele from 'pele/lazy';
import {expect, test} from 'vitest';

import {peleDiagrams} from '../../src/engines/index.ts';
import {checkedSvg, svgRisk} from '../../src/react/svg-check.ts';

const engine = peleDiagrams(async () => pele);

async function shown(source: string, prefix: string, page: Element) {
  const checked = checkedSvg((await engine.draw(source)) ?? '', prefix);
  expect(checked.risk).toBeNull();
  // As written again, it passes the check at the page too.
  expect(svgRisk(checked.svg ?? '<script>')).toBeNull();
  const figure = document.createElement('figure');
  figure.innerHTML = checked.svg ?? '';
  page.append(figure);
  return {figure, labelledBy: checked.risk === null ? checked.labelledBy : null};
}

test('Pele’s drawings keep their ids, references and labels to themselves', async () => {
  const within = document.createElement('div');
  document.body.append(within);
  const titled = (title: string) =>
    `sequenceDiagram\n  accTitle: ${title}\n  participant config\n  config->>settings: hi`;
  const drawings = [
    await shown(titled('First'), 'd1-', within),
    await shown(titled('Second'), 'd2-', within),
  ];
  for (const [index, {figure, labelledBy}] of drawings.entries()) {
    const prefix = `d${index + 1}-`;
    for (const element of figure.querySelectorAll('[id]')) {
      expect(element.id.startsWith(prefix)).toBe(true);
    }
    // Each reference names an element in its own drawing.
    for (const [, quoted, bare, href] of figure.innerHTML.matchAll(
      /url\(&quot;#([^&]*)&quot;\)|url\(#([^)]*)\)|href="#([^"]*)"/g,
    )) {
      expect(figure.querySelector(`[id="${quoted ?? bare ?? href}"]`)).not.toBeNull();
    }
    expect(document.getElementById(labelledBy?.split(' ')[0] ?? '')?.textContent).toBe(
      index === 0 ? 'First' : 'Second',
    );
  }
  expect('config' in window).toBe(false);
  expect('settings' in window).toBe(false);
  within.remove();
});
