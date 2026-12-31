import { describe, expect, it } from 'vitest';
import { PEOPLES } from '../src/universe/peoples';
import { PURPOSES } from '../src/universe/character';
import { CityLayout, DISTRICT } from '../src/universe/citylayout';
import { FACTIONS, capitalStars } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const towns = FACTIONS.flatMap((f) => starsNear(f.seat, 90).flatMap((s) => generateSystem(s).planets).filter((p) => p.cities.length).slice(0, 5).map((p) => new CityLayout(new Terrain(p), f.style)));
const all = towns.flatMap((L) => L.terrain.cities.map((site) => { const q = L.toCell(site.x, site.y, site.z); return { L, site, s: L.scheme({ ...q, site }) }; }));

describe('zoning', () => {
  it('gives towns purposes and quarters that differ', () => {
    const uses = new Set(all.map((t) => t.s.purpose)), folk = new Set(all.flatMap((t) => t.s.enclaves.map((e) => e.people)));
    if (process.env.SHOW) for (const { site, s, L } of all) console.log(L.style, Math.round(site.radius), PURPOSES[s.purpose].label, s.reach, Object.entries(s.civic).map(([k, p]) => `${k}@${p![0] - s.cx},${p![1] - s.cy}`).join(' '), s.enclaves.map((e) => `${e.name} (${PEOPLES[e.people].name}) r${e.r}`).join(', '));
    expect(uses.size).toBeGreaterThan(7); expect(folk.size).toBeGreaterThan(5);
    for (const { s } of all) { expect(new Set(s.enclaves.map((e) => e.people)).size).toBe(s.enclaves.length); }
    expect(all.filter((t) => t.s.civic.great && t.s.civic.hub && t.s.civic.precinct).length / all.length).toBeGreaterThan(0.95);
    const open = all.filter((t) => t.L.style !== 'iron'); expect(open.filter((t) => t.s.enclaves.length).length / open.length).toBeGreaterThan(0.9);
    // the Dominion has room for one sort of person, and lets nobody else have a street
    const shut = all.filter((t) => t.L.style === 'iron'); expect(shut.length).toBeGreaterThan(0); expect(shut.every((t) => !t.s.enclaves.length)).toBe(true);
  });
  it('claims only ordinary blocks, and says the same in the block and the brief', () => {
    for (const { L, site, s } of all.slice(0, 12)) for (const e of s.enclaves) for (let i = -e.r; i <= e.r; i++) for (let j = -e.r; j <= e.r; j++) {
      const b = L.brief(e.face, e.cx + i, e.cy + j); if (!b) continue;
      if (b.zone) expect(b.kind).toBe('built');
      const o = L.block(e.face, e.cx + i, e.cy + j)!; expect(o.zone).toEqual(b.zone); expect(o.site).toBe(b.site); void site;
      if (!i && !j) expect(b.zone?.civic).toBe('heart');
    }
  });
  it('gives every district of a city world its own', () => {
    const L = new CityLayout(new Terrain(generateSystem(capitalStars()[1]!.star).planets.find((p) => p.type === 'city')!), 'clean');
    const n = Math.floor(L.N / DISTRICT / 2) * DISTRICT + 3, a = L.scheme({ face: 4, cx: n, cy: n, site: null }), b = L.scheme({ face: 4, cx: n + DISTRICT, cy: n, site: null });
    expect(a.key).not.toBe(b.key); expect(a.enclaves.length + b.enclaves.length).toBeGreaterThan(3); expect(a.civic.precinct).toBeTruthy();
    for (const e of a.enclaves) expect([e.cx >> 5, e.cy >> 5]).toEqual([n >> 5, n >> 5]);
  });
});
