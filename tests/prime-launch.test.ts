import { describe, expect, it } from 'vitest';
import { ASFOUND, HELD, LEVERS, pull, rowsAt } from '../src/universe/capital/launch/frame';
import { BOUNDS, FAIR, PERIOD, nthAt, openAt, poseAt, sailing, stageAt } from '../src/universe/capital/launch/timetable';
import { PROMISES, WAVERERS } from '../src/universe/capital/launch/words';

describe('the Launch Fields', () => {
  it('has a ship that never jumps while anybody can see it', () => { for (const home of [false, true]) { let was = poseAt(-PERIOD / 2, home); let h = was.h, x = was.x, on = was.on; for (let s = -PERIOD / 2; s < 80; s += 0.05) { was = poseAt(s, home); if (on && was.on && was.h < 3000) expect(Math.hypot(was.h - h, was.x - x), `at ${s} ${home}`).toBeLessThan(90); expect(Number.isFinite(was.h + was.x + was.tip + was.burn)).toBe(true); h = was.h; x = was.x; on = was.on; } } });
  it('keeps its hours', () => { for (let t = 0; t < 4000; t += 37) { const q = sailing(nthAt(t), null); expect(q.at - t).toBeGreaterThan(-PERIOD); expect(q.at - t).toBeLessThanOrEqual(PERIOD); expect(BOUNDS).toContain(q.bound); } expect(openAt(-100, false)).toBe(true); expect(openAt(10, false)).toBe(false); expect(stageAt(5, false)).toBe(stageAt(6, false)); });
  it('sends them where it is told', () => { expect(sailing(12, FAIR).bound.name).toBe('Fairweather'); });
  it('has a sixth lever, and six pulls to it', () => { const key = (a: readonly boolean[]) => a.map(Number).join(''); let edge: { a: boolean[]; n: number[] }[] = [{ a: [...ASFOUND], n: [] }]; const seen = new Set([key(ASFOUND)]); let got: number[] | null = null; while (edge.length && !got) { const next: typeof edge = []; for (const { a, n } of edge) for (let i = 0; i < LEVERS.length; i++) { const b = pull(a, i); if (!b || seen.has(key(b))) continue; seen.add(key(b)); if (b[5]) { got = [...n, i + 1]; break; } next.push({ a: b, n: [...n, i + 1] }); } edge = next; } expect(got).toEqual([4, 2, 3, 1, 5, 6]); expect(Object.keys(HELD).length).toBeGreaterThan(0); });
  it('writes a board that fits', () => { const w = [6, 14, 10, 4] as const; for (const home of [false, true]) { const r = rowsAt(1234, 5, 6, { to: null, home, straight: false }, w); expect(r.length).toBe(6); for (const q of r) expect(q.text.length).toBeLessThanOrEqual(w[0] + w[1] + w[2] + w[3] + 3); } });
  it('has five people to fill a manifest with', () => { for (const w of WAVERERS) expect(PROMISES.some((p) => p.id === w.wants)).toBe(true); expect(WAVERERS.length).toBeGreaterThanOrEqual(5); });
});
