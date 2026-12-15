import {createRef, type ReactNode} from 'react';
import {expect, test, vi} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import * as Chip from '../src/chip/index.ts';
import * as Composer from '../src/composer/index.ts';
import type {
  ComposerActions,
  ComposerChip,
  ComposerRootProps,
  ComposerSuggestionTrigger,
  ComposerValue,
} from '../src/index.ts';
import {Mention} from '../src/mention/mention.tsx';
import * as Tooltip from '../src/tooltip/index.ts';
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

const longName =
  'Maximiliane-Theodora-von-Wolkenstein-Rodeneck-Habsburg-Lothringen-Saxe-Coburg-Gotha';

/** What `renderChip` returns around a mention of `name`. */
const chips = {
  'in a span': (name: string) => (
    <span>
      <Mention>{`@${name}`}</Mention>
    </span>
  ),
  'in a tooltip trigger’s button': (name: string) => (
    <Tooltip.Root>
      <Tooltip.Trigger>
        <Mention>{`@${name}`}</Mention>
      </Tooltip.Trigger>
    </Tooltip.Root>
  ),
  'after a short place': (name: string) => (
    <Chip.Root variant="soft" density="compact">
      <Chip.Label>to</Chip.Label>
      <Mention>{`@${name}`}</Mention>
    </Chip.Root>
  ),
  'after a medium place': (name: string) => (
    <Chip.Root variant="soft" density="compact">
      <Chip.Label>Weekly planning with the design and research teams</Chip.Label>
      <Mention>{`@${name}`}</Mention>
    </Chip.Root>
  ),
} satisfies Record<string, (name: string) => ReactNode>;

/** Whether `part`'s text (a Mention's or a Chip.Label's) shows cut with an ellipsis. */
const isCut = (part: Element | null) =>
  !!part?.firstElementChild &&
  part.firstElementChild.scrollWidth > part.firstElementChild.clientWidth;

const isInside = (inner: DOMRect, outer: DOMRect) =>
  inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5;

interface MentionLayout {
  readonly chip: keyof typeof chips;
  readonly name: string;
  readonly width: number;
  readonly dir: 'ltr' | 'rtl';
  /** The parts that show cut with an ellipsis. */
  readonly cut: readonly ('place' | 'name')[];
}

test.each<MentionLayout>([
  ...(['in a span', 'in a tooltip trigger’s button'] as const).flatMap((chip) =>
    ([568, 280] as const).flatMap((width) =>
      (['ltr', 'rtl'] as const).flatMap((dir): MentionLayout[] => [
        {chip, width, dir, name: 'pi', cut: []},
        {chip, width, dir, name: 'mitsuhiko', cut: []},
      ]),
    ),
  ),
  // Not in a span: there, a long name stayed within its chip before the fix too.
  ...([568, 280] as const).flatMap((width) =>
    (['ltr', 'rtl'] as const).map((dir): MentionLayout => ({
      chip: 'in a tooltip trigger’s button',
      width,
      dir,
      name: longName,
      cut: ['name'],
    })),
  ),
  {chip: 'after a medium place', width: 568, dir: 'ltr', name: 'pi', cut: []},
  {chip: 'after a medium place', width: 568, dir: 'rtl', name: 'pi', cut: []},
  {chip: 'after a short place', width: 568, dir: 'ltr', name: longName, cut: ['name']},
])(
  'keeps a mention $chip within its chip, in a $width px $dir prompt: @$name',
  async ({chip, name, width, dir, cut}) => {
    const {container} = render(
      <div dir={dir}>
        <Composer.Root
          toText={toText}
          defaultValue={[{id: name, label: name}]}
          renderChip={({label}) => chips[chip](label)}
        >
          <Composer.Prompt aria-label="Message" style={{inlineSize: width}} />
        </Composer.Root>
      </div>,
    );
    await expect.poll(() => container.querySelector('[data-mention]')).not.toBeNull();
    await document.fonts.ready;
    const prompt = page.getByRole('textbox', {name: 'Message'}).element();
    const host = container.querySelector('[data-chip-content]');
    const mention = container.querySelector('[data-mention]');
    const box = mention?.getBoundingClientRect() ?? new DOMRect();
    expect({
      inChip: isInside(box, host?.getBoundingClientRect() ?? new DOMRect()),
      inPrompt: isInside(box, prompt.getBoundingClientRect()),
      cut: [
        ...(isCut(mention?.previousElementSibling ?? null) ? ['place'] : []),
        ...(isCut(mention) ? ['name'] : []),
      ],
    }).toEqual({inChip: true, inPrompt: true, cut});
  },
);
