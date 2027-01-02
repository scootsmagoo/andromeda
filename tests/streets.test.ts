import { describe, expect, it } from 'vitest';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { CityLayout, type Block } from '../src/universe/citylayout';
import { Terrain } from '../src/universe/terrain';
import { FACTIONS } from '../src/universe/civ';
import { cultureOf } from '../src/universe/culture';
import { annals, catNames, feastIn, feastNow, hoodOf, openAt, pitches, quarterOf, roofRoute, slots } from '../src/universe/streets';
import { streetPlan } from '../src/universe/streetplan';
import { freshBag, isDue, mendBag } from '../src/game/steads/layers/streets/hub';
import { TALES, TALE, taleFor } from '../src/game/steads/layers/streets/tales';

const town = (() => { for (const F of FACTIONS) for (const s of starsNear(F.seat, 90).slice(0, 12)) for (const p of generateSystem(s).planets) if (p.cities.length && p.type !== 'city') { const L = new CityLayout(new Terrain(p), F.style); const site = [...L.terrain.cities].sort((a, b) => b.radius - a.radius)[0]!; if (!L.empty && site.radius > 1500) return { L, p, site }; } throw new Error('no town'); })();
const blocks: Block[] = []; { const c = town.L.toCell(town.site.x, town.site.y, town.site.z); for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const o = town.L.fetch(c.face, c.cx + i, c.cy + j); if (o) blocks.push(o); } }
const clearOf = (o: Block) => { const fits = streetPlan(o, town.L.look(o), town.L.style).filter((f) => f.solid); return (x: number, z: number, r: number) => !o.vols.some((v) => v.b < 2.4 && v.t > 0.45 && Math.abs(x - v.x) < v.hx + r && Math.abs(z - v.z) < v.hz + r) && !fits.some((f) => Math.hypot(x - f.x, z - f.z) < Math.max(f.hx, f.hz) + r); };
const run = <T,>(g: Generator<void, T>) => { let q = g.next(); while (!q.done) q = g.next(); return q.value; };

describe('streets', () => {
  it('have room for what belongs on them, clear of the houses and of each other, and the same each time', () => {
    let n = 0, some = 0, roofs = 0; const quarters = new Set<string>();
    for (const o of blocks) {
      const clear = clearOf(o), all = run(slots(o, clear)), h = hoodOf(o, town.p.seed), list = pitches(o, h.q, all); quarters.add(h.q); n++; if (list.length >= 2) some++;
      expect(pitches(o, h.q, all)).toEqual(list);
      for (const [i, p] of list.entries()) { expect(clear(p.x, p.z, 1)).toBe(true); for (const q of list.slice(0, i)) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(p.r + q.r); }
      const R = run(roofRoute(o, clear)); if (R) { roofs++; for (const r of R.roofs) expect(Number.isFinite(r.x + r.z + r.t)).toBe(true); expect(R.planks.length).toBe(R.roofs.length - 1); for (const k of R.planks) { expect(Math.hypot(k.ax - k.bx, k.az - k.bz)).toBeLessThan(17); expect(Number.isFinite(k.ay + k.by)).toBe(true); } }
    }
    expect(n).toBeGreaterThan(20); expect(some / n).toBeGreaterThan(0.35); expect(quarters.size).toBeGreaterThan(2); expect(roofs).toBeGreaterThan(5);
  }, 20000);
  it('know which quarter they are in', () => { const o = { face: 0, cx: 5, cy: 5, zone: null } as never as Block; for (const w of ['old', 'market', 'works', 'garden', 'mid'] as const) expect(quarterOf({ ...o, ward: w }, 4)).toBe(quarterOf({ ...o, ward: w }, 4)); expect(quarterOf({ ...o, ward: 'old' }, 1)).toBe('old'); });
  it('are cleared of their market by dark', () => { expect(openAt('market', 12)).toBe(true); expect(openAt('market', 20)).toBe(false); expect(openAt('teller', 1)).toBe(true); expect(openAt('teller', 12)).toBe(false); });
  it('keep the feast on its day and into the small hours of the next', () => { const f = { name: '', what: '', kind: 'lanterns' as const, every: 5, on: 2 }; expect(feastIn(f, 2.5)).toBe(0); expect(feastIn(f, 3)).toBe(4); expect(feastIn(f, 0)).toBe(2); expect(feastNow(f, 3.05, 1)).toBe(true); expect(feastNow(f, 3.5, 12)).toBe(false); });
  it('remember the same six people all over the world, and seven cats to a neighbourhood', () => { const c = cultureOf(town.p); expect(annals(town.p, c)).toBe(annals(town.p, c)); expect(new Set(annals(town.p, c).map((f) => f.name)).size).toBe(6); expect(new Set(catNames(hoodOf(blocks[0]!, 1)).map((q) => q.name)).size).toBe(7); });
  it('have at least thirty things happen in them, and every sequel somebody to follow from', () => { const first = TALES.filter((t) => !t.after); expect(first.length).toBeGreaterThanOrEqual(30); expect(new Set(TALES.map((t) => t.id)).size).toBe(TALES.length); const src = TALES.map((t) => t.run.toString()).join(); for (const t of TALES) if (t.after && t.id !== 'mural') expect(src).toMatch(new RegExp(`later: \\[\\s*["']${t.id}["']`)); void TALE; let n = 0; for (let i = 0; i < 400; i++) if (taleFor(i * 7919, 3, 'old', 12, () => false)) n++; expect(n).toBeGreaterThan(150); });
  it('keep a promise by the clock of play, since days begin again at nought whenever the game is opened', () => { const d = { id: 'ama', at: 't', day: 9, w: '', t: 1000 }; expect(isDue(d, 0.5, 900)).toBe(false); expect(isDue(d, 0.5, 1001)).toBe(true); expect(isDue(d, 9.1, 900)).toBe(true); expect(isDue({ id: 'ama', at: 't', day: 9, w: '' }, 0, 1)).toBe(true); expect(mendBag({ due: [d] } as never).due).toEqual([d]); });
  it('mend a save that has been in the wars', () => { const b = mendBag({ cooks: { a: 2, b: 'x' }, cats: null, done: [1, 'a'], due: [{ id: 'ama' }, { id: 'ama', at: 't', day: 3 }], feast: 7, flower: 'yes', wall: undefined } as never); expect(b).toEqual({ cooks: { a: 2 }, cats: {}, done: ['a'], due: [{ id: 'ama', at: 't', day: 3, w: '' }], feast: [], flower: 1, wall: [] }); expect(mendBag(freshBag())).toEqual(freshBag()); });
});
