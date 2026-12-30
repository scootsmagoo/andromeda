import { describe, expect, it } from 'vitest';
import { PURPOSES, type Purpose } from '../src/universe/character';
import { CityLayout, type Block } from '../src/universe/citylayout';
import { FACTIONS } from '../src/universe/civ';
import { doorOf } from '../src/universe/civic/doors';
import { knownFor } from '../src/universe/civic/known';
import { HABITS } from '../src/universe/civic/streets';
import { starsNear } from '../src/universe/galaxy';
import { streetPlan } from '../src/universe/streetplan';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const MINE: Purpose[] = ['harbour', 'bazaar', 'forge', 'breakers', 'court', 'observatory'];
const towns = FACTIONS.flatMap((f) => starsNear(f.seat, 90).flatMap((s) => generateSystem(s).planets).filter((p) => p.cities.length).slice(0, 14).map((p) => new CityLayout(new Terrain(p), FACTIONS[p.cities[0]!.faction]!.style)));
const all = towns.flatMap((L) => L.terrain.cities.map((site) => ({ L, site, s: L.scheme({ ...L.toCell(site.x, site.y, site.z), site }) })));
const found: { L: CityLayout; o: Block; p: Purpose; part: 'great' | 'lesser' }[] = [], seen = new Map<string, number>();
for (const { L, s } of all) if (MINE.includes(s.purpose)) for (const part of ['great', 'lesser'] as const) { const c = s.civic[part], k = `${s.purpose}${part}`, n = seen.get(k) ?? 0; if (c && n < 5) { seen.set(k, n + 1); found.push({ L, o: L.block(s.face, ...c)!, p: s.purpose, part }); } }

describe('public buildings', () => {
  it('finds some of all twelve', () => { expect(seen.size).toBe(12); });
  it('keeps to its block and leaves its door clear', () => {
    for (const { L, o, p, part } of found) {
      const [x0, x1, z0, z1] = o.lot, d = doorOf(o)!, name = `${p} ${part} ${L.style}`; expect(d, name).toBeTruthy(); expect(o.vols.length, name).toBeGreaterThan(12);
      for (const v of o.vols) if (v.b < 6) { const e = 0.8; expect.soft(v.x - v.hx, `${name} west`).toBeGreaterThan(x0 - e); expect.soft(v.x + v.hx, `${name} east`).toBeLessThan(x1 + e); expect.soft(v.z - v.hz, `${name} north`).toBeGreaterThan(z0 - e); expect.soft(v.z + v.hz, `${name} south`).toBeLessThan(z1 + e); }
      // Eight metres out from the door and four wide: nothing in the way below head height, walls or furniture.
      const cx = d.x - Math.sin(d.a) * 4.7, cz = d.z + Math.cos(d.a) * 4.7, hits = (q: { x: number; z: number; hx: number; hz: number }) => Math.abs(q.x - cx) < q.hx + 2 && Math.abs(q.z - cz) < q.hz + 3.3;
      expect.soft(o.vols.filter((v) => v.b < 2.3 && v.t > 0.25 && hits(v)).map((v) => [v.x - d.x, v.z - d.z, v.hx, v.hz, v.t].map((n) => +n.toFixed(1))), `${name} walls`).toEqual([]);
      const plan = streetPlan(o, L.look(o), L.style); expect.soft(plan.filter((f) => f.solid && hits(f)).map((f) => f.k), `${name} furniture`).toEqual([]);
      // And something to have a door in, close behind it.
      expect.soft(o.vols.some((v) => v.b < 1 && v.t > 3.5 && Math.abs(v.x - d.x) < v.hx + 0.6 && Math.abs(d.z - 1.6 - v.z) < v.hz + 1.2), `${name} wall`).toBe(true);
    }
  });
  it('is the same every time, and known from afar for what it is', () => {
    for (const { L, o } of found.slice(0, 14)) expect(new CityLayout(L.terrain, L.style).block(o.face, o.cx, o.cy)!.vols).toEqual(o.vols);
    for (const { site, s } of all) if (FACTIONS[site.faction]!.style === towns.find((L) => L.terrain.cities.includes(site))!.style) expect(knownFor(site)).toBe(PURPOSES[s.purpose]);
  });
  it('gives every trade something for the pavements, and no door to anything else', () => {
    for (const p of MINE) expect(HABITS[p].kerb!.length, p).toBeGreaterThan(2); for (const p of Object.keys(PURPOSES)) expect(HABITS[p as Purpose]).toBeTruthy();
    const { L, o } = found[0]!, near = L.block(o.face, o.cx + 1, o.cy); if (near && !near.zone?.civic) expect(doorOf(near)).toBeNull();
  });
});
