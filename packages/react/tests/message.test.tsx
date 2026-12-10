import {expect, test} from 'vitest';
import {page, userEvent} from 'vitest/browser';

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
