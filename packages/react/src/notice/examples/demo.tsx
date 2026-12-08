import {Input, Message, Notice, Prose} from '@earendil-works/elanor-react';
import {useEffect, useRef, useState} from 'react';

import styles from './notice.module.css';

type Request = 'failed' | 'trying' | 'answered' | 'dismissed';

export default function NoticeDemo() {
  const [request, setRequest] = useState<Request>('failed');
  const composer = useRef<HTMLInputElement>(null);
  const answer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(answer.current), []);

  function tryAgain() {
    if (request === 'trying') return;
    setRequest('trying');
    // Demo only: your request's answer removes the notice, not a timer.
    answer.current = setTimeout(() => setRequest('answered'), 2400);
  }

  return (
    <div className={styles.stack}>
      <Message.Root aria-label="You" align="end">
        <Message.Bubble>
          <Message.Text>Summarize the failing tests in the last CI run.</Message.Text>
        </Message.Bubble>
      </Message.Root>
      {request === 'failed' || request === 'trying' ? (
        <Notice.Root
          semantic="negative"
          active={request === 'trying'}
          onClose={() => {
            setRequest('dismissed');
            composer.current?.focus();
          }}
        >
          <Notice.Icon />
          <Notice.Trigger>This request would exceed your account's rate limit.</Notice.Trigger>
          <Notice.Actions>
            <Notice.Action onClick={tryAgain}>Try again</Notice.Action>
          </Notice.Actions>
          <Notice.Close />
          <Notice.Detail>
            <p>
              The model's provider limits how many requests your account makes per minute. Wait a
              minute, or raise the limit in the provider's console.
            </p>
            <p>
              <code>429 · rate_limit_error · req_011CZ8mD3kQpX7vTn4RbHs2W</code>
            </p>
          </Notice.Detail>
        </Notice.Root>
      ) : null}
      {request === 'answered' ? (
        <Message.Root aria-label="Agent">
          <Prose>
            <p>
              Two tests failed, both in the checkout flow: the coupon field rejects codes in lower
              case, and the total skips the shipping fee for addresses outside the EU.
            </p>
          </Prose>
        </Message.Root>
      ) : null}
      <Input ref={composer} aria-label="Message" placeholder="Message" />
    </div>
  );
}
