import { describe, expect, it } from 'vitest';
import { Rng, hash32 } from '../src/core/rng';
import { work } from '../src/game/homework';
import { CityLayout, type Block } from '../src/universe/citylayout';
import { FACTIONS } from '../src/universe/civ';
import { homely, RITE, stander } from '../src/universe/enclave/home-life';
import { starsNear } from '../src/universe/galaxy';
import { PEOPLE_IDS, type PeopleId } from '../src/universe/peoples';
import { streetPlan } from '../src/universe/streetplan';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const some = new Map<PeopleId, { L: CityLayout; o: Block; heart: boolean }[]>(PEOPLE_IDS.map((p) => [p, []]));
for (const F of FACTIONS) for (const s of starsNear(F.seat, 90).slice(0, 7)) for (const p of generateSystem(s).planets) {
  if (!p.cities.length || p.type === 'city') continue;
  const L = new CityLayout(new Terrain(p), F.style);
  for (const site of L.terrain.cities.slice(0, 1)) for (const e of L.scheme({ ...L.toCell(site.x, site.y, site.z), site }).enclaves) {
    const l = some.get(e.people)!; if (l.length > 14) continue;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1]] as const) { const o = L.block(e.face, e.cx + i, e.cy + j); if (o?.zone?.enclave?.people === e.people && (!o.zone.civic || o.zone.civic === 'heart')) l.push({ L, o, heart: !i && !j }); }
  }
}
const at = (L: CityLayout, o: Block, heart: boolean) => { const plan = streetPlan(o, L.look(o), L.style); return { plan, homes: homely(o, plan, o.zone!.enclave!.people, heart, new Rng(hash32(o.key, 0x40e5))) }; };

describe('who is at home in a quarter', { timeout: 60000 }, () => {
  it('fills every heart with its own people at its own things', () => {
    const seen: string[] = [];
    for (const [people, l] of some) {
      let rites = 0, hearts = 0, least = 1e9; const does = new Set<string>();
      for (const { L, o, heart } of l) {
        const { homes } = at(L, o, heart), n = homes.reduce((s, h) => s + h.spots.length, 0); for (const h of homes) for (const s of h.spots) if (s.does) does.add(s.does);
        if (heart) { hearts++; if (homes.some((h) => h.rite)) rites++; least = Math.min(least, n); }
        if (process.env.SHOW) console.log(people, heart, n, homes.some((h) => h.rite));
      }
      seen.push(`${people}: ${least} at the least, ${rites} of ${hearts}, ${[...does].join(' ')}`);
      expect(least, people).toBeGreaterThan(20); expect(rites, people).toBe(hearts); expect(does.has(RITE[people].does), people).toBe(true); expect(does.size, people).toBeGreaterThan(3);
    }
    console.log(seen.join('\n'));
  });
  it('is the same every time, and stands nobody in a wall', () => { for (const l of some.values()) for (const { L, o, heart } of l) { const { plan, homes } = at(L, o, heart), free = stander(o, plan); expect(at(L, o, heart).homes).toEqual(homes); for (const h of homes) for (const s of h.spots) { expect(Math.hypot(s.dx, s.dz)).toBeGreaterThan(0.5); if (s.sit !== 3) expect(free(s.x, s.z, 0.2), `${o.zone!.enclave!.people} ${s.x} ${s.z}`).toBe(true); } } });
  it('never has a child at work with a hammer or a fire', () => { for (const l of some.values()) for (const { L, o, heart } of l) for (const h of at(L, o, heart).homes) for (const s of h.spots) if (s.small) expect([undefined, 'kite', 'clap', 'sway']).toContain(s.does); });
  it('keeps hands within reach of the body', () => {
    const A = new Float32Array(12);
    for (const d of ['serve', 'stir', 'eat', 'hammer', 'pray', 'tend', 'mend', 'sway', 'stamp', 'trade', 'drill', 'clap', 'tell', 'draw', 'kite'] as const) for (let t = 0; t < 40; t += 0.13) for (const sat of [false, true]) {
      A.fill(0); work(d, 1234, sat, t, A, 0); expect([...A].every(Number.isFinite), d).toBe(true);
      for (const i of [0, 4]) { expect(Math.abs(A[i]!), d).toBeLessThan(0.85); expect(A[i + 1]!, d).toBeLessThan(1.95); expect(A[i + 1]!, d).toBeGreaterThan(0.2); } expect(A[8]!).toBeLessThanOrEqual(1);
    }
  });
});
