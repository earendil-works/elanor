import {createRef} from 'react';
import {expect, test, vi} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import * as Composer from '../src/composer/index.ts';
import type {
  ComposerActions,
  ComposerChip,
  ComposerRootProps,
  ComposerSuggestionTrigger,
  ComposerValue,
} from '../src/index.ts';
import {render} from './render.tsx';

const toText = (value: ComposerValue) =>
  value.map((segment) => (typeof segment === 'string' ? segment : `@${segment.label}`)).join('');

const mentions: readonly ComposerSuggestionTrigger[] = [
  {character: '@'},
  {character: '/', position: 'start'},
];
/** Names of two words, such as `@Ann Lee`. */
const names: readonly ComposerSuggestionTrigger[] = [{character: '@', spaces: 1}];

/** The text and the suggestion match at the caret, both read in one render. */
function Draft({triggers = mentions}: {readonly triggers?: readonly ComposerSuggestionTrigger[]}) {
  const text = Composer.useValue(toText);
  const match = Composer.useSuggestionMatch(triggers);
  return <output>{JSON.stringify({text, match})}</output>;
}

const draftIn = (container: Element) =>
  JSON.parse(container.querySelector('output')?.textContent ?? '{}') as {
    readonly text?: string;
    readonly match?: unknown;
  };

test.each<{
  readonly text: string;
  readonly triggers?: readonly ComposerSuggestionTrigger[];
  readonly match: {
    readonly character: string;
    readonly query: string;
    readonly start: number;
  } | null;
}>([
  {text: 'Ask @sa', match: {character: '@', query: 'sa', start: 4}},
  {text: 'Write to me@home', match: null},
  {text: '東京@さ', match: {character: '@', query: 'さ', start: 2}},
  {text: '👋@sam', match: {character: '@', query: 'sam', start: 2}},
  {text: 'Ask ＠sam', match: {character: '@', query: 'sam', start: 4}},
  {text: 'Thanks (@sam)', match: null},
  {text: '@app/(marketing)/page', match: {character: '@', query: 'app/(marketing)/page', start: 0}},
  {text: 'Thanks @sam,', match: null},
  {text: '/new', match: {character: '/', query: 'new', start: 0}},
  {text: 'Run /new', match: null},
  {text: 'Ask @Ann Lee', match: null},
  {text: 'Ping @Ann Lee', triggers: names, match: {character: '@', query: 'Ann Lee', start: 5}},
])('matches a trigger before the caret in “$text”', async ({text, triggers = mentions, match}) => {
  const actions = createRef<ComposerActions>();
  const {container} = render(
    <Composer.Root toText={toText} actionsRef={actions}>
      <Composer.Prompt aria-label="Message" />
      <Draft triggers={triggers} />
    </Composer.Root>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await userEvent.click(prompt);
  await expect.element(prompt).toHaveFocus();
  // The caret moves with the text, so the render that shows the text shows its match.
  actions.current?.insert(text);
  const range = match && {start: match.start, end: text.length};
  await expect
    .poll(() => draftIn(container))
    .toEqual({text, match: match && {character: match.character, query: match.query, range}});
});

const readme: ComposerChip = {id: 'readme', label: 'README.md'};
const notes: ComposerChip = {id: 'notes', label: 'notes.md'};

const exceptReadme = (chip: ComposerChip) => chip.id !== 'readme';

test.each<{
  readonly from: string;
  readonly chipDraggable?: ComposerRootProps['chipDraggable'];
  readonly readOnly?: boolean;
  readonly dropped: string;
}>([
  {from: 'notes.md', dropped: '@notes.md'},
  {from: 'README.md', chipDraggable: false, dropped: ''},
  {from: 'notes.md', chipDraggable: exceptReadme, readOnly: true, dropped: '@notes.md'},
  {from: 'README.md', chipDraggable: exceptReadme, readOnly: true, dropped: ''},
])(
  'dragging $from with chipDraggable $chipDraggable drops “$dropped”',
  async ({from, chipDraggable, readOnly, dropped}) => {
    render(
      <>
        <Composer.Root
          toText={toText}
          defaultValue={[readme, ' and ', notes]}
          chipDraggable={chipDraggable}
          chipSelectable={false}
          readOnly={readOnly}
          renderChip={(chip) =>
            chip.id === 'readme' ? (
              <a href="/files/readme">{chip.label}</a>
            ) : (
              <span>{chip.label}</span>
            )
          }
        >
          <Composer.Prompt aria-label="Message" />
        </Composer.Root>
        <textarea aria-label="Dropped text" />
      </>,
    );
    const target = page.getByRole('textbox', {name: 'Dropped text'});
    await page.getByText(from, {exact: true}).dropTo(target);
    await expect.element(target).toHaveValue(dropped);
  },
);

test.each([
  {from: 'chip', transferred: null},
  {from: 'text', transferred: 'Read @README.md now'},
])('dragging a mixed selection from $from transfers $transferred', async ({from, transferred}) => {
  render(
    <Composer.Root toText={toText} defaultValue={['Read ', readme, ' now']} chipDraggable={false}>
      <Composer.Prompt aria-label="Message" />
    </Composer.Root>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await prompt.click();
  await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}');
  // The press hits the chip or prompt, but the browser can fire dragstart on selected text.
  const origin = from === 'chip' ? page.getByText('README.md', {exact: true}) : prompt;
  origin
    .element()
    .dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerType: 'mouse'}));
  const text = prompt.element().firstChild;
  if (!(text instanceof Text)) throw new Error('Expected selected text before the chip');
  const dataTransfer = new DataTransfer();
  const started = text.dispatchEvent(
    new DragEvent('dragstart', {bubbles: true, cancelable: true, dataTransfer}),
  );
  expect(started ? dataTransfer.getData('text/plain') : null).toBe(transferred);
});

test('ignores a selection that extends outside the prompt', async () => {
  render(
    <Composer.Root toText={toText} defaultValue={['Read ', readme, ' now']}>
      <Composer.Prompt aria-label="Message" />
    </Composer.Root>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await expect.element(prompt).toBeInTheDocument();
  const text = prompt.element().firstChild;
  if (!(text instanceof Text)) throw new Error('Expected text before the chip');
  const outside = document.createElement('div');
  outside.textContent = 'Outside text';
  document.body.append(outside);
  const outsideText = outside.firstChild;
  if (!(outsideText instanceof Text)) throw new Error('Expected text outside the prompt');
  try {
    const changed = new Promise<void>((resolve) => {
      document.addEventListener('selectionchange', () => {
        const selection = document.getSelection();
        if (selection?.anchorNode === text && selection.focusNode === outsideText) resolve();
      });
    });
    document.getSelection()?.setBaseAndExtent(text, 0, outsideText, 2);
    await changed;
    await expect
      .poll(() => prompt.element().querySelector('[data-chip-id]')?.hasAttribute('data-selected'))
      .toBe(false);
    const after = prompt.element().lastChild;
    if (!(after instanceof Text)) throw new Error('Expected text after the chip');
    const selected = new Promise<void>((resolve) => {
      document.addEventListener('selectionchange', () => {
        const selection = document.getSelection();
        if (selection?.anchorNode === text && selection.focusNode === after) resolve();
      });
    });
    document.getSelection()?.setBaseAndExtent(text, 0, after, 4);
    await selected;
    await expect
      .poll(() => prompt.element().querySelector('[data-chip-id]')?.hasAttribute('data-selected'))
      .toBe(true);
    const left = new Promise<void>((resolve) => {
      document.addEventListener('selectionchange', () => {
        const selection = document.getSelection();
        if (selection?.anchorNode === text && selection.focusNode === outsideText) resolve();
      });
    });
    document.getSelection()?.setBaseAndExtent(text, 0, outsideText, 2);
    await left;
    await expect
      .poll(() => prompt.element().querySelector('[data-chip-id]')?.hasAttribute('data-selected'))
      .toBe(false);
  } finally {
    document.getSelection()?.removeAllRanges();
    outside.remove();
  }
});

// Firefox can put a native anonymous node (CSS generated content, media controls) in a selection;
// reading its properties throws "Permission denied".
const deniedProperties = [
  'nodeType',
  'parentNode',
  'parentElement',
  'childNodes',
  'previousSibling',
  'nextSibling',
  'nodeValue',
  'data',
] as const;
const deny = (node: Node) => {
  const denied = () => {
    throw new Error('Permission denied to access property "parentElement"');
  };
  for (const name of deniedProperties)
    Object.defineProperty(node, name, {configurable: true, get: denied});
};
const allow = (node: Node) => {
  for (const name of deniedProperties) Reflect.deleteProperty(node, name);
};

test.each<{
  readonly case: string;
  /** Makes the selection on `text`, collapsed after its first character, unreadable. */
  readonly unreadable: (text: Text, selection: Selection) => () => void;
}>([
  {
    case: 'its anchor and focus',
    unreadable: (text) => {
      deny(text);
      return () => allow(text);
    },
  },
  {
    // The anchor and focus stay readable, but the range's ends are the native node itself, as
    // with the text of the empty prompt's placeholder.
    case: "its range's ends",
    unreadable: (_text, selection) => {
      const native = document.createTextNode('Placeholder');
      deny(native);
      const range = {
        startContainer: native,
        startOffset: 0,
        endContainer: native,
        endOffset: 0,
        collapsed: true,
      } as unknown as Range;
      Object.defineProperty(selection, 'getRangeAt', {configurable: true, value: () => range});
      return () => Reflect.deleteProperty(selection, 'getRangeAt');
    },
  },
])('ignores a selection when Firefox cannot read $case', async ({unreadable}) => {
  render(
    <Composer.Root toText={toText} defaultValue={['Read ', readme, ' now']}>
      <Composer.Prompt aria-label="Message" />
    </Composer.Root>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await expect.element(prompt).toBeInTheDocument();
  const text = prompt.element().firstChild;
  if (!(text instanceof Text)) throw new Error('Expected text before the chip');
  const after = prompt.element().lastChild;
  if (!(after instanceof Text)) throw new Error('Expected text after the chip');
  const selected = new Promise<void>((resolve) => {
    document.addEventListener('selectionchange', () => {
      const selection = document.getSelection();
      if (selection?.anchorNode === text && selection.focusNode === after) resolve();
    });
  });
  document.getSelection()?.setBaseAndExtent(text, 0, after, 4);
  await selected;
  await expect
    .poll(() => prompt.element().querySelector('[data-chip-id]')?.hasAttribute('data-selected'))
    .toBe(true);
  const selection = document.getSelection();
  if (!selection) throw new Error('Expected a selection');
  const restore = unreadable(text, selection);
  const errors: string[] = [];
  const onError = (event: ErrorEvent) => {
    errors.push(event.message);
    event.preventDefault();
  };
  window.addEventListener('error', onError);
  try {
    const changed = new Promise<void>((resolve) => {
      document.addEventListener('selectionchange', () => {
        const selection = document.getSelection();
        if (selection?.anchorNode === text && selection.focusNode === text) resolve();
      });
    });
    document.getSelection()?.setBaseAndExtent(text, 0, text, 1);
    await changed;
    await expect.poll(() => errors).toEqual([]);
    await expect
      .poll(() => prompt.element().querySelector('[data-chip-id]')?.hasAttribute('data-selected'))
      .toBe(false);
  } finally {
    window.removeEventListener('error', onError);
    restore();
  }
});

test.each<{
  readonly case: string;
  readonly value: ComposerValue;
  readonly at: {readonly start: number; readonly end: number};
  readonly content: ComposerValue;
  readonly result: ComposerValue;
}>([
  {
    case: 'a space after a chip at the end',
    value: ['Read @rea'],
    at: {start: 5, end: 9},
    content: [readme],
    result: ['Read ', readme, ' '],
  },
  {
    case: 'no second space before one already there',
    value: ['Read @rea now'],
    at: {start: 5, end: 9},
    content: [readme],
    result: ['Read ', readme, ' now'],
  },
  {
    case: 'spaces on both sides between words',
    value: ['Readnow'],
    at: {start: 4, end: 4},
    content: [readme],
    result: ['Read ', readme, ' now'],
  },
  {
    case: 'no space beside Japanese',
    value: ['東京@の'],
    at: {start: 2, end: 3},
    content: [readme],
    result: ['東京', readme, 'の'],
  },
  {
    case: 'no space inside brackets or before a comma',
    value: ['See (@r), then'],
    at: {start: 5, end: 7},
    content: [readme],
    result: ['See (', readme, '), then'],
  },
  {
    case: 'one space between two chips',
    value: [],
    at: {start: 0, end: 0},
    content: [readme, notes],
    result: [readme, ' ', notes, ' '],
  },
  {
    case: 'no doubled space from the text inserted',
    value: ['Hi '],
    at: {start: 3, end: 3},
    content: [' there'],
    result: ['Hi there'],
  },
])('spaces what a person inserts: $case', async ({value, at, content, result}) => {
  const actions = createRef<ComposerActions>();
  const onValueChange = vi.fn<NonNullable<ComposerRootProps['onValueChange']>>();
  render(
    <Composer.Root
      toText={toText}
      defaultValue={value}
      actionsRef={actions}
      onValueChange={onValueChange}
    >
      <Composer.Prompt aria-label="Message" />
    </Composer.Root>,
  );
  await expect.element(page.getByRole('textbox', {name: 'Message'})).toBeInTheDocument();
  actions.current?.insert(content, {at, space: true});
  expect(onValueChange).toHaveBeenLastCalledWith(result, expect.anything());
});

test('keeps the caret after a character typed just before the prompt gets the focus', async () => {
  render(
    <Composer.Root toText={toText}>
      <Composer.Prompt aria-label="Message" />
    </Composer.Root>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await prompt.click();
  const element = prompt.element();
  // WebKit types into a blurred prompt and focuses it between the insertion and `input`. Chromium
  // doesn't, so the test sends the events in that order.
  element.dispatchEvent(new FocusEvent('blur'));
  element.addEventListener('input', () => element.dispatchEvent(new FocusEvent('focus')), {
    capture: true,
    once: true,
  });
  await userEvent.keyboard('Cool');
  await expect.poll(() => element.textContent).toBe('Cool');
});

test('undoes typing a word at a time', async () => {
  const {container} = render(
    <Composer.Root toText={toText}>
      <Composer.Prompt aria-label="Message" />
      <Draft />
    </Composer.Root>,
  );
  await userEvent.type(page.getByRole('textbox', {name: 'Message'}), 'Ship it now');
  await expect.poll(() => draftIn(container).text).toBe('Ship it now');
  for (const text of ['Ship it ', 'Ship ', '']) {
    await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
    await expect.poll(() => draftIn(container).text).toBe(text);
  }
});

test('an empty prompt has no children', async () => {
  render(
    <Composer.Root toText={toText}>
      <Composer.Prompt aria-label="Message" />
    </Composer.Root>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await expect.poll(() => prompt.element().hasChildNodes()).toBe(false);
});

test('an emptied prompt drops the `<br>` the browser left', async () => {
  render(
    <Composer.Root toText={toText}>
      <Composer.Prompt aria-label="Message" />
    </Composer.Root>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await userEvent.type(prompt, 'Hi{Backspace}{Backspace}');
  await expect.poll(() => prompt.element().hasChildNodes()).toBe(false);
});

test('Shift+Enter in an emptied prompt inserts a line break', async () => {
  const {container} = render(
    <Composer.Root toText={toText}>
      <Composer.Prompt aria-label="Message" />
      <Draft />
    </Composer.Root>,
  );
  await userEvent.type(page.getByRole('textbox', {name: 'Message'}), 'Hi{Backspace}{Backspace}');
  await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
  await expect.poll(() => draftIn(container).text).toBe('\n');
});

test.each<{
  readonly shortcut: 'enter' | 'mod-enter';
  readonly keys: string;
  readonly submits: boolean;
}>([
  {shortcut: 'enter', keys: '{Enter}', submits: true},
  {shortcut: 'enter', keys: '{Shift>}{Enter}{/Shift}', submits: false},
  {shortcut: 'enter', keys: '{ControlOrMeta>}{Enter}{/ControlOrMeta}', submits: false},
  {shortcut: 'mod-enter', keys: '{Enter}', submits: false},
  {shortcut: 'mod-enter', keys: '{ControlOrMeta>}{Enter}{/ControlOrMeta}', submits: true},
])('with submitShortcut $shortcut, $keys submits: $submits', async ({shortcut, keys, submits}) => {
  const onSubmit = vi.fn<NonNullable<ComposerRootProps['onSubmit']>>();
  render(
    <Composer.Root toText={toText} submitShortcut={shortcut} onSubmit={onSubmit}>
      <Composer.Prompt aria-label="Message" />
    </Composer.Root>,
  );
  await userEvent.type(page.getByRole('textbox', {name: 'Message'}), 'Ship it');
  await userEvent.keyboard(keys);
  expect(onSubmit.mock.calls.map(([value]) => value)).toEqual(submits ? [['Ship it']] : []);
});

const people = ['Ann', 'Max', 'Mia', 'Mo'];

/** Suggests people at `@`; picking one inserts its chip, spaced. */
function People() {
  const {insert} = Composer.useActions();
  const match = Composer.useSuggestionMatch(mentions);
  const items = people.filter((name) => match && name.toLowerCase().startsWith(match.query));
  return (
    <Composer.Suggestions
      match={match}
      results={match ? {match, items} : undefined}
      onItemPick={(name, picked, {event}) =>
        insert(
          {id: name, label: name},
          {at: picked.range, reason: 'item-press', event, space: true},
        )
      }
    >
      <Composer.SuggestionPortal>
        <Composer.SuggestionPositioner>
          <Composer.SuggestionPopup>
            <Composer.SuggestionList aria-label="People">
              {items.map((name, index) => (
                <Composer.SuggestionItem key={name} index={index}>
                  {name}
                </Composer.SuggestionItem>
              ))}
            </Composer.SuggestionList>
          </Composer.SuggestionPopup>
        </Composer.SuggestionPositioner>
      </Composer.SuggestionPortal>
    </Composer.Suggestions>
  );
}

test.each<{
  readonly how: string;
  readonly keys?: string;
  readonly click?: string;
  readonly picks: string;
}>([
  {how: 'the arrow and Enter', keys: '{ArrowDown}{Enter}', picks: 'Mia'},
  {how: 'a click', click: 'Mia', picks: 'Mia'},
])('picks a suggestion by $how', async ({keys, click, picks}) => {
  const {container} = render(
    <Composer.Root toText={toText}>
      <Composer.Prompt aria-label="Message" />
      <People />
      <Draft />
    </Composer.Root>,
  );
  await userEvent.type(page.getByRole('textbox', {name: 'Message'}), 'Ask @m');
  await expect.element(page.getByRole('option', {name: 'Mia'})).toBeVisible();
  if (keys) await userEvent.keyboard(keys);
  if (click) await userEvent.click(page.getByRole('option', {name: click}));
  await expect.poll(() => draftIn(container).text).toBe(`Ask @${picks} `);
  await expect.element(page.getByRole('listbox', {name: 'People'})).not.toBeInTheDocument();
});

function lineShows(prompt: Element, line: DOMRect | undefined) {
  let scroller = prompt.parentElement;
  while (scroller && scroller.scrollHeight <= scroller.clientHeight)
    scroller = scroller.parentElement;
  const view = scroller?.getBoundingClientRect();
  return (
    line !== undefined &&
    line.height > 0 &&
    view !== undefined &&
    line.bottom <= view.bottom + 1 &&
    line.top >= view.top - 1
  );
}

test.each([
  {where: 'at the end', before: 'one\ntwo\nthree\nfour', after: ''},
  {where: 'before another break', before: 'one\ntwo\nthree', after: '\nfour\nfive'},
])('a line break $where scrolls the new line into view', async ({before, after}) => {
  const actions = createRef<ComposerActions>();
  render(
    <Composer.Root
      toText={toText}
      actionsRef={actions}
      defaultValue={[after]}
      submitShortcut="mod-enter"
    >
      <Composer.Prompt aria-label="Message" maxRows={3} />
    </Composer.Root>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await expect.element(prompt).toBeInTheDocument();
  actions.current?.focus({at: 'start'});
  await userEvent.keyboard(before.replaceAll('\n', '{Enter}'));
  for (let press = 1; press <= 2; press++) {
    await userEvent.keyboard('{Enter}');
    const typed = before + '\n'.repeat(press);
    expect(prompt.element().textContent).toBe(typed + after);
    expect(document.getSelection()?.focusOffset).toBe(typed.length);
    await expect
      .poll(() => {
        const element = prompt.element();
        // The empty line holds only its terminating break: a newline, or a `<br>` at the end.
        if (!after) return lineShows(element, element.lastElementChild?.getBoundingClientRect());
        const line = document.getSelection()?.getRangeAt(0).cloneRange();
        if (!line) return false;
        line.setEnd(line.startContainer, line.startOffset + 1);
        return lineShows(element, line.getBoundingClientRect());
      })
      .toBe(true);
  }
});

test('inserting a chip that wraps scrolls the caret after it into view', async () => {
  const actions = createRef<ComposerActions>();
  const {container} = render(
    <div style={{width: 220}}>
      <Composer.Root
        toText={toText}
        actionsRef={actions}
        defaultValue={['one\ntwo\nThis is the third line ']}
        renderChip={(chip) => (
          <span style={{display: 'inline-block', width: 120}}>{chip.label}</span>
        )}
      >
        <Composer.Prompt aria-label="Message" maxRows={3} />
        <Draft />
      </Composer.Root>
    </div>,
  );
  const prompt = page.getByRole('textbox', {name: 'Message'});
  await expect.element(prompt).toBeInTheDocument();
  actions.current?.focus();
  actions.current?.insert({id: 'a', label: 'README-long.md'}, {space: true});
  const chip = page.getByText('README-long.md', {exact: true});
  await expect.element(chip).toBeInTheDocument();
  const text = document.createRange();
  text.selectNodeContents(prompt.element().firstChild!);
  expect(chip.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
    text.getBoundingClientRect().bottom,
  );
  await expect
    .poll(() =>
      lineShows(prompt.element(), document.getSelection()?.getRangeAt(0).getBoundingClientRect()),
    )
    .toBe(true);
  // Check visibility first: typing scrolls the caret into view on its own.
  await userEvent.keyboard('x');
  await expect
    .poll(() => draftIn(container).text)
    .toBe('one\ntwo\nThis is the third line @README-long.md x');
});
