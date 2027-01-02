import { describe, expect, it } from 'vitest';
import { WARDS } from '../src/universe/capital';
import { OLD_BOOKS } from '../src/universe/capital/oldtown/books';
import { LOT, into, longOf, out } from '../src/universe/capital/oldtown/lanes';
import { BELL, DRAFTS, townOf, type OldId } from '../src/universe/capital/oldtown/plots';
import { ANSWERS, BOXES, NEED, PROOF, solved } from '../src/universe/capital/oldtown/records';
import { freshOld, mendOld } from '../src/universe/capital/oldtown/save';
import { TEAS } from '../src/universe/capital/oldtown/teas';
import { inVol, type Vol } from '../src/universe/cityvol';

const IDS = Object.keys(DRAFTS) as OldId[];
describe('Old Crook Street', () => {
  it('is five plots with a name each, and three deeds against him and one for him', () => { const W = WARDS.oldtown; expect(W.plots.map((p) => p.id).sort()).toEqual([...IDS].sort()); expect(W.deeds!.filter((d) => d.side === 'rising').length).toBe(3); expect(W.deeds!.filter((d) => d.side === 'regime').length).toBe(1); for (const d of W.deeds!) expect(IDS).toContain(d.plot); });
  it('winds: the street is a good deal longer than the way across', () => { const l = townOf('crookstreet').lanes[0]!, a = l.pts[0]!, b = l.pts[l.pts.length - 1]!; expect(longOf(l) / Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(2); });
  it('has no house in a lane, over its lot, or much in another', () => {
    for (const id of IDS) { const T = townOf(id); expect(T.houses.length).toBeGreaterThan(90); for (const h of T.houses) { expect(Number.isFinite(h.x + h.z + h.r + h.h)).toBe(true); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const [x, z] = out(h, u * h.hx, v * h.hz); expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(LOT + 1); } }
      for (const l of T.lanes) if (!l.road) for (const [x, z] of l.pts) for (const h of T.houses) { const c = Math.cos(h.r), s = Math.sin(h.r), dx = x - h.x, dz = z - h.z; expect(Math.abs(c * dx - s * dz) < h.hx - 0.4 && Math.abs(s * dx + c * dz) < h.hz - 0.4, `${id} ${h.id || h.seed} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(false); } }
  }, 20000);
  it('has everybody it says it has', () => { for (const id of IDS) for (const k of DRAFTS[id].known) expect(townOf(id).known[k.id], k.id).toBeTruthy(); });
  it('keeps the stair up to the roofs clear', () => { const T = townOf('belltower'), s = T.known.step!, [x, z] = out(s, -0.5, s.hz + 1.15); for (const h of T.houses) if (h !== s) expect(into(h, { x, z, r: s.r, hx: s.hx + 0.6, hz: 0.7 }), `${h.id} ${h.x} ${h.z}`).toBeLessThan(0.25); expect(Math.hypot(BELL.lean[0], BELL.lean[1])).toBeGreaterThan(0.08); });
  it('can be found out', () => { expect(BOXES.length).toBe(16); for (const n of NEED) { expect(PROOF[n]).toBeTruthy(); expect(BOXES.some((b) => b.proof === n)).toBe(true); } expect(solved(['oath', 'grave', 'ledger'])).toBe(false); expect(solved([...NEED])).toBe(true); expect(ANSWERS.filter((a) => a.right).length).toBe(1); });
  it('has books to read and tea to drink', () => { expect(OLD_BOOKS.length).toBeGreaterThanOrEqual(12); for (const b of OLD_BOOKS) { expect(b.text.length, b.id).toBeGreaterThan(200); expect(b.text).not.toMatch(/['"—]/); } expect(TEAS.length).toBe(20); });
  it('mends what it is given', () => { const x = mendOld({ boxes: [1, 'a', 'a'], papers: 'no', tune: ['a', 'b', 'c', 'd', 'e'], n: { a: NaN, b: 2 } } as never); expect(x.boxes).toEqual(['a']); expect(x.papers).toEqual([]); expect(x.tune.length).toBe(4); expect(x.n).toEqual({ b: 2 }); expect(mendOld(freshOld())).toEqual(freshOld()); });
  it('leans as it is told', () => { const v = { x: 0, z: 0, a: Math.PI / 2, lean: [0.1, 0] } as unknown as Vol, o: [number, number] = [0, 0]; inVol(v, 1, 0, 10, o); expect(Math.hypot(...o)).toBeCloseTo(0); });
});
