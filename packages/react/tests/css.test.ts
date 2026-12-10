import {expect, onTestFinished, test} from 'vitest';

import {durationMs, lengthPx} from '../src/utils/css.ts';

test.each([
  {value: '150ms', ms: 150},
  {value: '.15s', ms: 150},
  {value: ' 0.4s ', ms: 400},
  {value: '0s', ms: 0},
])('reads $value, as a token or a minifier writes it, as $ms ms', ({value, ms}) => {
  expect(durationMs(value)).toBe(ms);
});

test.each([
  {value: '4px', px: 4},
  {value: '1.5em', px: 30},
  {value: '2rem', px: 32},
  {value: 'calc(1em + 2px)', px: 0},
  {value: '10%', px: 0},
])(
  'reads $value as $px px, with a font size of 20px and a root font size of 16px',
  ({value, px}) => {
    const element = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => element.remove());
    element.style.fontSize = '20px';
    expect(lengthPx(value, getComputedStyle(element))).toBe(px);
  },
);
