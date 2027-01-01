import { expect, test } from 'vitest';
import { Rng } from '../src/core/rng';
import { CELLS, SEA_Y, floorAt, outside, roofAt } from '../src/universe/harbourcellar';
import { DECK, PORT_STYLES, find, inPad, planPort, styleOf, type PortPlan } from '../src/universe/harbourplan';
import { badNight, theftAt } from '../src/universe/harbourtales';
import { outOf } from '../src/universe/solids';
import { BERTHS, PIERS } from '../src/universe/steads';

/** A beach, a steep shore, and one that climbs to one side. */
const SHORES = [(x: number, z: number) => (z > 2 ? -2.6 - z * 0.05 : 0.5 - z * 0.04 + Math.sin(x * 0.1) * 0.3), (_x: number, z: number) => (z > 2 ? -4 : 1 - z * 0.18), (x: number, z: number) => (z > 2 ? -3 : 1 + Math.max(0, x) * 0.07 - z * 0.05)];
const plans: PortPlan[] = PORT_STYLES.flatMap((s, i) => SHORES.map((g, j) => planPort(100 + i * 7 + j, s, g)));

test('a port is the same port every time', () => { for (const s of PORT_STYLES) { const a = planPort(5, s, SHORES[0]!), b = planPort(5, s, SHORES[0]!); expect(JSON.stringify(a)).toBe(JSON.stringify(b)); } });
test('ports of one world differ', () => { for (let w = 1; w < 30; w++) { const l = new Set([0, 1, 2, 3, 4].map((nth) => styleOf({ seed: w * 977, type: 'ocean' }, { nth, people: null, seed: nth }))); expect(l.size).toBe(5); } });
test('every port has its buildings, a light and somewhere to walk in', () => { for (const p of plans) { for (const u of ['tavern', 'office', 'loft', 'store', 'shed'] as const) expect(find(p, u)?.open).toBe(true); expect(p.blds.length).toBeGreaterThan(9); for (const b of p.blds) for (const v of [b.x, b.z, b.y, b.h, b.w, b.d]) expect(Number.isFinite(v)).toBe(true); expect(p.padAt(p.light.x, p.light.z)).not.toBeNull(); } });
test('the piers are decked from end to end, and the berths are left alone', () => { for (const p of plans) { for (const x of PIERS.x) for (let z = PIERS.from; z < PIERS.to; z += 3) { expect(p.level(x, z)).toBeGreaterThan(DECK - 0.01); if (z > 2) expect(p.level(x, z)).toBeCloseTo(DECK, 1); } for (const b of BERTHS) for (const u of [0.5, 5]) for (const v of [-b.long / 2, 0, b.long / 2]) expect(p.pads.some((q) => inPad(q, b.x + b.side * u, b.z + v))).toBe(false); } });
test('no house stands in the way of the work, the doors or the lanes', () => {
  for (const p of plans) for (const b of p.blds) { if (b.use === 'house' && p.style === 'stilts' && b.z > 11) continue; for (const e of [-0.5, 0.5]) { const [, z] = outOf(b, e * b.w, b.d / 2); expect(z).toBeLessThan(p.style === 'stilts' ? 12 : -4); } if (b.open) { const [x, z] = outOf(b, 0, b.d / 2 + 1.6); expect(p.blds.every((o) => o === b || Math.abs(x - o.x) > o.w / 2 || Math.abs(z - o.z) > o.d / 2)).toBe(true); expect(p.padAt(x, z)).not.toBeNull(); } }
});
test('only one of four fits all three signs', () => { for (let s = 0; s < 200; s++) { const t = theftAt(s), fits = t.suspects.filter((q) => q.marks.every((m, i) => m === t.want[i])); expect(fits.map((q) => q.key)).toEqual([t.thief]); for (const i of [0, 1, 2]) expect(t.suspects.filter((q) => q.marks.every((m, j) => j === i || m === t.want[j])).length).toBe(2); expect(new Set(t.suspects.map((q) => q.key)).size).toBe(4); } });
test('the lamp gives out some nights and not others', () => { let n = 0; for (let d = 0; d < 300; d++) if (badNight(77, d)) n++; expect(n).toBeGreaterThan(50); expect(n).toBeLessThan(150); });
test('one can walk from the ladder to the sea, once the gate is up', () => {
  const r = new Rng(4); for (let i = 0; i < 400; i++) { const c = r.pick(CELLS), x = c.x + r.range(-1, 1) * c.hx, z = c.z + r.range(-1, 1) * c.hz; expect(roofAt(x, z) - floorAt(x, z, true)!).toBeGreaterThan(2); }
  const reach = (open: boolean) => { const seen = new Set(['7,-4']), q = [[7, -4]]; let far = -9; while (q.length) { const [a, b] = q.pop()!, z = b! * 0.25; far = Math.max(far, z); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${a! + u!},${b! + v!}`; if (seen.has(k) || outside((a! + u!) * 0.25, (b! + v!) * 0.25, open) > -0.35) continue; seen.add(k); q.push([a! + u!, b! + v!]); } } return far; };
  expect(reach(false)).toBeLessThan(31); expect(reach(true)).toBeGreaterThan(35); expect(floorAt(1.5, 21, true)!).toBeGreaterThan(SEA_Y); expect(floorAt(2.5, 28, true)!).toBeLessThan(SEA_Y);
});
