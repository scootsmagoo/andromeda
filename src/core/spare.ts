/**
 * Time to spare. A dozen things build themselves a few milliseconds at a time, and each used to help itself without asking who else had.
 * Now they share one purse a frame: whoever asks first is served first, and everybody gets a crumb, so nothing ever stops altogether.
 */
const CRUMB = 0.25;
let left = Infinity, late = 0, dark = false;
/** Nothing on the screen at all: whoever builds may take what it needs. */
export const inTheDark = () => dark;
/** A new frame. `dt` is how long the last one took, in seconds; `hidden` says nobody can see the picture, so there is no hurry to draw it; `black` that there is none, only somebody waiting for one. */
export function newFrame(dt: number, hidden = false, black = false) {
  dark = black;
  if (!black) late += ((dt > 0.024 ? 1 : 0) - late) * 0.1;
  left = black ? 34 : hidden ? 16 : 5 - 2.8 * late;
}
/** Does `step` over and over until it says it has finished (true), the time asked for is up, or the frame has none left. */
export function spend(ms: number, step: () => boolean): boolean {
  const t = performance.now(), have = Math.max(CRUMB, Math.min(ms, left));
  let done = false;
  do done = step(); while (!done && performance.now() - t < have);
  left -= performance.now() - t;
  return done;
}
/** How much of `ms` there is, for those who keep their own clock. Say afterwards what it came to. */
export const spare = (ms: number) => Math.max(CRUMB, Math.min(ms, left));
export const spent = (ms: number) => { left -= ms; };
