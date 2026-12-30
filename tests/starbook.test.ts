import { describe, expect, it } from 'vitest';
import { Starbook, outward, read, settledNear, type Hit, type Quarry } from '../src/game/starbook';
import { capitalStars, holdAt } from '../src/universe/civ';
import { distLy, starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { Sites } from '../src/universe/sites';
import type { Vec3 } from '../src/core/math';

const home = capitalStars()[0]!.star, wild = starsNear([-30_000, 0, 0] as Vec3, 20)[0]!;
const drain = <T>(g: Generator<unknown, T>) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const ask = (b: Starbook, q: Quarry, skip: string[] = []) => { let h: Hit | null = null; b.find(q, skip, (x) => { h = x; }); while (b.searching) b.work(50); return h as Hit | null; };

describe('what lies in other systems', () => {
  it('reads the stars outward, nearest first, and misses none', () => {
    const want = starsNear(home.pos, 25).map((s) => ({ s, d: distLy(s.pos, home.pos) })).sort((a, b) => a.d - b.d), got: number[] = [];
    for (const s of outward(home.pos, 40)) { if (s) got.push(s.seed); if (got.length >= want.length) break; }
    expect(got).toEqual(want.map((w) => w.s.seed));
  });
  it('finds where people live from the middle of nowhere', () => {
    expect(holdAt(wild.pos).strength).toBe(0);
    expect(holdAt(drain(settledNear(wild.pos))!).strength).toBeGreaterThan(0);
    const b = new Starbook(); b.settle(wild); b.open(); let worst = 0;
    while (b.reading) { const t = performance.now(); b.work(2); worst = Math.max(worst, performance.now() - t); }
    expect(b.near.length).toBeGreaterThan(5); expect(b.settled.reduce((n, s) => n + s.towns.length, 0)).toBeGreaterThanOrEqual(20);
    expect(b.settled.map((s) => s.ly)).toEqual([...b.settled.map((s) => s.ly)].sort((x, y) => x - y));
    console.log('longest slice', worst.toFixed(1), 'nearest town', b.settled[0]!.ly.toFixed(0));
  });
  it('names towns by the key they have when you get there', () => {
    const n = read(home, home.pos); expect(n.towns.length).toBeGreaterThan(0);
    for (const t of n.towns) { const p = generateSystem(home).planets.find((q) => q.id === t.planet.id)!; if (t.purpose) expect(new Terrain(p).cities.map((c) => `c${p.id}-${c.index}`)).toContain(t.port.key); else expect(t.port.key).toBe(`p${p.id}`); }
  });
  it('finds a town of each kind, a station and things on the ground, then the next', () => {
    const b = new Starbook(); b.settle(home);
    for (const town of ['any', 'pilgrim', 'spa', 'court', 'world'] as const) { const a = ask(b, { town })!; expect(a, town).toBeTruthy(); if (town !== 'any') expect(a.town!.purpose).toBe(town === 'world' ? null : town); expect(ask(b, { town }, [a.id])!.id).not.toBe(a.id); }
    const w = new Starbook(); w.settle(wild); w.open(); while (w.reading) w.work(50); expect(ask(w, { town: 'any' })!.note.ly).toBeLessThanOrEqual(w.settled.find((s) => s.towns.length)!.ly); expect(ask(w, { site: 'hamlet' })!.site!.kind).toBe('hamlet');
    expect(ask(b, { dock: true })!.dock).toBeTruthy();
    for (const site of ['cave', 'ruin', 'hamlet'] as const) { const a = ask(b, { site })!; expect(a.site!.kind).toBe(site); expect(ask(b, { site }, [a.id])!.id).not.toBe(a.id); if (site === 'cave') expect(new Sites(new Terrain(a.planet!)).byId(a.site!.id)!.name).toBe(a.site!.name); }
  });
});
