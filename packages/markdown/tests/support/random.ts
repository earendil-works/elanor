// The same random texts at every run: mulberry32, a 32-bit generator that repeats after 2^32 calls,
// in integer arithmetic, so nothing rounds.

/** A generator from `seed`: each call gives a whole number from 0 up to, not including, `below`. */
export function seeded(seed: number): (below: number) => number {
  let state = seed >>> 0;
  return (below) => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}

/** `count` texts, each of 1 to `most` of `pieces` picked by `random`. */
export function* texts(
  random: (below: number) => number,
  pieces: readonly string[],
  count: number,
  most: number,
): Generator<string> {
  for (let index = 0; index < count; index++) {
    yield Array.from({length: 1 + random(most)}, () => pieces[random(pieces.length)]).join('');
  }
}
