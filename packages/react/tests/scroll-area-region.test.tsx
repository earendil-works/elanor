import type {HTMLProps, ReactElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, test, vi} from 'vitest';
import {page} from 'vitest/browser';

import * as ScrollArea from '../src/scroll-area/index.ts';
import {createScrollArea} from '../src/scroll-area/scroll-area.behavior.ts';
import type {ScrollAreaViewportProps} from '../src/scroll-area/scroll-area.tsx';
import {render, renderHtml} from './render.tsx';

interface ViewportProps {
  readonly 'aria-label'?: string;
  readonly 'aria-labelledby'?: string;
  readonly role?: string;
  readonly render?: ScrollAreaViewportProps['render'];
}

/** A scroll area 100 pixels wide, its content `width` pixels wide. */
function Area({width, ...props}: ViewportProps & {readonly width: number}) {
  return (
    <ScrollArea.Root style={{inlineSize: 100}}>
      <ScrollArea.Viewport {...props}>
        <ScrollArea.Content style={{padding: 0}}>
          <div style={{inlineSize: width, blockSize: 10}} />
        </ScrollArea.Content>
      </ScrollArea.Viewport>
    </ScrollArea.Root>
  );
}

function regionOf(viewport: Element) {
  return ['role', 'aria-label', 'aria-labelledby'].map((name) => viewport.getAttribute(name));
}

function viewportIn(container: Element): HTMLElement {
  const viewport = container.firstElementChild?.firstElementChild;
  if (!(viewport instanceof HTMLElement)) throw new Error('No viewport.');
  return viewport;
}

const overflows = 300;
const fits = 50;

describe('ScrollArea.Viewport', () => {
  test('is a focusable, named region only while its content overflows', async () => {
    const {rerender} = render(<Area width={overflows} aria-label="Release notes" />);
    const region = page.getByRole('region', {name: 'Release notes'});
    await expect.element(region).toHaveAttribute('tabindex', '0');
    rerender(<Area width={fits} aria-label="Release notes" />);
    await expect.element(region).not.toBeInTheDocument();
    rerender(<Area width={overflows} aria-label="Release notes" />);
    await expect.element(region).toBeInTheDocument();
  });

  test.each<{
    readonly case: string;
    readonly steps: readonly (ViewportProps & {readonly width: number})[];
    readonly regions: readonly (readonly (string | null)[])[];
  }>([
    {
      case: 'no role when unnamed',
      steps: [{width: overflows}],
      regions: [[null, null, null]],
    },
    {
      case: 'another role and its name kept',
      steps: [{width: fits, role: 'log', 'aria-label': 'Build output'}],
      regions: [['log', 'Build output', null]],
    },
    {
      case: 'an explicit region role as the implied one',
      steps: [
        {width: fits, role: 'region', 'aria-label': 'Release notes'},
        {width: overflows, role: 'region', 'aria-label': 'Release notes'},
      ],
      regions: [
        [null, null, null],
        ['region', 'Release notes', null],
      ],
    },
    {
      case: 'no stale name when renamed or unnamed while it overflows',
      steps: [
        {width: overflows, 'aria-label': 'Release notes'},
        {width: overflows, 'aria-labelledby': 'notes-heading'},
        {width: overflows},
      ],
      regions: [
        ['region', 'Release notes', null],
        ['region', null, 'notes-heading'],
        [null, null, null],
      ],
    },
  ])('gets $case', async ({steps, regions}) => {
    const {container, rerender} = render(null);
    for (const [index, step] of steps.entries()) {
      rerender(<Area {...step} />);
      await expect
        .poll(() => viewportIn(container).hasAttribute('data-has-overflow-x'))
        .toBe(step.width === overflows);
      await expect.poll(() => regionOf(viewportIn(container))).toEqual(regions[index]);
    }
  });

  // React's Flight client hands a Server Component's element over as a lazy node. React reads only
  // `$$typeof`, `_payload` and `_init`; `type`, `props` and `key` make it a `ReactElement`.
  const lazy = (element: ReactElement): ReactElement => {
    const node = {
      $$typeof: Symbol.for('react.lazy'),
      _payload: element,
      _init: (payload: ReactElement) => payload,
      type: 'section',
      props: {},
      key: null,
    };
    return node;
  };

  const renders: readonly {
    readonly case: string;
    /** What to pass as `render`, including the falsy values Base UI treats as none. */
    readonly render: (
      ref: (element: HTMLElement | null) => void,
    ) => ViewportProps['render'] | null | false;
    readonly tag: string;
    readonly withRef: boolean;
  }[] = [
    {
      case: 'an element, with its ref',
      render: (ref) => <section ref={ref} />,
      tag: 'SECTION',
      withRef: true,
    },
    {
      case: 'a function',
      render: () => (props: HTMLProps<HTMLElement>) => <section {...props} />,
      tag: 'SECTION',
      withRef: false,
    },
    {
      case: 'a Server Component lazy element, with its ref',
      render: (ref) => lazy(<section ref={ref} />),
      tag: 'SECTION',
      withRef: true,
    },
    {case: 'nothing (null)', render: () => null, tag: 'DIV', withRef: false},
    {case: 'nothing (false)', render: () => false, tag: 'DIV', withRef: false},
  ];

  test.each(renders)('renders a region through $case', async ({render: renderAs, tag, withRef}) => {
    const ref = vi.fn<(element: HTMLElement | null) => void>();
    const {container} = render(
      // @ts-expect-error `render` takes the falsy values too, which Base UI's types leave out.
      <Area width={overflows} aria-label="Release notes" render={renderAs(ref)} />,
    );
    await expect.element(page.getByRole('region', {name: 'Release notes'})).toBeInTheDocument();
    const viewport = viewportIn(container);
    expect(viewport.tagName).toBe(tag);
    if (withRef) expect(ref).toHaveBeenCalledWith(viewport);
  });

  test('keeps a render element mounted, and its scroll position, while its name comes and goes', async () => {
    const view = (name: ViewportProps) => (
      <Area width={overflows} {...name} render={<section key="notes" />} />
    );
    const {container, rerender} = render(view({'aria-label': 'Release notes'}));
    await expect.element(page.getByRole('region', {name: 'Release notes'})).toBeInTheDocument();
    const viewport = viewportIn(container);
    viewport.scrollLeft = 40;
    rerender(view({}));
    await expect.poll(() => regionOf(viewport)).toEqual([null, null, null]);
    expect(viewportIn(container)).toBe(viewport);
    rerender(view({'aria-label': 'Release notes'}));
    await expect.poll(() => regionOf(viewport)).toEqual(['region', 'Release notes', null]);
    expect(viewportIn(container)).toBe(viewport);
    expect(viewport.scrollLeft).toBe(40);
  });
});

describe('createScrollArea', () => {
  /** A static scroll area 100 pixels wide; `resize` sets its content's width. */
  function mountStatic(props: {
    readonly 'aria-labelledby'?: string;
    readonly tabIndex?: number | undefined;
  }) {
    const container = renderHtml(
      renderToStaticMarkup(
        <ScrollArea.StaticRoot style={{inlineSize: 100}}>
          <ScrollArea.StaticViewport {...props}>
            <ScrollArea.StaticContent style={{padding: 0}}>
              <div style={{inlineSize: fits, blockSize: 10}} />
            </ScrollArea.StaticContent>
          </ScrollArea.StaticViewport>
        </ScrollArea.StaticRoot>,
      ),
    );
    const root = container.querySelector<HTMLElement>('[data-elanor="scroll-area"]');
    const viewport = root?.firstElementChild;
    const content = viewport?.firstElementChild?.firstElementChild;
    if (!root || !(viewport instanceof HTMLElement) || !(content instanceof HTMLElement)) {
      throw new Error('No scroll area.');
    }
    const resize = (width: number) => {
      content.style.inlineSize = `${width}px`;
    };
    return {root, viewport, resize};
  }

  test('renders a named viewport as a region on the server, keeps it one only while it overflows and restores it when destroyed', async () => {
    const {viewport: unnamed} = mountStatic({});
    expect(regionOf(unnamed)).toEqual([null, null, null]);

    const {root, viewport, resize} = mountStatic({'aria-labelledby': 'notes-heading'});
    const server = ['region', null, 'notes-heading'];
    expect(regionOf(viewport)).toEqual(server);
    const behavior = createScrollArea(root);
    await expect.poll(() => regionOf(viewport)).toEqual([null, null, null]);
    resize(overflows);
    await expect.poll(() => regionOf(viewport)).toEqual(server);
    resize(fits);
    await expect.poll(() => regionOf(viewport)).toEqual([null, null, null]);
    behavior.destroy();
    expect(regionOf(viewport)).toEqual(server);
  });

  test.each([
    {tabIndex: undefined, overflowing: '0', fitting: null},
    {tabIndex: -1, overflowing: '-1', fitting: '-1'},
  ])(
    'is a tab stop while it overflows unless its tabindex is set ($tabIndex)',
    async ({tabIndex, overflowing, fitting}) => {
      const {root, viewport, resize} = mountStatic({tabIndex});
      const behavior = createScrollArea(root);
      expect(viewport.getAttribute('tabindex')).toBe(fitting);
      resize(overflows);
      await expect.poll(() => viewport.getAttribute('tabindex')).toBe(overflowing);
      behavior.destroy();
      expect(viewport.getAttribute('tabindex')).toBe(fitting);
    },
  );
});
