import {SyncIcon} from '@earendil-works/elanor-icons-react';
import {Button, Message, Notice, Prose} from '@earendil-works/elanor-react';
import {useEffect, useState} from 'react';

import styles from './notice.module.css';

/** How long each wait lasts before the next try, in milliseconds. */
const waits = [3000, 6000];

type Retry =
  | {
      readonly status: 'waiting' | 'trying';
      readonly attempt: number;
      readonly start: number;
      readonly end: number;
    }
  | {readonly status: 'failed' | 'answered'};

/** Your words for the wait, ticking once a second until `end`. */
function Countdown({end}: {readonly end: number}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const left = end - now;
    if (left <= 0) return undefined;
    // On the second boundaries before `end`, so the number changes as the wait reaches it.
    const timer = setTimeout(() => setNow(Date.now()), left % 1000 || 1000);
    return () => clearTimeout(timer);
  }, [end, now]);
  return <>Trying again in {Math.max(0, Math.ceil((end - now) / 1000))}s</>;
}

function wait(attempt: number): Retry {
  const start = Date.now();
  return {status: 'waiting', attempt, start, end: start + (waits[attempt] ?? 0)};
}

export default function NoticeRetry() {
  const [request, setRequest] = useState(1);
  // Demo only: opens after the last try, so the page doesn't announce tries as it opens. Start
  // yours with the first wait.
  const [retry, setRetry] = useState<Retry>({status: 'failed'});

  // Demo only: your requests' answers set these, not timers. Every try here fails, until a person
  // presses Try again.
  useEffect(() => {
    if (retry.status === 'waiting') {
      const timer = setTimeout(
        () => setRetry({...retry, status: 'trying'}),
        retry.end - Date.now(),
      );
      return () => clearTimeout(timer);
    }
    if (retry.status === 'trying') {
      const next = retry.attempt + 1;
      const timer = setTimeout(
        () => setRetry(next < waits.length ? wait(next) : {status: 'failed'}),
        1500,
      );
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [retry]);

  const retrying = retry.status === 'waiting' || retry.status === 'trying';
  return (
    <div className={styles.stack}>
      <Message.Root aria-label="You" align="end">
        <Message.Bubble>
          <Message.Text>Summarize the failing tests in the last CI run.</Message.Text>
        </Message.Bubble>
      </Message.Root>
      {retry.status === 'answered' ? (
        <Message.Root aria-label="Agent">
          <Prose>
            <p>
              Two tests failed, both in the checkout flow: the coupon field rejects codes in lower
              case, and the total skips the shipping fee for addresses outside the EU.
            </p>
          </Prose>
        </Message.Root>
      ) : (
        <Notice.Root
          key={request}
          semantic={retry.status === 'failed' ? 'negative' : 'warning'}
          active={retry.status === 'trying'}
        >
          <Notice.Icon>{retrying ? <SyncIcon /> : null}</Notice.Icon>
          <Notice.Title>Overloaded</Notice.Title>
          {retrying ? (
            <>
              <Notice.Count>
                {retry.status === 'trying' ? 'Trying again now' : <Countdown end={retry.end} />}
              </Notice.Count>
              <Notice.Progress start={retry.start} end={retry.end} />
            </>
          ) : (
            <Notice.Actions>
              <Notice.Action onClick={() => setRetry({status: 'answered'})}>
                Try again
              </Notice.Action>
            </Notice.Actions>
          )}
        </Notice.Root>
      )}
      {/* Demo only: your request starts the notice, not a button. */}
      <div className={styles.controls}>
        <Button
          hierarchy="secondary"
          density="compact"
          onClick={() => {
            setRequest(request + 1);
            setRetry(wait(0));
          }}
        >
          Send again
        </Button>
      </div>
    </div>
  );
}
