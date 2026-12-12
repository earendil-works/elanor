import {afterEach, beforeEach, describe, expect, test} from 'vitest';
import {commands, page, userEvent} from 'vitest/browser';

import * as Message from '../src/message/index.ts';
import {render} from './render.tsx';

const sentence = 'The release ships the new composer, its suggestions and the side navigation. ';
// Far more than 12 lines 300px wide, fewer 1000px wide.
const long = sentence.repeat(14);

function Text({width}: {readonly width: number}) {
  return (
    <div style={{inlineSize: width}}>
      <Message.Text>{long}</Message.Text>
    </div>
  );
}

test('keeps a person’s Show more when the cut goes away and comes back (#172)', async () => {
  const {rerender} = render(<Text width={300} />);
  const toggle = page.getByRole('button');
  await userEvent.click(page.getByRole('button', {name: 'Show more'}));
  await expect.element(toggle).toHaveAccessibleName('Show less');
  await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');

  rerender(<Text width={1000} />);
  await expect.element(toggle).not.toBeInTheDocument();

  rerender(<Text width={300} />);
  await expect.element(toggle).toHaveAccessibleName('Show less');
  await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
});

function Pending({pending}: {readonly pending: boolean}) {
  return (
    <Message.Root align="end" time="14:32">
      <Message.Bubble data-testid="bubble">
        <Message.Text>
          <p>On my way</p>
        </Message.Text>
        <Message.Info>
          {pending ? (
            <Message.Status label="Not sent yet">
              <Message.PendingIcon />
            </Message.Status>
          ) : null}
          <Message.Time dateTime="2026-11-30T14:32" />
        </Message.Info>
      </Message.Bubble>
    </Message.Root>
  );
}

const bubbleWidth = () => page.getByTestId('bubble').element().getBoundingClientRect().width;

test('keeps room for a status only while there is one', async () => {
  const {rerender} = render(<Pending pending />);
  await expect.element(page.getByRole('button', {name: 'Not sent yet'})).toBeInTheDocument();
  const withStatus = bubbleWidth();

  rerender(<Pending pending={false} />);
  await expect.element(page.getByRole('button')).not.toBeInTheDocument();
  // The 12px icon and the gap before the time.
  await expect.poll(() => withStatus - bubbleWidth()).toBeGreaterThan(12);
});

describe('with motion', () => {
  beforeEach(async () => {
    await commands.emulateReducedMotion('no-preference');
  });
  afterEach(async () => {
    await commands.emulateReducedMotion('reduce');
  });

  test('closes a status’s room rather than dropping it', async () => {
    const {container, rerender} = render(<Pending pending />);
    await expect.element(page.getByRole('button', {name: 'Not sent yet'})).toBeInTheDocument();
    const withStatus = bubbleWidth();
    // The room's transition, on the text's `::after`. Chrome names it by the physical property,
    // such as `padding-left`.
    const room = (event: TransitionEvent) =>
      event.pseudoElement === '::after' && event.propertyName.startsWith('padding-');
    let started: number | undefined;
    let ended = false;
    container.addEventListener('transitionrun', (event) => {
      if (room(event)) started = bubbleWidth();
    });
    container.addEventListener('transitionend', (event) => {
      if (room(event)) ended = true;
    });

    rerender(<Pending pending={false} />);
    await expect.poll(() => ended).toBe(true);
    expect(started).toBeDefined();
    expect(bubbleWidth()).toBeLessThan(started ?? 0);
    expect(withStatus - bubbleWidth()).toBeGreaterThan(12);
  });
});
