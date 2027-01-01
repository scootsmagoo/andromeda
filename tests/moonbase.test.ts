import { describe, expect, it } from 'vitest';
import { PURPOSES, aired, alongWall, lanes, planBase, purposeOf, roomAt } from '../src/universe/moonbase';
const flat = () => 0, hilly = (x: number, z: number) => Math.sin(x / 31) * 2.2 + Math.cos(z / 27) * 2.4 + x * 0.03;
describe('moon bases', () => {
  it('gives the bases of one world different work', () => { for (const type of ['barren', 'ice'] as const) for (let s = 1; s < 30; s++) { const l = Array.from({ length: 9 }, (_, nth) => purposeOf({ seed: s * 977, type }, { nth })); expect(new Set(l).size).toBe(9); expect(l.includes(type === 'ice' ? 'helium' : 'ice')).toBe(false); } });
  for (const p of PURPOSES) it(`${p} is one building that can be walked through`, () => {
    for (const g of [flat, hilly]) for (const seed of [1, 2, 3, 4]) {
      const P = planBase(p, seed, g); expect(P.locks.length).toBeGreaterThan(1); expect(P.crew).toBeGreaterThan(11); expect(P.crew).toBeLessThan(25);
      for (const k of ['lobby', 'canteen', 'green', 'control'] as const) expect(P.rooms.some((r) => r.kind === k)).toBe(true); expect(P.rooms.some((r) => r.kind === 'bunks' || r.kind === 'cells')).toBe(true);
      // Nothing stands in anything else.
      for (const [i, a] of P.rooms.entries()) for (const b of P.rooms.slice(i + 1)) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (a.round && b.round) expect(d, `${a.kind} ${b.kind}`).toBeGreaterThan(a.hx + b.hx + 1); }
      for (const t of P.tubes) {
        const dx = t.x1 - t.x0, dz = t.z1 - t.z0, l = Math.hypot(dx, dz), A = P.rooms[t.a]!, B = P.rooms[t.b]!; expect(l, `${p} ${A.kind}-${B.kind}`).toBeGreaterThan(1.5); expect(l).toBeLessThan(45); expect(Math.abs(t.y1 - t.y0) / l).toBeLessThan(0.23);
        // Square to both walls it goes through.
        const a = Math.atan2(dx, dz), da = A.doors.find((d) => d.x === t.x0 && d.z === t.z0)!, db = B.doors.find((d) => d.x === t.x1 && d.z === t.z1)!; expect(Math.cos(a - da.a), `${p} ${A.kind}-${B.kind}`).toBeGreaterThan(0.985); expect(Math.cos(a - db.a), `${p} ${A.kind}-${B.kind}`).toBeLessThan(-0.985);
        for (let i = 1; i < 6; i++) { const x = t.x0 + (dx * i) / 6, z = t.z0 + (dz * i) / 6; expect(aired(P, x, z)).toBe(true); expect(t.y0 + ((t.y1 - t.y0) * i) / 6).toBeGreaterThan(g(x, z)); const r = roomAt(P, x, z); expect(r, `${p}: passage ${A.kind}-${B.kind} through ${P.rooms[r]?.kind}`).toBe(-1); }
      }
      for (const L of P.locks) { const x = L.x + Math.sin(L.a) * (5 + L.run), z = L.z + Math.cos(L.a) * (5 + L.run); expect(roomAt(P, x, z), `${p} lock comes out in the ${P.rooms[roomAt(P, x, z)]?.kind}`).toBe(-1); expect(aired(P, x, z)).toBe(false); expect(Math.abs(L.y - L.foot) / L.run).toBeLessThan(0.5); }
      for (const q of P.pads) for (const r of P.rooms) expect(Math.hypot(q.x - r.x, q.z - r.z), `${p} pad ${r.kind}`).toBeGreaterThan(q.R + Math.max(r.hx, r.hz) + 3);
      for (const r of P.rooms) for (const s of alongWall(r, 2, 0.8)) { expect(roomAt(P, s.x, s.z)).toBe(P.rooms.indexOf(r)); expect(roomAt(P, s.x + Math.sin(s.r), s.z + Math.cos(s.r))).toBe(P.rooms.indexOf(r)); }
      const W = lanes(P), seen = new Set([0]); for (const i of seen) for (const j of W.to[i]!) seen.add(j); expect(seen.size).toBe(W.at.length);
    }
  });
});
