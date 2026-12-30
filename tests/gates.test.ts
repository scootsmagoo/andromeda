import { describe, expect, it } from 'vitest';
import { CityLayout, roadHalf } from '../src/universe/citylayout';
import { FACTIONS } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { streetPlan } from '../src/universe/streetplan';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

/** A way in is whole when both its legs stand: a post on either pavement of one street. */
describe('the gates of the peoples’ quarters', { timeout: 120000 }, () => {
  it('every quarter has two whole ones, and none has one leg', () => {
    const seen = new Map<string, number>(), least = new Map<string, number>(), odd: string[] = [];
    for (const F of FACTIONS) for (const s of starsNear(F.seat, 60).slice(0, 6)) for (const p of generateSystem(s).planets) {
      if (!p.cities.length || p.type === 'city') continue;
      const L = new CityLayout(new Terrain(p), F.style);
      for (const site of L.terrain.cities.slice(0, 2)) for (const e of L.scheme({ ...L.toCell(site.x, site.y, site.z), site }).enclaves) {
        if ((seen.get(e.people) ?? 0) >= 5) continue;
        // Legs by the street they stand in and which end of it, sides by which pavement.
        const legs = new Map<string, Set<number>>();
        for (let i = -e.r; i <= e.r; i++) for (let j = -e.r; j <= e.r; j++) {
          const o = L.block(e.face, e.cx + i, e.cy + j); if (!o) continue;
          for (const f of streetPlan(o, L.look(o), L.style)) if (/^x:(?!hub|granary|pleasure).*(\.gate|-gatepost)$/.test(f.k)) {
            const wx = o.lu / 2 - Math.abs(f.x), wz = o.lv / 2 - Math.abs(f.z), sx = Math.sign(f.x), sz = Math.sign(f.z), alongZ = Math.abs(wx - roadHalf(o.cx + (sx > 0 ? 1 : 0)) - 0.7) < Math.abs(wz - roadHalf(o.cy + (sz > 0 ? 1 : 0)) - 0.7);
            const key = alongZ ? `x${o.cx + (sx > 0 ? 1 : 0)}/${o.cy}/${sz}` : `z${o.cy + (sz > 0 ? 1 : 0)}/${o.cx}/${sx}`, l = legs.get(key) ?? new Set(); l.add(alongZ ? sx : sz); legs.set(key, l);
          }
        }
        const whole = [...legs.values()].filter((l) => l.size === 2).length, half = legs.size - whole; seen.set(e.people, (seen.get(e.people) ?? 0) + 1); least.set(e.people, Math.min(least.get(e.people) ?? 99, whole));
        if (whole < 2 || half) odd.push(`${e.people} ${p.name} ${site.name} r${e.r}: ${whole} whole, ${half} half ${[...legs].filter(([, l]) => l.size < 2).map(([k]) => k)}`);
      }
    }
    expect([...seen.keys()].length).toBe(8); expect(odd, JSON.stringify([[...seen], [...least]])).toEqual([]);
  });
});
