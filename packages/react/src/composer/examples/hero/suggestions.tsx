import {PersonIcon, SmartToyIcon} from '@earendil-works/elanor-icons-react';
import {
  Composer,
  type ComposerSuggestionMatch,
  type ComposerSuggestionResults,
  type ComposerSuggestionTrigger,
} from '@earendil-works/elanor-react';
import {useEffect, useRef, useState} from 'react';

import type {MessageChip} from './chips.tsx';

import styles from '../composer.module.css';

type Command = {
  readonly kind: 'command';
  readonly group: 'Commands' | 'Plugins' | 'Skills' | 'Templates';
  readonly label: string;
  readonly description: string;
  readonly available: boolean;
};

type Member = {
  readonly kind: 'member';
  readonly handle: string;
  readonly name: string;
  readonly agent: boolean;
};

type FileItem = {readonly kind: 'file'; readonly path: string};

type Suggestion = Member | FileItem | Command;

// Demo only: fixed people and agents; list those in your conversation.
const members: readonly Member[] = [
  {kind: 'member', handle: 'ann', name: 'Ann', agent: false},
  {kind: 'member', handle: 'max', name: 'Max', agent: false},
  {kind: 'member', handle: 'pi', name: 'Pi', agent: true},
];

const paths = [
  'README.md',
  'package.json',
  'docs/releases.md',
  'scripts/build.mjs',
  'src/composer/prompt.tsx',
  'src/composer/root.tsx',
];

// Sorted by group, in the order the groups show.
const commands: readonly Command[] = [
  {
    kind: 'command',
    group: 'Commands',
    label: 'compact',
    description: 'Compact the session context',
    available: true,
  },
  {
    kind: 'command',
    group: 'Commands',
    label: 'new',
    description: 'Start a new session',
    available: true,
  },
  {
    kind: 'command',
    group: 'Plugins',
    label: 'deploy',
    description: 'Needs a clean branch',
    available: false,
  },
  {
    kind: 'command',
    group: 'Skills',
    label: 'review',
    description: 'Review the current branch',
    available: true,
  },
  {
    kind: 'command',
    group: 'Templates',
    label: 'release-notes',
    description: 'Draft release notes',
    available: true,
  },
];

const triggers: readonly ComposerSuggestionTrigger[] = [
  {character: '@'},
  {character: '/', position: 'start'},
];

const fileMatches = (path: string, query: string) =>
  path.toLowerCase().includes(query.toLowerCase());

function searchFiles(query: string, signal: AbortSignal): Promise<FileItem[]> {
  const found = paths
    .filter((path) => fileMatches(path, query))
    .map((path): FileItem => ({kind: 'file', path}));
  // Demo only: replace the timer with a request to your server that takes `signal`.
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve(found);
    }, 300);
    signal.addEventListener('abort', abort, {once: true});
  });
}

const chipOf = (item: Suggestion): MessageChip => {
  const id = crypto.randomUUID();
  switch (item.kind) {
    case 'member':
      return {kind: 'mention', id, label: item.handle, name: item.name, agent: item.agent};
    case 'file':
      return {kind: 'file', id, label: item.path.split('/').at(-1) ?? item.path, path: item.path};
    case 'command':
      return {kind: 'command', id, label: item.label, description: item.description};
  }
};

const keyOf = (item: Suggestion) => {
  switch (item.kind) {
    case 'member':
      return `@${item.handle}`;
    case 'file':
      return item.path;
    case 'command':
      return `/${item.label}`;
  }
};

/** In display order; `results.items` follows it. */
const groups = [
  'People and agents',
  'Files',
  'Commands',
  'Plugins',
  'Skills',
  'Templates',
] as const;

const groupOf = (item: Suggestion) =>
  item.kind === 'member' ? 'People and agents' : item.kind === 'file' ? 'Files' : item.group;

/** People and agents at once, then the files found for the query. */
function resultsFor(
  match: ComposerSuggestionMatch | null,
  files: ComposerSuggestionResults<FileItem> | undefined,
): ComposerSuggestionResults<Suggestion> | undefined {
  if (!match) return undefined;
  if (match.character === '/')
    return {match, items: commands.filter((command) => command.label.startsWith(match.query))};
  const people = members.filter((member) => member.handle.startsWith(match.query.toLowerCase()));
  // Keep earlier files that still match until this query's files arrive.
  const found =
    files?.match === match
      ? files.items
      : (files?.items.filter((file) => fileMatches(file.path, match.query)) ?? []);
  return {match, items: [...people, ...found]};
}

const renderItem = (item: Suggestion, index: number) => (
  <Composer.SuggestionItem
    key={keyOf(item)}
    index={index}
    disabled={item.kind === 'command' && !item.available}
  >
    {item.kind === 'member' ? (
      <>
        {item.agent ? (
          <SmartToyIcon className={styles.icon} />
        ) : (
          <PersonIcon className={styles.icon} />
        )}
        {item.name}
      </>
    ) : item.kind === 'file' ? (
      item.path
    ) : (
      <>
        {`/${item.label}`}
        <span className={styles.description}>{item.description}</span>
      </>
    )}
  </Composer.SuggestionItem>
);

/** `@` for a person, an agent or a file anywhere a word starts, `/` for a command at the start. */
export function MessageSuggestions() {
  const {insert} = Composer.useActions<MessageChip>();
  const match = Composer.useSuggestionMatch(triggers);
  const [files, setFiles] = useState<ComposerSuggestionResults<FileItem>>();
  const request = useRef<AbortController>(null);

  useEffect(() => {
    if (!match || match.character !== '@') return undefined;
    const controller = new AbortController();
    request.current = controller;
    searchFiles(match.query, controller.signal).then(
      (items) => setFiles({match, items}),
      () => {},
    );
    return () => controller.abort();
  }, [match]);

  const results = resultsFor(match, files);

  return (
    <Composer.Suggestions
      match={match}
      results={results}
      onItemPick={(item, picked, {event}) =>
        insert(chipOf(item), {at: picked.range, reason: 'item-press', event, space: true})
      }
      onOpenChange={(open) => {
        if (!open) request.current?.abort();
      }}
    >
      <Composer.SuggestionStatus />
      <Composer.SuggestionPortal>
        <Composer.SuggestionPositioner>
          <Composer.SuggestionPopup>
            <Composer.SuggestionList aria-label="Suggestions">
              {groups.map((label) => {
                // `index` points into `results.items`, across groups.
                const options = (results?.items ?? []).flatMap((item, index) =>
                  groupOf(item) === label ? [renderItem(item, index)] : [],
                );
                return options.length > 0 ? (
                  <Composer.SuggestionGroup key={label}>
                    <Composer.SuggestionGroupLabel>{label}</Composer.SuggestionGroupLabel>
                    {options}
                  </Composer.SuggestionGroup>
                ) : null;
              })}
            </Composer.SuggestionList>
            <Composer.SuggestionEmpty>
              {match?.character === '@' ? 'No matching people or files' : 'No matching commands'}
            </Composer.SuggestionEmpty>
          </Composer.SuggestionPopup>
        </Composer.SuggestionPositioner>
      </Composer.SuggestionPortal>
    </Composer.Suggestions>
  );
}
