import {Activity, Profiler, type CSSProperties, type ReactNode} from 'react';
import {flushSync} from 'react-dom';
import {hydrateRoot} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {commands, page} from 'vitest/browser';

import type {TextRevealHandle} from '../src/text-reveal/handle.ts';
import * as TextReveal from '../src/text-reveal/index.ts';
import type {TextRevealRootProps} from '../src/text-reveal/text-reveal.tsx';
import {hydrate, render, renderHtml} from './render.tsx';

const visibilityChecks = {opacityProperty: true, visibilityProperty: true};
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

/** The text in the fade's steps: the letters fading in. */
function fadingText(): string {
  return [0, 1, 2, 3, 4, 5]
    .flatMap((step) => [...(CSS.highlights.get(`elanor-reveal-fade-${step}`) ?? [])])
    .map((range) => range.toString())
    .join('');
}

/** The page's frames and clock run on a fake clock: `frames` moves it on, 16 ms a frame. */
function fakeClock() {
  beforeEach(() => {
    vi.useFakeTimers({toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance']});
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/** Moves the clock on by `ms`, a frame at a time, letting React commit between frames. */
async function frames(ms: number): Promise<void> {
  for (let time = 0; time < ms; time += 16) {
    vi.advanceTimersByTime(16);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** Moves the clock on a frame at a time until `check` is true, and answers how long it took. */
async function framesUntil(check: () => boolean, limit = 5000): Promise<number> {
  let time = 0;
  while (!check()) {
    if (time > limit) throw new Error(`Not within ${limit} ms.`);
    await frames(16);
    time += 16;
  }
  return time;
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

/**
 * Waits in real time until `check` is true, such as for React to commit: `expect.poll` would move
 * the fake clock on.
 */
async function settled(check: () => boolean): Promise<void> {
  const until = Date.now() + 5000;
  while (!check()) {
    if (Date.now() > until) throw new Error('Not settled within 5 s.');
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** Waits for React to commit text that ends with `end` in `container`. */
async function committed(container: HTMLElement, end: string): Promise<void> {
  await settled(() => (container.textContent ?? '').endsWith(end));
}

/** A footer that shows once `handle`'s reveal ended, and the values it rendered with. */
function footerOf(handle: TextRevealHandle) {
  const renders: boolean[] = [];
  function Footer() {
    const revealing = TextReveal.useRevealing(handle);
    renders.push(revealing);
    return revealing ? null : <footer>14:32</footer>;
  }
  return {Footer, renders};
}

test('takes only a handle from createHandle', () => {
  // @ts-expect-error An object of the handle's shape is no handle.
  const forged: TextRevealHandle = {revealing: true};
  expect(() => TextReveal.useRevealing(forged)).toThrow('TextReveal.createHandle()');
});

async function enableReducedMotion() {
  const change = new Promise((resolve) => {
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', resolve, {
      once: true,
    });
  });
  await commands.emulateReducedMotion('reduce');
  await change;
}

describe('with motion', () => {
  fakeClock();
  beforeEach(async () => {
    await commands.emulateReducedMotion('no-preference');
  });
  afterEach(async () => {
    await commands.emulateReducedMotion('reduce');
  });

  test('shows the text there when it mounts, and reveals only what arrives after', async () => {
    const {container, update} = mount('Here before. ');
    await committed(container, 'Here before. ');
    expect(hiddenText()).toBe('');
    const arrived = prose(400);
    update(`Here before. ${arrived}`);
    await committed(container, arrived);
    expect(hiddenText()).toBe(arrived);
  });

  test('shows a burst of 1,600 characters within about 600 ms, at an even pace', async () => {
    const {container, update} = mount('Before. ');
    await committed(container, 'Before. ');
    const burst = prose(1600);
    update(`Before. ${burst}`);
    await committed(container, burst);
    const shown: number[] = [];
    const took = await framesUntil(() => {
      shown.push(burst.length - hiddenText().length);
      return hiddenText() === '';
    });
    expect(took).toBeGreaterThan(500);
    expect(took).toBeLessThanOrEqual(600);
    // Never back, and the pace changes gently: no frame shows more than a twentieth.
    const steps = shown.slice(1).map((count, index) => count - shown[index]!);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(burst.length / 20);
  });

  test('comes in at the least pace when it is not behind', async () => {
    const {container, update} = mount('Before. ');
    await committed(container, 'Before. ');
    update('Before. Thirty characters more.');
    await committed(container, 'more.');
    // 23 characters at 300 a second: about 77 ms, not spread over the catch-up's 600 ms.
    const took = await framesUntil(() => hiddenText() === '');
    expect(took).toBeGreaterThanOrEqual(64);
    expect(took).toBeLessThanOrEqual(96);
  });

  // A smoke test of the Root on a page without the tokens: `paceOf`'s values have their own tests.
  test('still ends on a page without the tokens', async () => {
    const withoutTokens: CSSProperties &
      Record<
        | '--semantic-number-transcript-reveal-pace'
        | '--semantic-duration-transcript-reveal-catch-up'
        | '--semantic-transition-fade-content-duration',
        string
      > = {
      '--semantic-number-transcript-reveal-pace': 'initial',
      '--semantic-duration-transcript-reveal-catch-up': 'initial',
      '--semantic-transition-fade-content-duration': 'initial',
    };
    const {container, update} = mount('Before. ', {style: withoutTokens});
    await committed(container, 'Before. ');
    update('Before. Thirty characters more.', {complete: true});
    await committed(container, 'more.');
    await framesUntil(() => container.querySelector('[data-revealing]') === null, 1000);
    expect(hiddenText()).toBe('');
  });

  test.each(['no-preference', 'reduce'])(
    'waits at a hold until the text is complete (%s)',
    async (motion) => {
      if (motion === 'reduce') await enableReducedMotion();
      const text = (
        <p>
          Shown first. <span data-reveal="hold" />
          Held back.
        </p>
      );
      const {container, update} = mount(text, {from: 'start'});
      await committed(container, 'Held back.');
      if (motion === 'no-preference') vi.runAllTimers();
      expect(hiddenText()).toBe('Held back.');
      flushSync(() => update(text, {complete: true}));
      await framesUntil(() => hiddenText() === '');
    },
  );

  test.each(['fresh', 'open', 'complete', 'unmarked', 'resumed', 'empty'])(
    'reveals the whole link at once (%s)',
    async (scenario) => {
      const message = (label: string, marked = true) => (
        <p>
          Read about{' '}
          <a href="https://esbuild.github.io/" data-reveal={marked ? 'whole' : undefined}>
            {label}
          </a>
          {label && ' today.'}
        </p>
      );
      const handle = TextReveal.createHandle();
      const answer = (
        <TextReveal.Root handle={handle} from="start" complete>
          {message('Documentation on resolving paths')}
        </TextReveal.Root>
      );
      const {container, rerender} = render(null);
      const link = page.getByRole('link');
      let paused: string | undefined;
      if (scenario === 'empty') {
        await enableReducedMotion();
        rerender(
          <TextReveal.Root handle={handle} from="start" complete={false}>
            {message('')}
          </TextReveal.Root>,
        );
        await committed(container, 'Read about ');
        await commands.emulateReducedMotion('no-preference');
      } else if (scenario !== 'fresh') {
        if (scenario === 'resumed') {
          flushSync(() => rerender(answer));
          await framesUntil(() => !hiddenText().startsWith('Read'));
          paused = hiddenText();
        }
        rerender(
          <TextReveal.Root
            complete={scenario === 'complete'}
            from={scenario === 'unmarked' ? 'start' : 'now'}
          >
            {message('Old')}
          </TextReveal.Root>,
        );
        await committed(container, 'Old today.');
        if (scenario === 'complete') {
          expect(link.element().hasAttribute('data-reveal-shown')).toBe(false);
        }
        if (scenario === 'unmarked') {
          await framesUntil(() => link.element().getAnimations().length > 0);
          rerender(<TextReveal.Root complete={false}>{message('Updated', false)}</TextReveal.Root>);
          await committed(container, 'Updated today.');
          expect(link.element().getAnimations()).toEqual([]);
        }
      }
      rerender(answer);
      await committed(container, 'Documentation on resolving paths today.');
      expect(link.element().checkVisibility(visibilityChecks)).toBe(scenario === 'empty');
      if (scenario !== 'empty') {
        expect(hiddenText()).toBe(paused ?? 'Read about Documentation on resolving paths today.');
        await framesUntil(() => !hiddenText().includes('Documentation'));
      }
      expect(hiddenText()).toBe(' today.');
      expect(link.element().getAttribute('data-reveal-shown')).toBe(
        scenario === 'empty' ? 'instant' : 'fade',
      );
    },
  );

  test('fades in what starts the text when it comes in from the start', async () => {
    const {container} = mount(
      <>
        <ul>
          <li data-reveal="with-next">Fixed the import in build.mjs.</li>
        </ul>
        <p>
          <a href="https://esbuild.github.io/" data-reveal="whole">
            esbuild
          </a>{' '}
          resolves the path.
        </p>
      </>,
      {from: 'start', complete: true},
    );
    await committed(container, 'resolves the path.');
    expect(container.querySelector('li')!.hasAttribute('data-reveal-shown')).toBe(false);
    await frames(16);
    expect(container.querySelector('li')!.getAttribute('data-reveal-shown')).toBe('fade');
    const link = container.querySelector('a')!;
    await framesUntil(() => link.hasAttribute('data-reveal-shown'));
    expect(link.getAttribute('data-reveal-shown')).toBe('fade');
  });

  test.each(['completion', 'switching to history'])(
    'does not replay the link fade after %s',
    async (end) => {
      const text = (
        <p>
          Read{' '}
          <a href="https://esbuild.github.io/" data-reveal="whole">
            esbuild&apos;s notes
          </a>{' '}
          on paths.
        </p>
      );
      const {container, update} = mount(text, {from: 'start', complete: true});
      await committed(container, 'on paths.');
      const link = page.getByRole('link');
      if (end === 'switching to history') {
        await framesUntil(() => link.element().getAnimations().length > 0);
        flushSync(() => update(text, {handle: TextReveal.createHandle({revealed: true})}));
      } else {
        await framesUntil(() => container.querySelector('[data-revealing]') === null);
      }
      const root = container.querySelector('div')!;
      root.style.display = 'none';
      root.getBoundingClientRect();
      root.style.removeProperty('display');
      expect(link.element().getAnimations()).toEqual([]);
    },
  );

  test.each(['new', 'reused'])(
    'waits for a drawing in a %s element until it is drawn',
    async (element) => {
      const text = (state?: 'loading' | 'drawn') => (
        <p>
          The sort is{' '}
          <span data-reveal={state ? 'whole' : 'with-next'} data-state={state}>
            {state && 'O(n log n)'}
          </span>
          {state && ' on average.'}
        </p>
      );
      const initial = element === 'new' ? text('loading') : text();
      const {container, update} = mount(initial, {from: 'start', complete: element === 'new'});
      if (element === 'reused') {
        await committed(container, 'The sort is ');
        await framesUntil(() => container.querySelector('span')!.hasAttribute('data-reveal-shown'));
        update(text('loading'), {complete: true});
      }
      await committed(container, 'on average.');
      await frames(1000);
      expect(hiddenText()).toBe('O(n log n) on average.');
      expect(container.querySelector('span')!.checkVisibility(visibilityChecks)).toBe(false);
      update(text('drawn'), {complete: true});
      await settled(() => container.querySelector('[data-state="drawn"]') !== null);
      await framesUntil(() => hiddenText() === '');
      expect(container.querySelector('[data-state]')?.getAttribute('data-reveal-shown')).toBe(
        'fade',
      );
    },
  );

  test('keeps the rows that arrived collapsed, their columns already as wide', async () => {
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
    await framesUntil(() => getComputedStyle(last).visibility === 'visible');
    expect(table.getBoundingClientRect().width).toBe(width);
  });

  test('takes back its ranges when unmounted, and goes on where it was when mounted again', async () => {
    const handle = TextReveal.createHandle();
    const text = prose(1600);
    const first = mount(text, {from: 'start', handle});
    await committed(first.container, text);
    await frames(240);
    const hiddenThen = hiddenText().length;
    first.unmount();
    await settled(() => first.container.textContent === '');
    expect(CSS.highlights.has('elanor-reveal-hidden')).toBe(false);
    expect(handle.revealing).toBe(true);
    const second = mount(text, {from: 'start', handle});
    await committed(second.container, text);
    expect(hiddenText().length).toBe(hiddenThen);
  });

  test('shows a text it revealed whole at once when mounted again', async () => {
    const handle = TextReveal.createHandle();
    const first = mount('Short and complete.', {from: 'start', handle, complete: true});
    await committed(first.container, 'complete.');
    await framesUntil(() => !handle.revealing);
    first.unmount();
    const second = mount('Short and complete.', {from: 'start', handle, complete: true});
    await committed(second.container, 'complete.');
    expect(hiddenText()).toBe('');
    expect(second.container.querySelector('[data-revealing]')).toBeNull();
  });

  test('tells what follows the text when the last letter shows, and only then', async () => {
    const handle = TextReveal.createHandle();
    const {Footer, renders} = footerOf(handle);
    const text = prose(300);
    const {container} = render(
      <>
        <TextReveal.Root handle={handle} from="start" complete>
          {text}
        </TextReveal.Root>
        <Footer />
      </>,
    );
    await committed(container, text);
    expect(container.querySelector('footer')).toBeNull();
    await framesUntil(() => hiddenText() === '');
    await framesUntil(() => container.querySelector('footer') !== null, 400);
    // Never shown, then taken away while the text comes in.
    expect(renders[0]).toBe(true);
    expect(renders.slice(renders.indexOf(false))).not.toContain(true);
  });

  test('shows what follows a complete text there before with the text', async () => {
    const handle = TextReveal.createHandle();
    const {Footer} = footerOf(handle);
    const {container} = render(
      <>
        <TextReveal.Root handle={handle} complete>
          {prose(300)}
        </TextReveal.Root>
        <Footer />
      </>,
    );
    // React commits the text, and the footer with it, in one task before the page paints.
    await settled(() => container.textContent !== '');
    expect(container.querySelector('footer')).not.toBeNull();
    expect(container.querySelector('[data-revealing]')).toBeNull();
    expect(hiddenText()).toBe('');
  });

  test.each([
    {phase: 'catching up', text: prose(400)},
    {phase: 'fading', text: 'Hi'},
    {phase: 'idle', text: 'Hi'},
  ])(
    'switching to reduced motion while $phase shows the text without replaying it',
    async ({phase, text}) => {
      const view = (tail: string, mode: 'visible' | 'hidden' = 'visible') => (
        <Activity mode={mode}>
          <TextReveal.Root from="start" complete={false}>
            <span data-reveal="with-next">{text}</span>
            {phase === 'idle' && tail}
            <hr data-reveal="with-next" />
            {phase !== 'idle' && tail}
          </TextReveal.Root>
        </Activity>
      );
      const {container, rerender} = render(view(''));
      await committed(container, text);
      await frames(16);
      const mark = container.querySelector('span')!;
      expect(hiddenText().length > 0).toBe(phase === 'catching up');
      expect(fadingText()).not.toBe('');
      if (phase === 'idle') vi.runAllTimers();

      await enableReducedMotion();
      expect(hiddenText()).toBe('');
      expect(fadingText()).toBe('');
      const rule = page.getByRole('separator');
      expect(rule.element().getAttribute('data-reveal-shown')).toBe('instant');
      expect(mark.getAnimations()).toEqual([]);

      await commands.emulateReducedMotion('no-preference');
      if (phase === 'fading') flushSync(() => rerender(view('', 'hidden')));
      rerender(view(' More.'));
      await committed(container, ' More.');
      if (phase === 'idle') {
        flushSync(() => rerender(view(' More.', 'hidden')));
        flushSync(() => rerender(view(' More.')));
      }
      expect(rule.element().checkVisibility(visibilityChecks)).toBe(true);
      expect(hiddenText()).toBe(' More.');
      expect(fadingText()).toBe('');
      await frames(16);
      expect(fadingText()).toMatch(/^ M/);
      await framesUntil(() => hiddenText() === '');
      expect(rule.element().getAnimations()).toEqual([]);
    },
  );

  test('shows what arrived meanwhile at once when the page comes back', async () => {
    const {container, update} = mount('Before. ');
    await committed(container, 'Before. ');
    update(`Before. ${prose(800)}`);
    await committed(container, prose(800));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(hiddenText()).toBe('');
    expect(fadingText()).toBe('');
  });

  test('takes back its ranges when unmounted after another Root on its handle ended the reveal', async () => {
    const handle = TextReveal.createHandle();
    const text = prose(1600);
    const view = (both: boolean) => (
      <>
        <TextReveal.Root handle={handle} from="start" complete>
          Done soon.
        </TextReveal.Root>
        {both ? (
          <TextReveal.Root handle={handle} from="start" complete={false}>
            {text}
          </TextReveal.Root>
        ) : null}
      </>
    );
    const {container, rerender} = render(view(true));
    await committed(container, text);
    await framesUntil(() => !handle.revealing);
    rerender(view(false));
    await settled(() => container.textContent === 'Done soon.');
    expect(CSS.highlights.has('elanor-reveal-hidden')).toBe(false);
  });

  test('takes back only its own ranges', async () => {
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
    await settled(() => container.textContent === `Done soon.${text}`);
    await framesUntil(() => container.querySelectorAll('[data-revealing]').length === 1);
    expect(hiddenText().length).toBeGreaterThan(0);
    expect(text.endsWith(hiddenText())).toBe(true);
  });
});

describe('with reduced motion', () => {
  fakeClock();

  test.each(['now', 'start'] as const)(
    'from %s shows each chunk immediately but waits for completion to show the footer',
    async (from) => {
      const handle = TextReveal.createHandle();
      const {Footer} = footerOf(handle);
      const chunk = (
        <>
          More <span data-reveal="whole">text.</span>
        </>
      );
      const answer = (text: ReactNode, complete = false) => (
        <>
          <TextReveal.Root handle={handle} from={from} complete={complete}>
            Before. {text}
          </TextReveal.Root>
          <Footer />
        </>
      );
      const {container, rerender} = render(answer(''));
      await committed(container, 'Before. ');
      expect(hiddenText()).toBe('');
      rerender(answer('More '));
      await committed(container, 'More ');
      expect(hiddenText()).toBe('');
      rerender(answer(chunk));
      await committed(container, 'More text.');
      expect(hiddenText()).toBe('');
      expect(fadingText()).toBe('');
      const span = container.querySelector('span')!;
      expect(span.checkVisibility(visibilityChecks)).toBe(true);
      expect(span.getAnimations()).toEqual([]);
      expect(container.querySelector('footer')).toBeNull();
      flushSync(() => rerender(answer(chunk, true)));
      await frames(16);
      expect(handle.revealing).toBe(false);
      expect(CSS.highlights.has('elanor-reveal-fade-0')).toBe(false);
      await expect.element(page.getByText('14:32')).toBeVisible();
    },
  );

  test.each(['before streaming', 'while loading', 'after the last chunk', 'after resuming'])(
    'waits for a nested drawing with reduced motion enabled %s',
    async (when) => {
      if (when !== 'before streaming') await commands.emulateReducedMotion('no-preference');
      const handle = TextReveal.createHandle();
      const view = (
        state: 'hold' | 'streaming' | 'complete' | 'drawn',
        mode: 'visible' | 'hidden' = 'visible',
      ) => {
        const complete = state === 'complete' || state === 'drawn';
        return (
          <Activity mode={mode}>
            <TextReveal.Root from="start" handle={handle} complete={complete}>
              <p>
                Ready. {state === 'hold' && <span data-reveal="hold" />}
                <span data-reveal="whole">
                  Next.{' '}
                  <span data-reveal="whole" data-state={state === 'drawn' ? 'drawn' : 'loading'}>
                    Drawing.
                  </span>{' '}
                  Result.
                </span>
                {state !== 'hold' && ' First.'}
                {complete && ' Last.'}
              </p>
            </TextReveal.Root>
          </Activity>
        );
      };
      const {container, rerender} = render(view('hold'));
      await committed(container, 'Result.');
      await framesUntil(() => hiddenText() === 'Next. Drawing. Result.');
      rerender(view('streaming'));
      await committed(container, ' First.');
      if (when === 'before streaming') expect(hiddenText()).toBe('Drawing. Result. First.');
      else await framesUntil(() => hiddenText() === ' First.');
      if (when === 'while loading') await enableReducedMotion();
      rerender(view('complete'));
      await committed(container, ' Last.');
      if (when === 'after resuming') {
        flushSync(() => rerender(view('complete', 'hidden')));
        flushSync(() => rerender(view('complete')));
      }
      if (when === 'after the last chunk' || when === 'after resuming') await enableReducedMotion();
      await frames(16);
      const drawing = page.getByText('Drawing.');
      expect(drawing.element().checkVisibility(visibilityChecks)).toBe(false);
      expect(hiddenText()).toBe(
        when === 'before streaming' ? 'Drawing. Result. First. Last.' : ' First. Last.',
      );
      expect(handle.revealing).toBe(true);
      rerender(view('drawn'));
      await settled(() => drawing.element().getAttribute('data-state') === 'drawn');
      expect(drawing.element().checkVisibility(visibilityChecks)).toBe(true);
      expect(hiddenText()).toBe('');
      expect(fadingText()).toBe('');
      await framesUntil(() => !handle.revealing);
    },
  );
});

describe('without the CSS Custom Highlight API', () => {
  const highlights = Object.getOwnPropertyDescriptor(CSS, 'highlights');
  afterEach(() => {
    if (highlights) Object.defineProperty(CSS, 'highlights', highlights);
  });

  test('shows the text as it arrives, and what follows it once complete', async () => {
    Object.defineProperty(CSS, 'highlights', {configurable: true, value: undefined});
    const handle = TextReveal.createHandle();
    const {Footer} = footerOf(handle);
    const answer = (text: string, complete: boolean) => (
      <>
        <TextReveal.Root handle={handle} complete={complete}>
          <ul>
            <li data-reveal="with-next">{text}</li>
          </ul>
        </TextReveal.Root>
        <Footer />
      </>
    );
    const {container, rerender} = render(answer('', false));
    rerender(answer(prose(300), false));
    await committed(container, prose(300));
    expect(container.querySelector('[data-revealing]')).toBeNull();
    expect(getComputedStyle(container.querySelector('li')!).opacity).toBe('1');
    expect(container.querySelector('footer')).toBeNull();
    rerender(answer(prose(300), true));
    await expect.poll(() => container.querySelector('footer')).not.toBeNull();
  });
});

describe('hydrated', () => {
  test('renders what follows the text as the server did, then catches up', async () => {
    // A reveal that ended on the page before this footer's boundary hydrated.
    const ended = TextReveal.createHandle();
    render(
      <TextReveal.Root handle={ended} complete>
        Short and complete.
      </TextReveal.Root>,
    );
    await settled(() => !ended.revealing);
    function Footer({handle}: {readonly handle: TextRevealHandle}) {
      return TextReveal.useRevealing(handle) ? null : <footer>14:32</footer>;
    }
    const page = (handle: TextRevealHandle) => (
      <div>
        <Footer handle={handle} />
      </div>
    );
    const container = renderHtml(renderToString(page(TextReveal.createHandle())));
    expect(container.querySelector('footer')).toBeNull();
    const errors: unknown[] = [];
    const root = hydrateRoot(container, page(ended), {
      onRecoverableError: (error) => errors.push(error),
    });
    await settled(() => container.querySelector('footer') !== null);
    expect(errors).toEqual([]);
    root.unmount();
  });
});

describe('revealed', () => {
  test('renders text there before with what follows it, on the server too', async () => {
    const handle = TextReveal.createHandle({revealed: true});
    function Footer() {
      return TextReveal.useRevealing(handle) ? null : <footer>14:32</footer>;
    }
    const answer = (
      <>
        <TextReveal.Root handle={handle} from="start" complete>
          {prose(300)}
        </TextReveal.Root>
        <Footer />
      </>
    );
    expect(renderToString(answer)).toContain('<footer>14:32</footer>');
    const errors: unknown[] = [];
    const {container} = hydrate(answer, {onRecoverableError: (error) => errors.push(error)});
    await settled(() => container.querySelector('footer') !== null);
    expect(errors).toEqual([]);
    expect(container.querySelector('[data-revealing]')).toBeNull();
    expect(hiddenText()).toBe('');
  });
});

describe('cost', () => {
  fakeClock();
  afterEach(async () => {
    await commands.emulateReducedMotion('reduce');
  });

  /** Streams 1,600 characters in 20 chunks two frames apart into `wrap`, and counts React's commits. */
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
      const length = (text.length * chunk) / 20;
      rerender(view(length));
      await settled(() => container.textContent?.length === length);
      await frames(32);
    }
    await framesUntil(() => container.querySelector('[data-revealing]') === null);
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
