// How a run's time grows with its input: the shortest of five runs at a size and five at four times
// it, taken in turns. Work in proportion to the input takes about 4 times as long; work in its
// square, 16 times.

function timed(run: () => void): number {
  const start = performance.now();
  run();
  return performance.now() - start;
}

/** Below this, the larger run is too quick for its time to tell anything: it passes. */
const quick = 25;

/** Growth past this is more than in proportion to the input: 4 is linear, 16 quadratic. */
export const maxGrowth = 8;

/** How many times a growth past `maxGrowth` is measured again before it counts. */
const remeasures = 2;

/** One measure: the shortest times of runs at both sizes, the two sizes in turns. */
function measured<Input>(small: Input, large: Input, run: (input: Input) => void): number {
  let smallTime = Infinity;
  let largeTime = Infinity;
  for (let turn = 0; turn < 5; turn++) {
    smallTime = Math.min(
      smallTime,
      timed(() => run(small)),
    );
    largeTime = Math.min(
      largeTime,
      timed(() => run(large)),
    );
  }
  return largeTime < quick ? 0 : largeTime / Math.max(smallTime, 1);
}

/**
 * How many times longer `run` takes on `make(4 * size)` than on `make(size)`, or `0` when the larger
 * run is under 25 ms. A machine under load slows some runs and not others, which the shortest of
 * runs in turns mostly hides; a growth past `maxGrowth` is measured again, up to twice, and the
 * lowest counts. Work in the input's square grows 16 times at every measure.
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
  let lowest = measured(small, large, run);
  for (let again = 0; again < remeasures && lowest > maxGrowth; again++) {
    lowest = Math.min(lowest, measured(small, large, run));
  }
  return lowest;
}
