import { describe, expect, it } from 'vitest';
import { planCity, type City } from '../src/universe/lostcity-plan';
import { FOLKS, folkOf, read, strokes } from '../src/universe/lostcity-tongue';
import type { Folk } from '../src/universe/lostcity-tongue';

const hills = (x: number, z: number) => Math.sin(x * 0.012) * 5 + Math.cos(z * 0.01 + 1) * 4 + Math.sin(x * 0.13 + z * 0.09) * 0.25, bend = 1 / 9e5;
const made = new Map<string, { c: City; worst: number; ms: number }>();
const make = (f: Folk) => { let q = made.get(f.id); if (!q) { const g = planCity(f, 77, 'terran', hills, bend); let worst = 0, r = g.next(), t = performance.now(); const t0 = t; while (!r.done) { r = g.next(); const n = performance.now(); worst = Math.max(worst, n - t); t = n; } made.set(f.id, (q = { c: r.value, worst, ms: t - t0 })); } return q; };
describe('a dead tongue', () => {
  it('has eight signs, six pictures and three questions, and no two signs alike', () => { for (const f of FOLKS) { expect(f.signs.length).toBe(8); expect(f.walls.length).toBe(6); expect(f.riddles.length).toBe(3); expect(new Set(f.signs.map((_, i) => JSON.stringify(strokes(f.id, i)))).size).toBe(8); for (const r of f.riddles) { expect(r.row).not.toContain(r.answer); for (const i of r.row) expect(r.ask).toContain(`{${i}}`); } } });
  it('reads what is known and says what is not', () => { const f = FOLKS[0]!; expect(read(f, 'The {4} drinks {0}', (i) => i === 4)).toBe('The sun drinks [unread sign]'); expect(f.riddles.every((r) => !/[{}]/.test(read(f, r.ask, () => true)))).toBe(true); });
  it('never gives one world the same people twice', () => { for (let s = 1; s < 200; s++) expect(folkOf(s, 'desert', 0).id).not.toBe(folkOf(s, 'desert', 1).id); });
});
describe.each(FOLKS.map((f) => [f.id, f] as const))('the city of %s', (id, f) => {
  it('is large, and all numbers', () => {
    const { c, worst, ms } = make(f); let verts = 0; console.log(id, 'houses', c.houses, 'tris', Math.round(c.m.tris), 'solid', c.m.solid.reduce((n, b) => n + b.m / 3, 0), 'fine', c.m.fine.reduce((n, b) => n + b.m / 3, 0), 'flat', c.m.flat.reduce((n, b) => n + b.m / 3, 0), 'leaf', c.m.leaf.reduce((n, b) => n + b.m / 3, 0), 'things', c.m.S.count, 'bits', c.bits.length / 6, 'tops', c.tops.length, 'ms', Math.round(ms), 'worst', worst.toFixed(1));
    for (const b of [...c.m.solid, ...c.m.fine, ...c.m.flat, ...c.m.leaf]) { verts += b.n; for (let i = 0; i < b.n * 3; i++) if (!Number.isFinite(b.pos[i]!)) throw new Error(`corner ${i} is not a number`); for (let i = 0; i < b.m; i++) if (b.idx[i]! >= b.n) throw new Error('a face with no corner'); } expect(verts).toBeGreaterThan(5e4); expect(c.houses).toBeGreaterThan(55); expect(c.m.tris).toBeLessThan(400e3); expect(c.m.solid.reduce((n, b) => n + b.m / 3, 0)).toBeLessThan(250e3);
  });
  it('lets one get to everything that matters', () => {
    const { c } = make(f), S = c.m.S, free = (q: { x: number; y: number; z: number }, what: string) => { const y = Math.max(hills(q.x, q.z), S.floor(q.x, q.y + 0.4, q.z)), to = S.shove(q.x, y + 0.05, q.z, 0.35); if (to && Math.hypot(to[0] - q.x, to[1] - q.z) > 1.7) throw new Error(`${what} is inside something at ${q.x.toFixed(0)} ${q.z.toFixed(0)}`); };
    expect(c.murals.filter(Boolean).length).toBe(6); c.murals.forEach((q, i) => free(q, `picture ${i}`)); expect(c.stones.length).toBe(8); free(c.heart, 'the heart'); free(c.hermit, 'the hermit'); c.chests.forEach((q, i) => free(q, `chest ${i}`)); expect(c.chests.length).toBeGreaterThan(3); expect(c.beats.length).toBeGreaterThan(3); free(c.camp, 'the camp');
  });
  it('opens when it is asked', () => { const { c } = make(f), S = c.m.S, d = c.door; expect(S.shove(d.x, d.y + 0.1, d.z, 0.3)).not.toBeNull(); S.drop('door'); expect(S.shove(d.x, d.y + 0.1, d.z, 0.3)).toBeNull(); });
});
