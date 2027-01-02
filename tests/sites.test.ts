import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { starsNear } from '../src/universe/galaxy';
import { ITEM, ITEMS, rollLoot } from '../src/universe/items';
import { SITE, SITE_KINDS, Sites, explorable } from '../src/universe/sites';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const worlds = starsNear([26_000, 0, 4000], 30).slice(0, 12).flatMap((s) => generateSystem(s).planets);
const spots = Array.from({ length: 12 }, (_, i) => new THREE.Vector3(Math.sin(i * 2.1), Math.cos(i * 1.3), Math.sin(i * 0.7 + 1)).normalize());

describe('places out in the open', () => {
  it('are always the same ones, on ground that suits them, out of the sea and out of town', () => {
    const seen = new Set<string>();
    let n = 0;
    for (const d of worlds.filter(explorable).slice(0, 10)) {
      const T = new Terrain(d), a = new Sites(T), b = new Sites(new Terrain(d));
      for (const p of spots) {
        const l = a.around(p, 5000);
        expect(b.around(p, 5000).map((s) => s.id + s.name + s.tier)).toEqual(l.map((s) => s.id + s.name + s.tier));
        for (const s of l) {
          n++; seen.add(s.kind);
          expect(s.dir.length()).toBeCloseTo(1, 5);
          expect(s.h).toBeCloseTo(T.height(s.dir.x, s.dir.y, s.dir.z), 3);
          const wet = SITE[s.kind].wet;
          if (wet) { expect(s.h).toBeLessThan(-wet[0] + 0.01); expect(s.h).toBeGreaterThan(-wet[1] - 0.01); } else if (d.ocean) expect(s.h).toBeGreaterThan(5);
          expect(T.cityAt(s.dir.x, s.dir.y, s.dir.z, 1.5)).toBeFalsy();
        }
      }
    }
    expect(n).toBeGreaterThan(100);
    expect([...seen].sort()).toEqual([...SITE_KINDS].sort());
  });
  it('are nowhere on a world with no ground, or one that is all city', () => {
    for (const d of worlds) if (!explorable(d)) { expect(['gas', 'icegiant', 'city']).toContain(d.type); }
    expect(SITE.cave.radius).toBeGreaterThan(0);
  });
});
describe('loot', () => {
  it('is real things, the same for the same seed, and better further up', () => {
    const worth = (t: 1 | 2 | 3) => { let w = 0; for (let i = 0; i < 300; i++) { const l = rollLoot(new Rng(i), 'crate', t); w += l.credits + l.items.reduce((n, x) => n + ITEM[x.id]!.worth * x.n, 0); } return w; };
    for (const t of ['crate', 'locker', 'body', 'relic', 'hoard', 'nest', 'wreck', 'desk'] as const) for (let i = 0; i < 60; i++) {
      const l = rollLoot(new Rng(i), t, 2);
      for (const x of l.items) { expect(ITEM[x.id], x.id).toBeTruthy(); expect(x.n).toBeGreaterThan(0); }
      expect(rollLoot(new Rng(i), t, 2)).toEqual(l);
    }
    expect(worth(3)).toBeGreaterThan(worth(1));
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
  });
});
