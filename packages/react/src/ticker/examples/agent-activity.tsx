import {
  AutoAwesomeIcon,
  BuildIcon,
  ChevronRightIcon,
  DraftIcon,
  SearchIcon,
  TerminalIcon,
} from '@earendil-works/elanor-icons-react';
import {Button, InlineCode, Ticker} from '@earendil-works/elanor-react';
import {useEffect, useRef, useState, type ReactNode} from 'react';

import styles from './agent-activity.module.css';

type Kind = 'think' | 'read' | 'search' | 'run';

interface Step {
  readonly id: string;
  readonly kind: Kind;
  readonly target?: string;
  readonly failed?: boolean;
}

interface Run {
  readonly id: number;
  readonly startedAt: number;
  readonly endedAt?: number;
  readonly steps: readonly Step[];
  readonly thought?: string;
}

const WORDS = {
  think: {icon: <AutoAwesomeIcon />, now: 'Thinking…', done: 'Thought', code: false},
  read: {icon: <DraftIcon />, now: 'Reading', done: 'Read', code: false},
  search: {icon: <SearchIcon />, now: 'Searching', done: 'Searched', code: true},
  run: {icon: <TerminalIcon />, now: 'Running', done: 'Ran', code: true},
} satisfies Record<Kind, {icon: ReactNode; now: string; done: string; code: boolean}>;

const SCRIPT: readonly Omit<Step, 'id'>[] = [
  {kind: 'think'},
  {kind: 'read', target: 'build.mjs'},
  {kind: 'search', target: "rg --hidden -g '!node_modules' 'theme.css' src docs"},
  {kind: 'run', target: 'npm test'},
];

const THOUGHT = [
  "The import of ./theme.css fails because the file moved to src/ui/ last week. I'll read build.mjs to see how it finds the theme, fix the path, then run the tests.",
  'The docs build imports the theme too, and so does the storybook config, so a search for every import of the old path comes first.',
  'If the tests mock the theme, the mock needs the new path as well; otherwise they pass while the build still fails.',
  'After the fix: a full build, not only the tests, since the error only shows in CI.',
].join('\n');

function format(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

// One interval for every running clock, writing their text: a second costs no React render.
const clocks = new Map<HTMLElement, number>();
let interval: ReturnType<typeof setInterval> | undefined;
function tick() {
  for (const [element, from] of clocks) element.textContent = format(Date.now() - from);
}

function Elapsed({from, to}: {readonly from: number; readonly to?: number | undefined}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (to !== undefined || !element) return;
    clocks.set(element, from);
    tick();
    interval ??= setInterval(tick, 1000);
    return () => {
      clocks.delete(element);
      if (clocks.size === 0) {
        clearInterval(interval);
        interval = undefined;
      }
    };
  }, [from, to]);
  return <span ref={ref}>{to === undefined ? null : format(to - from)}</span>;
}

// Demo only: a thought streams in from your model. This writes it in at about 300 characters a
// second, so Detail grows a line at a time; with reduced motion it shows whole.
const CHUNK = 6;
const CHUNK_MS = 20;

function Thought({text}: {readonly text: string}) {
  const [length, setLength] = useState(() =>
    matchMedia('(prefers-reduced-motion: reduce)').matches ? text.length : 0,
  );
  useEffect(() => {
    if (length >= text.length) return;
    const timer = setTimeout(() => setLength(length + CHUNK), CHUNK_MS);
    return () => clearTimeout(timer);
  }, [length, text]);
  return text.slice(0, length);
}

function StepWords({step, running}: {readonly step: Step; readonly running: boolean}) {
  const words = WORDS[step.kind];
  return (
    <>
      {words.icon}
      <span className={styles.verb}>{running ? words.now : words.done}</span>
      {step.target === undefined ? null : ' '}
      {step.target === undefined ? null : words.code ? (
        <InlineCode variant="plain">{step.target}</InlineCode>
      ) : (
        <bdi>{step.target}</bdi>
      )}
    </>
  );
}

function summaryOf(steps: readonly Step[]): string {
  const count = (kind: Kind) => steps.filter((step) => step.kind === kind).length;
  const parts = [
    count('read') && (count('read') === 1 ? 'read a file' : `read ${count('read')} files`),
    count('search') &&
      (count('search') === 1 ? 'searched once' : `searched ${count('search')} times`),
    count('run') && (count('run') === 1 ? 'ran a command' : `ran ${count('run')} commands`),
  ].filter(Boolean);
  const words = parts.join(', ') || 'thought';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export default function TickerAgentActivity() {
  const [run, setRun] = useState<Run>(() => ({id: 1, startedAt: Date.now(), steps: []}));
  const [shown, setShown] = useState<string>();
  const done = run.endedAt !== undefined;
  const failed = run.steps.filter((step) => step.failed).length;
  const last = run.steps.at(-1);

  return (
    <div className={styles.chat}>
      <div className={styles.toolbar}>
        {/* Demo only: your agent's events change the run, not buttons. */}
        <div className={styles.controls}>
          <Button
            hierarchy="secondary"
            density="compact"
            disabled={done || run.steps.length === SCRIPT.length}
            onClick={() => {
              setRun((current) => {
                const next = SCRIPT[current.steps.length];
                if (!next) return current;
                return {
                  ...current,
                  steps: [...current.steps, {...next, id: `step-${current.steps.length + 1}`}],
                  thought: next.kind === 'think' ? THOUGHT : current.thought,
                };
              });
            }}
          >
            Next step
          </Button>
          <Button
            hierarchy="secondary"
            density="compact"
            disabled={done || last === undefined || last.kind === 'think' || last.failed}
            onClick={() =>
              setRun((current) => ({
                ...current,
                steps: current.steps.map((step, index) =>
                  index === current.steps.length - 1 ? {...step, failed: true} : step,
                ),
              }))
            }
          >
            Fail the step
          </Button>
          <Button
            hierarchy="secondary"
            density="compact"
            disabled={done}
            onClick={() => setRun((current) => ({...current, endedAt: Date.now()}))}
          >
            Finish the run
          </Button>
          <Button
            hierarchy="secondary"
            density="compact"
            onClick={() => {
              setShown(undefined);
              setRun((current) => ({id: current.id + 1, startedAt: Date.now(), steps: []}));
            }}
          >
            Start a run
          </Button>
        </div>
        {/* Demo only: your steps view opens beside the transcript, at the step in front. */}
        <p className={styles.steps}>
          {shown === undefined ? 'Steps view closed' : `Steps view open at "${shown}"`}
        </p>
      </div>
      {/* Demo only: a fixed transcript area; yours scrolls and keeps the reader's place. */}
      <div className={styles.transcript}>
        {/* One Root per run, keyed by it: "Working" is announced at the start, the summary at the end. */}
        <Ticker.Root key={run.id} active={!done}>
          <Ticker.Line
            render={(props, {value}) => (
              <button
                {...props}
                type="button"
                aria-expanded={shown !== undefined}
                onClick={() => setShown(shown === undefined ? value : undefined)}
              />
            )}
          >
            <Ticker.Viewport>
              {run.steps.length === 0 ? (
                <Ticker.Item key="waiting" value="waiting">
                  <BuildIcon />
                  Working…
                </Ticker.Item>
              ) : null}
              {run.steps.map((step) => (
                <Ticker.Item
                  key={step.id}
                  value={step.id}
                  semantic={step.failed ? 'negative' : 'neutral'}
                >
                  <StepWords step={step} running={step === last && !done && !step.failed} />
                </Ticker.Item>
              ))}
              {done ? (
                <Ticker.Item key="done" value="done">
                  {summaryOf(run.steps)}
                  <span className={styles.extra}>
                    <span className={styles.visuallyHidden}>, </span>
                    {run.steps.length} {run.steps.length === 1 ? 'step' : 'steps'}
                  </span>
                  {failed ? (
                    <span className={styles.extra} data-semantic="negative">
                      <span className={styles.visuallyHidden}>, </span>
                      {failed} failed
                    </span>
                  ) : null}
                </Ticker.Item>
              ) : null}
            </Ticker.Viewport>
            <Ticker.End aria-hidden>
              <Elapsed from={run.startedAt} to={run.endedAt} />
              <ChevronRightIcon className={styles.chevron} />
            </Ticker.End>
          </Ticker.Line>
          {!done && run.thought !== undefined ? (
            <Ticker.Detail>
              <Thought key={run.thought} text={run.thought} />
            </Ticker.Detail>
          ) : null}
        </Ticker.Root>
      </div>
    </div>
  );
}
