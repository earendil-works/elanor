import {Profiler, type ReactNode} from 'react';
import {afterEach, describe, expect, test} from 'vitest';
import {commands} from 'vitest/browser';

import type {TextRevealHandle} from '../src/text-reveal/handle.ts';
import * as TextReveal from '../src/text-reveal/index.ts';
import type {TextRevealRootProps} from '../src/text-reveal/text-reveal.tsx';
import {render} from './render.tsx';

const sentence =
  'The build fails because scripts/build.mjs still imports ./theme.css, which moved last week. ';

/** About `length` characters of prose. */
function prose(length: number): string {
  return sentence.repeat(Math.ceil(length / sentence.length)).slice(0, length);
}

/** The text the reveal hides on the page: what its `elanor-reveal-hidden` highlight covers. */
function hiddenText(): string {
  const highlight = CSS.highlights.get('elanor-reveal-hidden');
  return highlight ? [...highlight].map((range) => range.toString()).join('') : '';
}

function frame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

/** Calls `check` each frame until it's true, and answers the time it took, in ms. */
async function frameUntil(check: () => boolean, timeout = 5000): Promise<number> {
  const began = performance.now();
  while (!check()) {
    if (performance.now() - began > timeout) throw new Error('Timed out.');
    await frame();
  }
  return performance.now() - began;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Renders `text` in a Root, and how to render other text in it. */
function mount(text: ReactNode, props: Partial<TextRevealRootProps> = {}) {
  const view = (next: ReactNode, more: Partial<TextRevealRootProps> = {}) => (
    <TextReveal.Root complete={false} {...props} {...more}>
      {next}
    </TextReveal.Root>
  );
  const {container, rerender} = render(view(text));
  return {
    container,
    update: (next: ReactNode, more: Partial<TextRevealRootProps> = {}) =>
      rerender(view(next, more)),
    unmount: () => rerender(null),
  };
}

/** Waits for React to commit text that ends with `end` in `container`. */
async function committed(container: HTMLElement, end: string): Promise<void> {
  await frameUntil(() => (container.textContent ?? '').endsWith(end));
}

describe('with motion', () => {
  afterEach(async () => {
    await commands.emulateReducedMotion('reduce');
  });

  test('shows the text there when it mounts, and reveals only what arrives after', async () => {
    await commands.emulateReducedMotion('no-preference');
    const {container, update} = mount('Here before. ');
    await committed(container, 'Here before. ');
    expect(hiddenText()).toBe('');
    const arrived = prose(400);
    update(`Here before. ${arrived}`);
    await committed(container, arrived);
    expect(hiddenText().length).toBeGreaterThan(300);
    expect(arrived.endsWith(hiddenText())).toBe(true);
  });

  test('shows a burst of 1,600 characters within about 600 ms, at an even pace', async () => {
    await commands.emulateReducedMotion('no-preference');
    const {container, update} = mount('Before. ');
    await committed(container, 'Before. ');
    const burst = prose(1600);
    update(`Before. ${burst}`);
    await committed(container, burst);
    const shown: number[] = [];
    const took = await frameUntil(() => {
      shown.push(burst.length - hiddenText().length);
      return hiddenText() === '';
    });
    expect(took).toBeGreaterThan(400);
    expect(took).toBeLessThan(750);
    // Never back, and never more than a few frames' worth at once.
    const steps = shown.slice(1).map((count, index) => count - shown[index]!);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(burst.length / 8);
  });

  test('comes in at the least pace when it is not behind', async () => {
    await commands.emulateReducedMotion('no-preference');
    const {container, update} = mount('Before. ');
    await committed(container, 'Before. ');
    update('Before. Thirty characters more.');
    await committed(container, 'more.');
    // 23 characters at 300 a second, about 77 ms: neither at once nor spread over the catch-up.
    const took = await frameUntil(() => hiddenText() === '');
    expect(took).toBeGreaterThan(30);
    expect(took).toBeLessThan(250);
  });

  test('waits at a hold until the text is complete', async () => {
    await commands.emulateReducedMotion('no-preference');
    const text = (
      <p>
        Shown first. <span data-reveal="hold" />
        Held back.
      </p>
    );
    const {container, update} = mount(text, {from: 'start'});
    await committed(container, 'Held back.');
    await wait(400);
    expect(hiddenText()).toBe('Held back.');
    update(text, {complete: true});
    await frameUntil(() => hiddenText() === '');
  });

  test('brings a whole element in at once, never part of it', async () => {
    await commands.emulateReducedMotion('no-preference');
    const before = prose(120);
    const {container} = mount(
      <p>
        {before}
        <a href="https://esbuild.github.io/api/#resolve-extensions" data-reveal="whole">
          the bundler&apos;s docs on resolving paths
        </a>
        {prose(120)}
      </p>,
      {from: 'start', complete: true},
    );
    await committed(container, prose(120));
    const link = container.querySelector('a')!;
    const total = (container.textContent ?? '').length;
    const linkEnd = before.length + link.textContent!.length;
    const seen: number[] = [];
    await frameUntil(() => {
      seen.push(total - hiddenText().length);
      return container.querySelector('[data-revealing]') === null;
    });
    expect(seen.some((shown) => shown < before.length)).toBe(true);
    expect(seen.some((shown) => shown > before.length && shown < linkEnd)).toBe(false);
  });

  test('waits at a drawing until it is drawn', async () => {
    await commands.emulateReducedMotion('no-preference');
    const text = (state: string) => (
      <p>
        The sort is{' '}
        <span data-reveal="whole" data-state={state}>
          O(n log n)
        </span>{' '}
        on average.
      </p>
    );
    const {container, update} = mount(text('loading'), {from: 'start', complete: true});
    await wait(300);
    expect(hiddenText()).toBe('O(n log n) on average.');
    update(text('drawn'), {complete: true});
    await frameUntil(() => hiddenText() === '');
    expect(container.querySelector('[data-state]')?.getAttribute('data-reveal-shown')).toBe('fade');
  });

  test('keeps the rows that arrived collapsed, their columns already as wide', async () => {
    await commands.emulateReducedMotion('no-preference');
    const {container} = mount(
      <>
        <p>{prose(200)}</p>
        <table data-reveal="with-next">
          <tbody>
            <tr data-reveal="whole">
              <td>build.mjs</td>
            </tr>
            <tr data-reveal="whole">
              <td>scripts/release/consumer/styles.css</td>
            </tr>
          </tbody>
        </table>
      </>,
      {from: 'start', complete: true},
    );
    await committed(container, 'styles.css');
    const table = container.querySelector('table')!;
    const last = container.querySelectorAll('tr')[1]!;
    expect(getComputedStyle(last).visibility).toBe('collapse');
    const width = table.getBoundingClientRect().width;
    await frameUntil(() => getComputedStyle(last).visibility === 'visible');
    expect(table.getBoundingClientRect().width).toBe(width);
  });

  test('goes on where it was in a Root mounted again with its handle', async () => {
    await commands.emulateReducedMotion('no-preference');
    const handle = TextReveal.createHandle();
    const text = prose(1600);
    const first = mount(text, {from: 'start', handle});
    await committed(first.container, text);
    await wait(250);
    first.unmount();
    await frameUntil(() => first.container.textContent === '');
    const second = mount(text, {from: 'start', handle});
    await committed(second.container, text);
    const hidden = hiddenText().length;
    expect(hidden).toBeGreaterThan(0);
    expect(hidden).toBeLessThan(text.length - 200);
  });

  test('shows a text it revealed whole at once when mounted again', async () => {
    await commands.emulateReducedMotion('no-preference');
    const handle = TextReveal.createHandle();
    const first = mount('Short and complete.', {from: 'start', handle, complete: true});
    await frameUntil(() => !handle.revealing && first.container.textContent !== '');
    first.unmount();
    const second = mount('Short and complete.', {from: 'start', handle, complete: true});
    await committed(second.container, 'complete.');
    expect(hiddenText()).toBe('');
    expect(second.container.querySelector('[data-revealing]')).toBeNull();
  });

  test('tells what follows the text when the last letter shows', async () => {
    await commands.emulateReducedMotion('no-preference');
    const handle = TextReveal.createHandle();
    const footers: boolean[] = [];
    function Footer({revealer}: {readonly revealer: TextRevealHandle}) {
      const revealing = TextReveal.useRevealing(revealer);
      footers.push(revealing);
      return revealing ? null : <footer>14:32</footer>;
    }
    const answer = (text: string, complete: boolean) => (
      <>
        <TextReveal.Root handle={handle} complete={complete}>
          {text}
        </TextReveal.Root>
        <Footer revealer={handle} />
      </>
    );
    const {container, rerender} = render(answer('', false));
    await frameUntil(() => footers.at(-1) === true);
    rerender(answer(prose(300), true));
    await committed(container, prose(300));
    expect(container.querySelector('footer')).toBeNull();
    await frameUntil(() => container.querySelector('footer') !== null);
    expect(hiddenText()).toBe('');
  });

  test('shows what follows a complete text there before from its first paint', async () => {
    await commands.emulateReducedMotion('no-preference');
    const handle = TextReveal.createHandle();
    const footers: boolean[] = [];
    function Footer() {
      const revealing = TextReveal.useRevealing(handle);
      footers.push(revealing);
      return revealing ? null : <footer>14:32</footer>;
    }
    const {container} = render(
      <>
        <TextReveal.Root handle={handle} complete>
          {prose(300)}
        </TextReveal.Root>
        <Footer />
      </>,
    );
    await committed(container, '14:32');
    await wait(100);
    expect(footers.every((revealing) => !revealing)).toBe(true);
    expect(hiddenText()).toBe('');
  });

  test('takes back only its own ranges', async () => {
    await commands.emulateReducedMotion('no-preference');
    const text = prose(1600);
    const view = (firstComplete: boolean) => (
      <>
        <TextReveal.Root from="start" complete={firstComplete}>
          Done soon.
        </TextReveal.Root>
        <TextReveal.Root from="start" complete={false}>
          {text}
        </TextReveal.Root>
      </>
    );
    const {container, rerender} = render(view(false));
    await committed(container, text);
    rerender(view(true));
    await frameUntil(() => container.querySelectorAll('[data-revealing]').length === 1);
    expect(hiddenText().length).toBeGreaterThan(0);
    expect(text.endsWith(hiddenText())).toBe(true);
  });
});

describe('with reduced motion', () => {
  test('shows nothing new while the text is written, and all of it once complete', async () => {
    const text = prose(400);
    const {container, update} = mount('Before. ');
    await committed(container, 'Before. ');
    update(`Before. ${text}`);
    await committed(container, text);
    await wait(300);
    expect(hiddenText()).toBe(text);
    update(`Before. ${text}`, {complete: true});
    const took = await frameUntil(() => container.querySelector('[data-revealing]') === null);
    expect(took).toBeLessThan(100);
    expect(CSS.highlights.has('elanor-reveal-fade-0')).toBe(false);
  });
});

describe('without the CSS Custom Highlight API', () => {
  const highlights = Object.getOwnPropertyDescriptor(CSS, 'highlights');
  afterEach(async () => {
    if (highlights) Object.defineProperty(CSS, 'highlights', highlights);
    await commands.emulateReducedMotion('reduce');
  });

  test('masks what does not show yet, adding no element', async () => {
    await commands.emulateReducedMotion('no-preference');
    Object.defineProperty(CSS, 'highlights', {configurable: true, value: undefined});
    const text = prose(1600);
    const {container, update} = mount(<p>Before. </p>);
    await committed(container, 'Before. ');
    const root = container.querySelector('div')!;
    update(<p>Before. {text}</p>, {complete: true});
    await committed(container, text);
    const nodes = root.querySelectorAll('*').length;
    expect(getComputedStyle(root).maskImage).not.toBe('none');
    await wait(200);
    expect(root.querySelectorAll('*').length).toBe(nodes);
    await frameUntil(() => !root.hasAttribute('data-revealing'));
    expect(getComputedStyle(root).maskImage).toBe('none');
  });
});

describe('cost', () => {
  afterEach(async () => {
    await commands.emulateReducedMotion('reduce');
  });

  /** Streams 1,600 characters in 20 chunks into `wrap`, and counts React's commits. */
  async function stream(wrap: (text: string, complete: boolean) => ReactNode) {
    let commits = 0;
    const text = prose(1600);
    const view = (length: number) => (
      <Profiler id="stream" onRender={() => (commits += 1)}>
        {wrap(text.slice(0, length), length === text.length)}
      </Profiler>
    );
    const {container, rerender} = render(view(0));
    for (let chunk = 1; chunk <= 20; chunk++) {
      await wait(30);
      rerender(view((text.length * chunk) / 20));
    }
    await committed(container, text);
    await wait(1200);
    return {commits, nodes: container.querySelectorAll('*').length, hidden: hiddenText()};
  }

  test('costs React no commit and the text no element', async () => {
    await commands.emulateReducedMotion('no-preference');
    const plain = await stream((text) => (
      <div>
        <p>{text}</p>
      </div>
    ));
    const revealed = await stream((text, complete) => (
      <TextReveal.Root complete={complete}>
        <p>{text}</p>
      </TextReveal.Root>
    ));
    expect(revealed.hidden).toBe('');
    expect(revealed.commits).toBe(plain.commits);
    expect(revealed.nodes).toBe(plain.nodes);
  });
});
