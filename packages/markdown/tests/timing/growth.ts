// How a run's time grows with its input: the shortest of three runs at a size and at four times it.
// Work in proportion to the input takes about 4 times as long; work in its square, 16 times.

function timed(run: () => void): number {
  const start = performance.now();
  run();
  return performance.now() - start;
}

const shortest = (run: () => void) => Math.min(timed(run), timed(run), timed(run));

/** Below this, the larger run is too quick for its time to tell anything: it passes. */
const quick = 25;

/**
 * How many times longer `run` takes on `make(4 * size)` than on `make(size)`, or `0` when the larger
 * run is under 25 ms.
 */
export function growth<Input>(
  make: (size: number) => Input,
  size: number,
  run: (input: Input) => void,
): number {
  const small = make(size);
  const large = make(4 * size);
  // A first run to compile the code paths, so the small runs aren't the ones that compile them.
  run(small);
  const smallTime = shortest(() => run(small));
  const largeTime = shortest(() => run(large));
  return largeTime < quick ? 0 : largeTime / Math.max(smallTime, 1);
}

/** Growth past this is more than in proportion to the input: 4 is linear, 16 quadratic. */
export const maxGrowth = 8;
