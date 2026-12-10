import {describe, expect, test} from 'vitest';

import {nextSpeed, paceOf} from '../src/text-reveal/pace.ts';

const pace = {least: 300, catchUp: 600, fade: 300};

describe('nextSpeed', () => {
  test('stays at the least pace when nothing is behind', () => {
    expect(nextSpeed(pace, 300, 0, 600, 16)).toBe(300);
    expect(nextSpeed(pace, 2000, 0, 600, 3000)).toBeCloseTo(300, 0);
  });

  test('heads for the pace that shows what is behind in the time left', () => {
    // 1,600 characters in 600 ms: about 2,667 a second, reached once the pace has settled.
    expect(nextSpeed(pace, 300, 1600, 600, 2000)).toBeCloseTo((1600 * 1000) / 600, 0);
  });

  test('speeds up quicker than it slows down', () => {
    const up = nextSpeed(pace, 300, 1600, 600, 16) - 300;
    const down = 2667 - nextSpeed(pace, 2667, 0, 600, 16);
    expect(up / (2667 - 300)).toBeGreaterThan(down / (2667 - 300));
  });

  test('never drops below the least pace', () => {
    expect(nextSpeed(pace, 0, 0, 600, 16)).toBe(300);
  });
});

describe('paceOf', () => {
  const style = (values: Record<string, string>) => ({
    getPropertyValue: (name: string) => values[name] ?? '',
  });

  test('reads the tokens', () => {
    expect(
      paceOf(
        style({
          '--semantic-number-transcript-reveal-pace': '240',
          '--semantic-duration-transcript-reveal-catch-up': '.5s',
          '--semantic-transition-fade-content-duration': '200ms',
        }),
      ),
    ).toEqual({least: 240, catchUp: 500, fade: 200});
  });

  test("takes the spec's values for tokens the page doesn't have", () => {
    expect(paceOf(style({}))).toEqual({least: 300, catchUp: 600, fade: 300});
  });
});
