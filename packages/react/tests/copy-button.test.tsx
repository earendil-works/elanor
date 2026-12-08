import {renderToString} from 'react-dom/server';
import {expect, onTestFinished, test, vi} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import {createCopyButton} from '../src/copy-button/copy-button.behavior.ts';
import {CopyButton} from '../src/copy-button/copy-button.tsx';
import {render, renderHtml} from './render.tsx';

const command = 'pnpm add @earendil-works/elanor-react';

test.each<{readonly kind: 'React' | 'static'; readonly copies: boolean; readonly result: string}>([
  {kind: 'React', copies: true, result: 'Copied.'},
  {kind: 'React', copies: false, result: 'Could not copy. Try again or copy manually.'},
  {kind: 'static', copies: true, result: 'Copied.'},
  {kind: 'static', copies: false, result: 'Could not copy. Try again or copy manually.'},
])('a $kind copy button shows and says “$result”', async ({kind, copies, result}) => {
  const writeText = vi.spyOn(navigator.clipboard, 'writeText');
  onTestFinished(() => writeText.mockRestore());
  if (copies) writeText.mockResolvedValue();
  else writeText.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
  if (kind === 'React') {
    render(<CopyButton value={command} />);
  } else {
    const button = renderHtml(renderToString(<CopyButton value={command} />)).querySelector(
      'button',
    );
    if (!button) throw new Error('No button.');
    onTestFinished(createCopyButton(button).destroy);
  }

  const button = page.getByRole('button', {name: 'Copy'});
  await expect.element(button).toHaveAttribute('title', 'Copy');
  await userEvent.click(button);
  await expect.element(button).toHaveAttribute('data-copy-state', copies ? 'copied' : 'error');
  await expect.element(button).toHaveAttribute('title', result);
  await expect.element(page.getByRole('status')).toHaveTextContent(result);
  expect(writeText.mock.calls).toEqual([[command]]);
});
