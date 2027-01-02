import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { LAND_KINDS, LOT, WONDERS, Country, onLeg, wild } from '../src/universe/outskirts';
import { explorable } from '../src/universe/sites';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const all = FACTIONS.flatMap((f) => starsNear(f.seat, 80).slice(0, 26).flatMap((s) => generateSystem(s).planets)).filter(explorable), towns = all.filter((d) => d.cities.length).filter((_, i) => i % 6 === 0).slice(0, 22);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

describe('roads', () => {
  it('leave every town, are never under the ground, meet end to end and are the same twice', () => {
    let legs = 0, steep = 0, n = 0, bridges = 0;
    for (const d of towns.slice(0, 14)) {
      const T = new Terrain(d), C = new Country(T), D = new Country(new Terrain(d));
      if (!T.cities.length) continue;
      for (const c of T.cities) expect(C.roads.filter((r) => r.towns.includes(c)).length).toBeGreaterThan(2);
      expect(D.roads.map((r) => r.id + r.name)).toEqual(C.roads.map((r) => r.id + r.name));
      for (const r of C.roads) {
        const ks = [0, 1, 2, r.legs >> 1, (r.legs >> 1) + 1, r.legs - 1].filter((k, i, l) => k < r.legs && l.indexOf(k) === i);
        for (const k of ks) {
          const a = C.leg(r, k); if (!a) continue;
          legs++;
          const same = D.leg(D.roads.find((q) => q.id === r.id)!, k)!; expect(same.deck).toEqual(a.deck);
          a.dir.forEach((p, i) => {
            for (const x of [-r.half, 0, r.half]) { const q = p.clone().multiplyScalar(T.R).addScaledVector(a.side[i]!, x).normalize(); expect(a.deck[i]!).toBeGreaterThan(T.height(q.x, q.y, q.z)); }
            if (i) { const run = p.distanceTo(a.dir[i - 1]!) * T.R; expect(run).toBeLessThan(18); expect(run).toBeGreaterThan(1.5); n++; if (Math.abs(a.deck[i]! - a.deck[i - 1]!) / run > 0.35) steep++; if (a.deck[i]! - a.bed[i]! > 4) bridges++; }
          });
          const b = C.leg(r, k + 1); if (b) { expect(b.dir[0]!.distanceTo(a.dir.at(-1)!) * T.R).toBeLessThan(0.1); expect(b.deck[0]).toBeCloseTo(a.deck.at(-1)!, 4); expect(b.on[0]!.dot(a.on.at(-1)!)).toBeGreaterThan(0.999); }
          // Feet and wheels find it where it is drawn.
          const i = a.dir.length >> 2, at = onLeg(a, a.dir[i]!.clone().multiplyScalar(T.R + 3).addScaledVector(a.side[i]!, 2), T.R, r.half)!; expect(at.x).toBeCloseTo(2, 1); expect(at.deck).toBeCloseTo(a.deck[i]!, 1);
          expect(onLeg(a, a.dir[i]!.clone().multiplyScalar(T.R).addScaledVector(a.side[i]!, 30), T.R, r.half)).toBeNull();
        }
      }
    }
    expect(legs).toBeGreaterThan(100); expect(steep / n).toBeLessThan(0.06); expect(bridges).toBeGreaterThan(0);
  }, 40_000);
});
describe('what stands about', () => {
  it('is on dry, level ground of its own, clear of towns, sites, roads and each other, and all kinds turn up', () => {
    const seen = new Map<string, number>(); let folk = 0;
    for (const d of [...towns, ...all.filter((x) => !x.cities.length && wild(x).length).filter((_, i) => i % 17 === 0).slice(0, 40)]) {
      const T = new Terrain(d), C = new Country(T), at = T.cities.length ? T.cities.map((c) => V(c.x, c.y, c.z)) : [V(1, 0, 0), V(0, 0.6, 0.8), V(-0.5, -0.5, 0.7).normalize()];
      for (const p of at) {
        const l = C.around(p, 9000), D = new Country(new Terrain(d)).around(p, 9000);
        expect(D.map((x) => x.id + x.name)).toEqual(l.map((x) => x.id + x.name));
        l.forEach((x, i) => {
          seen.set(x.kind, (seen.get(x.kind) ?? 0) + 1); if (x.people) folk++;
          expect(x.h).toBeCloseTo(T.height(x.dir.x, x.dir.y, x.dir.z), 3); if (d.ocean) expect(x.h).toBeGreaterThan(3); expect(T.cityAt(x.dir.x, x.dir.y, x.dir.z, 1.05)).toBeFalsy();
          for (const s of C.sites.around(x.dir, 300)) expect(s.dir.distanceTo(x.dir) * T.R).toBeGreaterThan(s.radius + x.radius);
          for (const y of l.slice(i + 1)) if (x.road === y.road) expect(y.dir.distanceTo(x.dir) * T.R, `${x.id} ${y.id}`).toBeGreaterThan((x.radius + y.radius) * 0.7);
        });
      }
    }
    for (const k of [...LAND_KINDS, ...WONDERS, 'stop', 'hamlet']) expect(seen.get(k) ?? 0, `${k} of ${JSON.stringify([...seen])}`).toBeGreaterThan(0);
    expect(folk).toBeGreaterThan(5); expect(LOT.driver.radius).toBeGreaterThan(50);
  }, 40_000);
  it('leaves worlds with no ground alone', () => { for (const d of FACTIONS.flatMap((f) => starsNear(f.seat, 60).slice(0, 6).flatMap((s) => generateSystem(s).planets)).filter((x) => x.type === 'city').slice(0, 2)) { const C = new Country(new Terrain(d)); expect(C.live).toBe(false); expect(C.around(V(1, 0, 0), 5000)).toEqual([]); } });
});
