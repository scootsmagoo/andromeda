import { describe, expect, it } from 'vitest';
import { GAP, Line, TAIL, TRAIN, VAN, WHOLE, carGap, spot } from '../src/game/wilds/express/plan';

describe('the Night Express', () => {
  const l = new Line(77), o = spot(), q = { s: 0, x: 0, y: 0, far: 0 };
  it('is about eleven kilometres long, with room between the carriages', () => {
    expect(WHOLE).toBeGreaterThan(10400); expect(WHOLE).toBeLessThan(11600); expect(TAIL).toBeLessThan(WHOLE); expect(TRAIN[VAN]!.kind).toBe('van');
    for (let i = 1; i < TRAIN.length; i++) expect(TRAIN[i]!.back - TRAIN[i]!.len / 2 - TRAIN[i - 1]!.back - TRAIN[i - 1]!.len / 2).toBeCloseTo(GAP);
  });
  it('goes round once and comes back to where it was, inside its own space, for any seed', () => {
    for (const seed of [1, 77, 4242, 99999]) { const m = new Line(seed); let px = 0, py = 0, pz = 0; for (let s = 0; s <= m.L + 100; s += 100) { m.at(s, o); expect(Math.hypot(o.px, o.py, o.pz)).toBeLessThan(56e3); if (s) expect(Math.hypot(o.px - px, o.py - py, o.pz - pz)).toBeLessThan(125); px = o.px; py = o.py; pz = o.pz; } }
  });
  it('has square frames, and turns no train could not take', () => {
    let tx = 0, ty = 0, tz = 0; for (let s = 0; s < l.L; s += 250) { l.at(s, o); expect(Math.hypot(o.tx, o.ty, o.tz)).toBeCloseTo(1, 2); expect(Math.abs(o.tx * o.ux + o.ty * o.uy + o.tz * o.uz)).toBeLessThan(0.02); expect(o.uy).toBeGreaterThan(0.6); if (s) expect(tx * o.tx + ty * o.ty + tz * o.tz).toBeGreaterThan(Math.cos(0.1)); tx = o.tx; ty = o.ty; tz = o.tz; }
  });
  it('knows where on the line a point is', () => {
    for (let s = 300; s < l.L; s += 7331) { l.raw(s, o); l.near(o.px + o.rx * 120 + o.ux * 60, o.py + o.ry * 120 + o.uy * 60, o.pz + o.rz * 120 + o.uz * 60, q); expect(Math.abs(l.away(q.s, s))).toBeLessThan(6); expect(q.x).toBeCloseTo(120, 0); expect(q.y).toBeCloseTo(60, 0); }
  });
  it('never runs the train through anything, once the points are over', () => {
    for (const p of l.points) p.side.k = 1; const all = l.points.map(() => true);
    for (let s = 0; s < l.L; s += 120) { l.at(s, o); const x = o.px + o.ux * 40, y = o.py + o.uy * 40, z = o.pz + o.uz * 40; l.near(x, y, z, q); expect(l.solid(x, y, z, q, all), `at ${Math.round(s)}`).toBeGreaterThan(20); }
    for (const seed of [3, 512, 8191]) { const m = new Line(seed); for (let v = -6000; v <= 6000; v += 200) { m.at(m.viaduct.s + v, o); m.near(o.px + o.ux * 40, o.py + o.uy * 40, o.pz + o.uz * 40, q); expect(m.solid(o.px + o.ux * 40, o.py + o.uy * 40, o.pz + o.uz * 40, q, []), `moon ${seed} ${v}`).toBeGreaterThan(20); } }
    const p = l.points[0]!; p.side.k = 0; l.at(p.s, o); l.near(o.px, o.py + 40, o.pz, q); expect(l.solid(o.px, o.py + 40, o.pz, q, all)).toBeLessThan(0); p.side.k = 0;
  });
  it('has nothing of one thing standing in another', () => {
    const at: [number, number][] = [...l.tunnels.map((t) => [t.s, t.len / 2 + 300] as [number, number]), [l.viaduct.s, l.viaduct.len / 2], [l.crossing, 600], [(l.by.s0 + l.by.s1) / 2, (l.by.s1 - l.by.s0) / 2], ...l.points.map((p) => [p.s, 3300] as [number, number])];
    for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) expect(Math.abs(l.away(at[i]![0], at[j]![0])), `${i} ${j}`).toBeGreaterThan(at[i]![1] + at[j]![1]);
  });
  it('is solid inside and not outside', () => { expect(carGap('diner', 222, 0, 40, 0)).toBeLessThan(0); expect(carGap('diner', 222, 100, 40, 0)).toBeCloseTo(76); expect(carGap('diner', 222, 0, -20, 0)).toBeGreaterThan(20); });
});
