import {Button, Link, List, Prose, Text, TextReveal} from '@earendil-works/elanor-react';
import type {TextRevealHandle} from '@earendil-works/elanor-react';
import {useEffect, useState, type ReactNode} from 'react';

import styles from './demo.module.css';

const OPENING =
  'The build fails because scripts/build.mjs still imports ./theme.css, which moved to src/ui/ last week. I fixed the import and the build is green again.';
const STEPS = [
  'Fixed the import in build.mjs.',
  'Removed the old file: nothing else imports it.',
  'Fixed the same path in the docs build.',
];
const CLOSING = 'Both builds pass now, locally and in CI. ';
const LINK = "esbuild's notes on resolving paths";
const END = ' explain why the old path still worked on your machine.';
const PARTS = [OPENING, ...STEPS, CLOSING, LINK, END];
const LENGTH = PARTS.join('').length;

/**
 * Demo only: this simulates a stream with a long pause before the last burst.
 * Render the text from your stream instead.
 */
const BURSTS = [
  [80, 14],
  [40, 31],
  [120, 6],
  [60, 42],
  [90, 23],
  [30, 60],
  [140, 18],
  [70, 37],
  [900, LENGTH],
] as const;

/** How many of the answer's characters arrived in run `run`. */
function useStream(run: number): number {
  const [stream, setStream] = useState({run, arrived: 0});
  useEffect(() => {
    let arrived = 0;
    let burst = 0;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      const [delay, size] = BURSTS[burst]!;
      timer = setTimeout(() => {
        arrived = Math.min(arrived + size, LENGTH);
        setStream({run, arrived});
        burst += 1;
        if (arrived < LENGTH) next();
      }, delay);
    };
    next();
    return () => clearTimeout(timer);
  }, [run]);
  return stream.run === run ? stream.arrived : 0;
}

/** The first `arrived` characters of `parts`, written one after the other, part by part. */
function arrivedOf(parts: readonly string[], arrived: number): string[] {
  let start = 0;
  return parts.map((part) => {
    const shown = part.slice(0, Math.max(arrived - start, 0));
    start += part.length;
    return shown;
  });
}

/**
 * Show each list marker with its first letter (`with-next`). Pause at the `hold` span
 * until the full link arrives, then replace the span with the `whole` link.
 */
function Answer({arrived}: {readonly arrived: number}) {
  const [opening, ...shown] = arrivedOf(PARTS, arrived);
  const steps = shown.slice(0, STEPS.length).filter(Boolean);
  const [closing, link, end] = shown.slice(STEPS.length);
  let rest: ReactNode = null;
  if (link === LINK) {
    rest = (
      <>
        <Link href="#" data-reveal="whole">
          {link}
        </Link>
        {end}
      </>
    );
  } else if (link) {
    rest = <span data-reveal="hold" />;
  }
  return (
    <>
      <Text>{opening}</Text>
      {steps.length > 0 ? (
        <List.Root>
          {steps.map((step, index) => (
            <List.Item key={index} data-reveal="with-next">
              {step}
            </List.Item>
          ))}
        </List.Root>
      ) : null}
      {closing ? (
        <Text>
          {closing}
          {rest}
        </Text>
      ) : null}
    </>
  );
}

interface FooterProps {
  readonly handle: TextRevealHandle;
  readonly onRepeat: () => void;
}

/** Wait for the last letter before showing the footer. */
function Footer({handle, onRepeat}: FooterProps) {
  const revealing = TextReveal.useRevealing(handle);
  if (revealing) return null;
  return (
    <footer>
      <Button hierarchy="secondary" onClick={onRepeat}>
        Write again
      </Button>
    </footer>
  );
}

export default function TextRevealDemo() {
  const [run, setRun] = useState(() => ({id: 0, handle: TextReveal.createHandle()}));
  const arrived = useStream(run.id);
  return (
    <div className={styles.answer}>
      <TextReveal.Root
        key={run.id}
        handle={run.handle}
        complete={arrived === LENGTH}
        render={<Prose />}
      >
        <Answer arrived={arrived} />
      </TextReveal.Root>
      <Footer
        handle={run.handle}
        onRepeat={() => setRun({id: run.id + 1, handle: TextReveal.createHandle()})}
      />
    </div>
  );
}
