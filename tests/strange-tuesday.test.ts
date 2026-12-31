import { describe, expect, it } from 'vitest';
import { DAY, Day, WHO } from '../src/game/strange/tuesday/day';
import { SPOTS, roomAt, solids, stairAt, inLoft, way } from '../src/game/strange/tuesday/plan';

const S = solids().filter((b) => !b.see || b.d < 0.5);
const inside = (x: number, y: number, z: number, r: number) => S.find((b) => Math.abs(way(b.s, x)) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r && y + 1.2 > b.y0 && y + 0.35 < b.y1);
describe('one Tuesday', () => {
  it('nobody walks through a wall', () => {
    const bad = new Set<string>();
    for (const turn of ['plain', 'final', 'after'] as const) { const d = new Day(turn); for (const w of WHO) for (let t = 0; t < 300; t += 0.1) { const q = d.where(w, t), b = q.speed > 0 ? inside(q.x, q.y, q.z, 0.12) : undefined; if (b) { const a = roomAt(q.x); bad.add(`${turn} ${w} ${a.room} ${a.u.toFixed(0)},${q.z.toFixed(0)} box ${roomAt(b.s).u.toFixed(1)},${b.z}`); } } }
    expect([...bad]).toEqual([]);
  });
  it('people up in the air have a stair or a gallery under them', () => { const d = new Day(); for (let t = 0; t < DAY; t += 0.5) { const q = d.where('ada', t); if (q.y > 0.1) { const a = roomAt(q.x), u = a.room === 'steps' ? a.u : way(7 * 19.635, q.x); expect(inLoft(u, q.z) || Math.abs(stairAt(u, q.z) - q.y) < 0.2).toBe(true); } } });
  it('goes nowhere faster than a walk, whichever way it is run', () => { for (const turn of ['plain', 'final', 'after'] as const) { const d = new Day(turn); for (const w of WHO) for (let t = 0; t < 239; t += 0.25) { const a = d.where(w, t), b = d.where(w, t + 0.25); expect(Math.hypot(way(a.x, b.x), a.y - b.y, a.z - b.z)).toBeLessThan(0.8); } } });
  it('says where everybody is by nine', () => { const d = new Day(); expect(WHO.filter((w) => w !== 'dobbs' && d.where(w, 238).speed > 0)).toEqual([]); });
  it('every spot is clear to stand on', () => { const bad = Object.entries(SPOTS).filter(([k, q]) => !['chair', 'dockBench', 'seat'].includes(k) && inside(['dock', 'canteen', 'barber', 'growing', 'engine', 'radio', 'cabin', 'steps'].indexOf(q.room) * 19.635 + q.u, 'y' in q ? q.y : 0, q.z, 0.2)); expect(bad.map((b) => b[0])).toEqual([]); });
  it('can be put right in one go, and only if all of it is done', () => {
    const go = (skip: string) => { const d = new Day(); d.T = 20; if (skip !== 'cell') { d.mark('fenTold'); d.tell('fen', [{ t: d.T, at: 'ladder', pose: 'reach' }]); } while (d.T < 120) d.run(0.1); if (skip !== 'water') d.mark('water'); if (skip !== 'valve') d.mark('open'); while (d.T < DAY) d.run(0.1); return d.fixed; };
    expect(go('')).toBe(true); for (const k of ['cell', 'water', 'valve']) expect(go(k)).toBe(false);
  });
});
