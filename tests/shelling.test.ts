import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { FACTIONS } from '../src/universe/civ';
import { CityLayout } from '../src/universe/citylayout';
import { starsNear } from '../src/universe/galaxy';
import { castCity, outOfBlock } from '../src/universe/hullhit';
import { blow, houses, scars, shellHurt } from '../src/universe/shelling';
import { cornerDir, warStreet } from '../src/universe/siegemap';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { callBattle, freshWar, siegeOf, wage } from '../src/universe/war';
import { How, parts, worn } from '../src/universe/wreck';

const towns = (() => {
  wage(freshWar());
  const out: { L: CityLayout; corners: [number, number, number][]; seed: number }[] = [];
  for (const s of starsNear([-60000, 0, -6000], 90)) {
    if (out.length >= 3) break;
    const sys = generateSystem(s), f = sys.civ.faction && callBattle(s, sys.civ), at = f && siegeOf(f, sys); if (!f || !at) continue;
    const T = new Terrain(at.planet), site = T.cities.find((c) => c.seed === at.city.seed)!, L = new CityLayout(T, FACTIONS[at.city.faction]!.style), street = warStreet(L, site, 3, f.seed); if (!street) continue;
    out.push({ L, seed: f.seed, corners: street.map((p) => { const d = cornerDir(L.N, p); return [d[0] * L.R, d[1] * L.R, d[2] * L.R] as [number, number, number]; }) });
  }
  return out;
})();
const parted = (h: ReturnType<typeof houses>[number]) => parts({ kind: h.o.kind, vols: h.o.intact ?? h.o.vols }, { s: h.s, x: h.x, z: h.z });

describe('a town under fire', () => {
  it('has houses to hit, and none of them public', () => {
    expect(towns.length).toBe(3);
    for (const t of towns) { const l = houses(t.L, t.corners); expect(l.length).toBeGreaterThan(12); for (const h of l) { expect(h.o.zone?.civic ?? null).toBeNull(); expect(h.d).toBeLessThan(170); } }
  });
  it('is hurt already, the same way every time, and not flat', () => {
    for (const t of towns) {
      const l = houses(t.L, t.corners), a = scars(l, t.seed, (i) => i < 1), b = scars(houses(t.L, t.corners), t.seed, (i) => i < 1), how = a.map((q) => worn(parted(q.h), q.at[1], q.hurt, q.h.o.kind).how);
      expect(a.map((q) => [q.h.s, q.hurt, ...q.at])).toEqual(b.map((q) => [q.h.s, q.hurt, ...q.at]));
      expect(a.length).toBeGreaterThan(4); expect(how.filter((h) => h >= How.fall).length).toBeGreaterThan(0); expect(how.filter((h) => h >= How.fall).length).toBeLessThanOrEqual(Math.max(3, Math.round(l.length * 0.16)));
    }
  });
  it('is hit on the side one can see', () => {
    const r = new Rng(4); let seen = 0, n = 0;
    for (const t of towns) for (const h of houses(t.L, t.corners).slice(0, 25)) {
      const b = blow(h, r, 1), far = outOfBlock(h.o, t.L.R, b.at[0] - b.dx * 6, b.at[1], b.at[2] - b.dz * 6, [0, 0, 0]), at = outOfBlock(h.o, t.L.R, ...b.at, [0, 0, 0]), d = [at[0] - far[0], at[1] - far[1], at[2] - far[2]], l = Math.hypot(...d);
      n++; if (castCity(t.L, far, [d[0]! / l, d[1]! / l, d[2]! / l], l + 14)?.v.seed === h.s) seen++;
    }
    expect(seen / n).toBeGreaterThan(0.6);
  });
  it('comes down when it has had enough, and most of it does not take all day', () => {
    const r = new Rng(9), shots: number[] = [];
    for (const t of towns) for (const h of houses(t.L, t.corners).slice(0, 30)) { let hurt = 0, k = 0; while (k < 60) { k++; hurt += shellHurt(r, h); const b = blow(h, r, 0); if (worn(parted(h), b.at[1], hurt, h.o.kind).how >= How.top) break; } shots.push(k); }
    shots.sort((a, b) => a - b); const mid = shots[shots.length >> 1]!; console.log('shells to bring down: median', mid, 'worst', shots.at(-1));
    expect(mid).toBeGreaterThan(1); expect(mid).toBeLessThan(12);
  });
});
