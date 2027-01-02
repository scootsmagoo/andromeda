import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { capitalStars } from '../src/universe/civ';
import { CityLayout, type Block, type Vol } from '../src/universe/citylayout';
import { castCity, gapTo, intoBlock, outOfBlock, strikeCity, sweep } from '../src/universe/hullhit';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { How, MAX_WRECKS, MENDED, SITE, bill, grade, height, heapsAt, keepWrecks, merge, pack, parts, phase, power, readWrecks, unpack, volume, worn, type Ledger, type Wreck } from '../src/universe/wreck';

const box = (o: Partial<Vol> = {}): Vol => ({ x: 0, z: 0, hx: 10, hz: 10, b: 0, t: 40, n: 4, taper: 1, skin: 0, seed: 7, ...o });
const wreck = (o: Partial<Wreck> = {}): Wreck => ({ k: 1, s: 7, how: How.fall, cut: 4, x: 10, y: 12, z: 0, r: 6, a: 3, t: 100, hurt: 0, ...o });
/** The first town of a capital, and its blocks. */
const town = () => {
  for (const c of capitalStars()) for (const p of generateSystem(c.star).planets) {
    const t = new Terrain(p);
    if (!t.cities.length) continue;
    const make = () => new CityLayout(t, c.faction.style), L = make(), at = t.cities[0]!, m = L.toCell(at.x, at.y, at.z), blocks: Block[] = [];
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) { const o = L.block(m.face, m.cx + i, m.cy + j); if (o?.kind === 'built' && o.vols.length) blocks.push(o); }
    return { make, L, blocks };
  }
  throw new Error('no towns');
};
const T = town();
const first = (o: Block, ok: (vs: Vol[]) => boolean) => [...new Set(o.vols.map((v) => v.seed))].map((s) => parts(o, { s, x: 0, z: 0 })).find(ok);

describe('hull against walls', () => {
  it('never overstates the gap', () => {
    const r = new Rng(5);
    for (let k = 0; k < 400; k++) {
      const v = box({ hx: r.range(0.5, 40), hz: r.range(0.5, 40), n: r.pick([4, 6, 8, 20]), taper: r.pick([1, 0.7, 0.2, 1.3]), b: r.range(0, 20), t: r.range(25, 200) }), p: Vec3 = [r.range(-90, 90), r.range(-20, 240), r.range(-90, 90)], g = gapTo(v, ...p);
      if (g <= 0) continue;
      // Nowhere within that distance is inside.
      for (let i = 0; i < 40; i++) { const d = [r.gauss(), r.gauss(), r.gauss()], l = Math.hypot(...d) / (g * 0.999); expect(gapTo(v, p[0] + d[0]! / l, p[1] + d[1]! / l, p[2] + d[2]! / l)).toBeGreaterThan(-1e-6 - (v.taper > 1 ? 1 : 0)); }
    }
  });
  it('does not tunnel, however thin the wall and fast the ship', () => {
    const hit = { v: null as Vol | null, stuck: false };
    for (const speed of [50, 300, 1200, 9000]) for (const hz of [0.05, 0.4, 6]) {
      const step = speed / 20, v = box({ hz });
      for (let k = 0; k < 9; k++) {
        const z0 = -step * (k / 9) - hz - 3.1, t = sweep([v], [2, 20, z0], [2, 20, z0 + step + 7], 3, hit);
        expect(t).toBeGreaterThanOrEqual(0);
        expect(hit.v).toBe(v);
        expect(z0 + (step + 7) * t).toBeLessThan(-hz - 2.9);
      }
    }
    expect(sweep([box()], [30, 20, -300], [30, 20, 300], 3, hit)).toBe(-1);
    expect(sweep([box()], [0, 44, -300], [0, 44, 300], 3, hit)).toBe(-1);
  });
  it('goes into a block and comes out again where it was', () => {
    const o = T.blocks[0]!, p = intoBlock(o, T.L.R, ...outOfBlock(o, T.L.R, 31, 12, -47, [0, 0, 0]), [0, 0, 0]);
    expect(Math.hypot(p[0] - 31, p[1] - 12, p[2] + 47)).toBeLessThan(1e-3);
  });
  it('finds the same wall with a hull as with a look', () => {
    let n = 0;
    for (const o of T.blocks) {
      const vs = first(o, (l) => height(l) > 18 && l.some((v) => v.hx > 6 && v.hz > 6 && v.b < 1));
      if (!vs) continue;
      const v = vs.find((q) => q.hx > 6 && q.hz > 6 && q.b < 1)!, y = Math.min(v.t * 0.6, 14), a = outOfBlock(o, T.L.R, v.x, y + 120, v.z - 1, [0, 0, 0]), b = outOfBlock(o, T.L.R, v.x, y, v.z, [0, 0, 0]), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const s = strikeCity(T.L, [o], a, b, [0, 0, 0, 0], () => false), c = castCity(T.L, a, [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], l + 5);
      expect(s).not.toBeNull(); expect(c).not.toBeNull();
      expect(Math.abs(s!.t * l - c!.far)).toBeLessThan(0.5);
      // The way out points away from it: up, for a roof.
      expect(s!.n[0] * o.dir[0] + s!.n[1] * o.dir[1] + s!.n[2] * o.dir[2]).toBeGreaterThan(0.3);
      if (++n > 12) break;
    }
    expect(n).toBeGreaterThan(5);
  });
});

describe('how bad it is', () => {
  const house = [box({ hx: 6, hz: 6, t: 7 })], flats = [box({ hx: 13, hz: 13, t: 48 })], tower = [box({ hx: 20, hz: 20, t: 220 })];
  it('flattens houses, fells flats, and only holes giants', () => {
    expect(grade(house, 3, power(17, 110)).how).toBe(How.flat);
    expect(grade(flats, 20, power(17, 300)).how).toBe(How.fall);
    expect([How.hole, How.top]).toContain(grade(tower, 150, power(17, 200)).how);
    expect(grade(tower, 200, power(60, 300)).how).toBeGreaterThanOrEqual(How.top);
    expect([How.hole, How.top]).toContain(grade([box({ hx: 60, hz: 60, t: 800 })], 300, power(200, 300), 'mega').how);
    expect(grade(flats, 20, power(17, 12)).how).toBe(How.mark);
  });
  it('gets worse with speed and with size', () => {
    for (const vs of [house, flats, tower]) for (const y of [2, 0.5 * height(vs), 0.9 * height(vs)]) {
      let was = 0, r = 0;
      for (let v = 5; v < 400; v += 5) { const g = grade(vs, y, power(17, v)); if (g.how <= How.hole) expect(g.r).toBeGreaterThanOrEqual(r); expect(g.how).toBeGreaterThanOrEqual(Math.min(was, How.top)); was = g.how; r = g.r; }
    }
  });
  it('lets gunfire add up', () => {
    expect(worn(flats, 10, 20, 'built').how).toBe(How.mark);
    expect(worn(house, 3, 900, 'built').how).toBe(How.flat);
    let was = 0;
    for (let h = 10; h < 20000; h += 100) { const g = worn(flats, 10, h, 'built'); expect(g.how).toBeGreaterThanOrEqual(was); was = g.how; }
    expect(was).toBe(How.fall);
  });
  it('sends a bill that hurts and does not ruin', () => {
    expect(bill(30_000, How.fall, 1e6)).toBeGreaterThan(bill(30_000, How.hole, 1e6));
    expect(bill(2e6, How.fall, 1e7)).toBeLessThanOrEqual(14_000);
    expect(bill(2e6, How.fall, 500)).toBeLessThanOrEqual(100);
    expect(bill(2e6, How.fall, 0)).toBe(0);
  });
});

describe('a wrecked block', () => {
  const o = T.blocks.find((q) => first(q, (l) => height(l) > 20 && volume(l) < 90_000))!, vs = first(o, (l) => height(l) > 20 && volume(l) < 90_000)!, base = vs.find((v) => v.b <= 1.5)!;
  const hitBy = (how: Wreck['how'], cut: number) => wreck({ k: o.key, s: vs[0]!.seed, how, cut, x: base.x + base.hx, z: base.z });
  const build = (w: Wreck, now = 100) => { const L = T.make(); L.now = now; L.wreck(w); return { L, o: L.block(o.face, o.cx, o.cy)! }; };
  it('comes out the same every time, and leaves the neighbours alone', () => {
    const w = hitBy(How.fall, 4), a = build(w), b = build(w);
    expect(JSON.stringify(a.o.vols)).toBe(JSON.stringify(b.o.vols));
    expect(JSON.stringify(a.o.ruins)).toBe(JSON.stringify(b.o.ruins));
    const others = (q: Block) => q.vols.filter((v) => v.seed !== w.s).map((v) => JSON.stringify(v)).sort();
    expect(others(a.o)).toEqual(others(o));
    expect(a.o.intact!.length).toBe(o.vols.length);
  });
  it('is as low as it looks, to feet and to hulls', () => {
    for (const [how, cut] of [[How.fall, 4], [How.top, height(vs) * 0.5]] as const) {
      const { L, o: q } = build(hitBy(how, cut)), r = q.ruins![0]!, left = q.vols.filter((v) => v.seed === vs[0]!.seed);
      expect(height(left)).toBeLessThan(cut * 1.5 + 0.1);
      expect(volume(left)).toBeLessThan(volume(vs) * 0.8);
      expect(r.heaps.length).toBeGreaterThan(0);
      for (const h of r.heaps) {
        expect(h.x - h.rx).toBeGreaterThanOrEqual(q.lot[0] - 3.01); expect(h.x + h.rx).toBeLessThanOrEqual(q.lot[1] + 3.01);
        // Somebody walking there stands on the heap.
        const d = L.at(q, h.x, h.z, [0, 0, 0]), top = L.roof(...d), pile = heapsAt(r.heaps, h.x, h.z), under = Math.max(0, ...q.vols.filter((v) => Math.abs(v.x - h.x) < v.hx * 1.5 && Math.abs(v.z - h.z) < v.hz * 1.5).map((v) => v.t));
        expect(top).toBeGreaterThan(q.ground - 12 + pile);
        expect(top - q.ground).toBeLessThan(Math.max(pile, under) + 12);
      }
      // A ship may pass where the building was.
      const y = Math.max(height(left) + 4, cut + 4), a = outOfBlock(q, L.R, base.x, y, base.z, [0, 0, 0]);
      expect(strikeCity(L, [{ ...q, vols: left }], a, a, [0, 0, 0, 1], () => false)).toBeNull();
      expect(strikeCity(T.L, [{ ...o, vols: vs }], ...([0, 1].map(() => outOfBlock(o, L.R, base.x, Math.min(y, base.t - 1), base.z, [0, 0, 0])) as [Vec3, Vec3]), [0, 0, 0, 1], () => false)?.stuck).toBe(true);
    }
  });
  it('counts up, and mends', () => {
    const w = hitBy(How.fall, 4), L = T.make(), v0 = L.version;
    L.now = 100; L.wreck(w);
    expect(L.version).toBeGreaterThan(v0);
    const site = build(w, 100 + SITE + 60).o, done = build(w, 101 + MENDED).o;
    expect(site.ruins![0]!.phase).toBe(1);
    expect(site.vols.some((v) => v.site)).toBe(true);
    expect(JSON.stringify(done.vols)).toBe(JSON.stringify(o.vols));
    expect(phase(w, 100)).toBe(0);
  });
  it('adds a second blow to the first', () => {
    const a = wreck({ how: How.hole, cut: Infinity }), b = wreck({ how: How.top, cut: 20, t: 200 });
    expect(merge(a, b).how).toBe(How.top);
    // A smaller one later leaves the shape alone and starts the builders' clock again.
    expect(merge(b, { ...a, t: 300 })).toMatchObject({ how: How.top, cut: 20, t: 300 });
    const L = T.make(); L.wreck(a); L.wreck(b);
    expect(L.wrecks.get(1)!.length).toBe(1);
  });
});

describe('in the save', () => {
  it('goes there and back', () => {
    for (const w of [wreck({ cut: Infinity, how: How.hole }), wreck({ x: 1.23, z: -40.5 })]) expect(unpack(JSON.parse(JSON.stringify(pack(w))))).toEqual(w);
    for (const bad of [null, 5, [], [1, 2, 3], Array(11).fill('x'), [1, 2, 9, 0, 0, 0, 0, 0, 0, 0, 0]]) expect(unpack(bad)).toBeNull();
    expect(readWrecks(undefined, 'a')).toEqual([]);
  });
  it('forgets the oldest and the mended', () => {
    const l: Ledger = {};
    keepWrecks(l, 'a/1', Array.from({ length: MAX_WRECKS - 10 }, (_, i) => wreck({ s: i, t: 1000 + i })), 1200);
    keepWrecks(l, 'b/2', Array.from({ length: 30 }, (_, i) => wreck({ s: i, t: 2000 + i })), 2100);
    expect(readWrecks(l, 'b/2').length).toBe(30);
    expect(readWrecks(l, 'a/1').length).toBe(MAX_WRECKS - 30);
    expect(JSON.stringify(l).length).toBeLessThan(5000);
    keepWrecks(l, 'b/2', [], 2100 + MENDED);
    expect(Object.keys(l)).toEqual([]);
  });
});
