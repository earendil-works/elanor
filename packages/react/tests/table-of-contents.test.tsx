import {renderToString} from 'react-dom/server';
import {expect, onTestFinished, test} from 'vitest';

import * as TableOfContents from '../src/table-of-contents/index.ts';
import {createTableOfContents} from '../src/table-of-contents/table-of-contents.behavior.ts';
import {renderHtml} from './render.tsx';

/** Sections 300px tall, the last 100px, in a scroller 200px tall that scrolls 800px. */
const sections = [
  {id: 'one', title: 'One', height: 300},
  {id: 'two', title: 'Two', height: 300},
  {id: 'three', title: 'Three', height: 300},
  {id: 'four', title: 'Four', height: 100},
];

test('marks the section whose heading reached the scroll padding, and the last one at the end', async () => {
  const container = renderHtml(
    renderToString(
      <>
        <TableOfContents.StaticRoot>
          <TableOfContents.List>
            {sections.map(({id, title}) => (
              <TableOfContents.Item key={id}>
                <TableOfContents.Link href={`#${id}`}>{title}</TableOfContents.Link>
              </TableOfContents.Item>
            ))}
          </TableOfContents.List>
        </TableOfContents.StaticRoot>
        <div
          data-scroller=""
          style={{blockSize: 200, overflowY: 'auto', scrollPaddingTop: 40, lineHeight: 0}}
        >
          {sections.map(({id, title, height}) => (
            <section key={id} style={{blockSize: height, margin: 0}}>
              <h2 id={id} style={{margin: 0}}>
                {title}
              </h2>
            </section>
          ))}
        </div>
      </>,
    ),
  );
  const nav = container.querySelector('nav');
  const scroller = container.querySelector<HTMLElement>('[data-scroller]');
  if (!nav || !scroller) throw new Error('No table of contents.');
  onTestFinished(createTableOfContents(nav).destroy);
  const current = () => nav.querySelector('[aria-current="location"]')?.textContent;

  // Each step changes the answer, so waiting for it waits for the scroll to be handled.
  for (const {scrollTop, section} of [
    {scrollTop: 0, section: 'One'},
    // Two's heading is 40px down, at the scroll padding.
    {scrollTop: 260, section: 'Two'},
    // Two's heading is 10px below it.
    {scrollTop: 250, section: 'One'},
    // At the end, though Four's heading is 100px down.
    {scrollTop: 800, section: 'Four'},
    {scrollTop: 620, section: 'Three'},
  ]) {
    scroller.scrollTop = scrollTop;
    await expect.poll(current).toBe(section);
  }
});
