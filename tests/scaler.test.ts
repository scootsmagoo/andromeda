import { describe, expect, it } from 'vitest';
import { RUNGS, Scaler } from '../src/render/scaler';

/** Plays so many seconds; `cost` says what a frame takes at a given rung, and the screen rounds it up to its own beat. */
const play = (s: Scaler, secs: number, cost: (scale: number, t: number) => number, beat = 1000 / 60) => { let t = 0; const seen: number[] = []; while (t < secs * 1000) { const ms = Math.ceil(cost(s.scale, t) / beat - 1e-6) * beat; t += ms; if (s.feed(ms)) seen.push(s.rung); } return seen; };

describe('sharpness against smoothness', () => {
  it('leaves a quick machine alone', () => { const s = new Scaler(); expect(play(s, 60, () => 9)).toEqual([]); });
  it('takes no notice of a hitch', () => { const s = new Scaler(); play(s, 5, () => 9); for (let i = 0; i < 5; i++) s.feed(700); expect(play(s, 20, () => 9)).toEqual([]); });
  it('settles where a slow card keeps up', () => { const s = new Scaler(); play(s, 60, (k) => 26 * k * k); expect(26 * s.scale ** 2).toBeLessThan(17); expect(s.scale).toBeGreaterThan(0.6); });
  it('comes back after a rough patch, on a sixty hertz screen', () => {
    const s = new Scaler(); play(s, 20, (k) => 40 * k * k); expect(s.rung).toBeGreaterThan(2);
    play(s, 120, () => 9); expect(s.rung).toBe(0);
  });
  it('does not keep trying what failed', () => { const s = new Scaler(); play(s, 60, (k) => 26 * k * k); expect(play(s, 600, (k) => 26 * k * k).length).toBeLessThan(14); });
  it('does not blur for nothing', () => { const s = new Scaler(); play(s, 40, () => 33); expect(s.rung).toBe(0); });
  it('never leaves the ladder', () => { const s = new Scaler(); play(s, 60, (k) => 90 * k + 5); expect(s.scale).toBeGreaterThanOrEqual(RUNGS.at(-1)!); });
});
