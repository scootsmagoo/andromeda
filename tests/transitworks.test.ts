import { describe, expect, it } from 'vitest';
import { MAKES, type Mode } from '../src/universe/transit';
import { cabin, floorIn, liftAt, lidIn, pushOut, works, type Slab } from '../src/universe/transitworks';

/** Somebody of ordinary width walking in the frame of a platform, `v` metres a step; falls if there is nothing under them. */
function stroll(S: readonly Slab[], from: [number, number, number], to: readonly [number, number][], ground = -Infinity) {
  const p = { x: from[0], y: from[1], z: from[2] }; let low = p.y, high = p.y;
  for (const [x, z] of to) for (let i = 0; i < 900 && Math.hypot(x - p.x, z - p.z) > 0.3; i++) {
    const d = Math.hypot(x - p.x, z - p.z); p.x += ((x - p.x) / d) * 0.1; p.z += ((z - p.z) / d) * 0.1; pushOut(S, p, 0.4);
    p.y = Math.max(floorIn(S, p.x, p.y, p.z), ground); if (lidIn(S, p.x, p.y, p.z) - p.y < 1.9) throw new Error(`hit their head at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`); low = Math.min(low, p.y); high = Math.max(high, p.y);
  }
  return { ...p, low, high };
}
const sorts: [Mode, number, number][] = [['rail', 10.9, 9.6], ['rail', 16.9, 9.6], ['rail', 4.9, 9.6], ['tram', 5.1, 0.45], ['cable', 9.7, 42], ['cable', 3.7, 42], ['ferry', 9.7, 55.5], ['ferry', 3.7, 42]];
describe('stations', () => {
  it('has steps that go all the way up and down', () => {
    for (const [m, K, H] of sorts) if (m === 'rail') {
      const W = works(m, K, H), s = W.slabs.find((q) => q.k === 'stair')!, x = (s.x0 + s.x1) / 2, up = stroll(W.slabs, [x, -H, s.z1], [[x, s.z0 - 0.8], [3, s.z0 - 1], [3, 10]], -H); expect(up.y).toBeCloseTo(-0.04, 2); expect(Math.hypot(up.x - 3, up.z - 10)).toBeLessThan(0.4);
      const down = stroll(W.slabs, [3, -0.04, 10], [[3, s.z0 - 1], [x, s.z0 - 1], [x, s.z1 + 2]], -H); expect(down.y).toBeLessThan(-H + 0.1);
    }
  });
  it('keeps people from walking off the sides', () => {
    for (const [m, K, H] of sorts) if (m !== 'tram') { const W = works(m, K, H), x1 = Math.max(...W.slabs.filter((s) => s.k === 'deck' && s.x0 < 2).map((s) => s.x1)); for (const [x, z] of [[x1 + 6, 6], [3, 60], [3, -60]] as const) { const p = stroll(W.slabs, [3, -0.04, 3.2], [[x, z]], -H); expect(p.low, `${m} ${K} ${x} ${z}`).toBeGreaterThan(-0.1); } }
  });
  it('lets people on and off, through the doors and nowhere else', () => {
    for (const [m, K, H] of sorts) {
      const W = works(m, K, H), C = cabin(m), all = (open: boolean) => { for (const d of C.doors) d.slab.off = open; return [...W.slabs, ...C.slabs]; }, d = MAKES[m].doors[0]!;
      const on = stroll(all(true), [3, 0, d], [[0, d], [0, MAKES[m].long / 2 - 0.6]], -H); expect(on.low, `${m} aboard`).toBeGreaterThan(m === 'tram' ? -0.46 : -0.08); expect(on.y).toBe(0); expect(on.x).toBeLessThan(1);
      const off = stroll(all(true), [0, 0, 0], [[0, d], [3, d]], -H); expect(off.x).toBeGreaterThan(2.6);
      const no = stroll(all(false), [3, 0, d], [[0, d]], -H); expect(no.x).toBeGreaterThan(1.3);
      const in_ = stroll(all(false), [0, 0, 0], [[9, d], [-9, 0], [0, 30], [0, -30]], -H); expect(Math.abs(in_.x)).toBeLessThan(MAKES[m].hw); expect(in_.y).toBe(0);
    }
  });
  it('has lifts that wait at both ends and take turns', () => {
    for (const H of [42, 55.5]) for (const w of [0, 1]) { let was = liftAt(H, w, 0).down, top = 0, foot = 0; for (let t = 0; t < 400; t += 0.05) { const l = liftAt(H, w, t); expect(Math.abs(l.down - was)).toBeLessThan(0.5); was = l.down; if (l.still) { if (l.down === 0) top++; else { foot++; expect(l.down).toBe(H); } } } expect(top).toBeGreaterThan(1000); expect(foot).toBeGreaterThan(1000); }
  });
  it('gives everybody somewhere to stand that is not in a wall', () => {
    for (const [m, K, H] of sorts) { const W = works(m, K, H); for (const s of W.spots) { const p = { x: s.x, y: -0.04, z: s.z }; if (!s.sit) expect(pushOut(W.slabs, p, 0.2), `${m} ${s.x} ${s.z}`).toBe(false); expect(floorIn(W.slabs, s.x, 0, s.z)).toBeGreaterThan(-0.2); } expect(cabin(m).seats.length).toBeGreaterThan(4); }
  });
});
