/** The reveal's timing, from the tokens on its Root. */
export interface Pace {
  /** `semantic.number.transcript.reveal.pace`: the least pace, in characters a second. */
  readonly least: number;
  /** `semantic.duration.transcript.reveal.catchUp`, in ms: what arrived shows within it. */
  readonly catchUp: number;
  /** `semantic.transition.fade.content`'s duration, in ms: how long a letter fades in. */
  readonly fade: number;
}

/**
 * How quickly the pace follows its target, in ms to move about two thirds of the way: quicker up
 * than down, so a burst is met at once and the pace slows down gently once it's shown.
 */
const RISING = 60;
const FALLING = 200;
/** The least time the pace is set to show the rest in, so a burst's last letters don't race. */
const LEAST_LEFT = 50;

/**
 * The pace after `elapsed` ms, in characters a second: at least `pace.least`, and fast enough to
 * show the `behind` characters that arrived but don't show yet in the `left` ms until their
 * catch-up ends, moved gently from `speed`, the pace before.
 */
export function nextSpeed(
  pace: Pace,
  speed: number,
  behind: number,
  left: number,
  elapsed: number,
): number {
  const target = Math.max(pace.least, (behind * 1000) / Math.max(left, LEAST_LEFT));
  const smoothing = target > speed ? RISING : FALLING;
  return Math.max(pace.least, speed + (target - speed) * (1 - Math.exp(-elapsed / smoothing)));
}
