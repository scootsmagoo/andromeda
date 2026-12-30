import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TOWNS, WARD, districtCode, lateness } from '../src/universe/districts';
import { PURPOSES } from '../src/universe/character';
import { purposeBy } from '../src/universe/civic/streets';
import { cityLook } from '../src/universe/citylook';
import type { Block } from '../src/universe/cityvol';
import { Prowlers, beast, type Perch } from '../src/render/prowlers';
import { bustle } from '../src/render/fronts';
import { makeLit } from '../src/render/lit';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
describe('streets after dark', () => {
  it('knows how late it is, whichever way the world leans', () => {
    for (const pole of [V(0, 1, 0), V(0.3, 0.9, -0.2).normalize(), V(0, -1, 0)]) {
      const noon = V(1, 0.1, 0.2).normalize(), at = (h: number) => lateness(noon.clone().applyAxisAngle(pole, h * Math.PI * 2), noon, pole);
      expect(at(0)).toBeCloseTo(0); expect(at(0.25)).toBeCloseTo(0, 5); expect(at(0.5)).toBeCloseTo(0.5, 3); expect(at(0.74)).toBeGreaterThan(0.95); expect(at(0.3)).toBeLessThan(at(0.4)); expect(at(0.6)).toBeGreaterThan(0.6);
    }
  });
  it('tells a wall its town and its quarter through one number', () => {
    expect(TOWNS).toEqual(Object.keys(PURPOSES)); expect(TOWNS.length).toBe(12);
    for (let s = 0; s < 60; s++) for (const w of WARD) {
      const look = cityLook(s * 977, (['brass', 'clean', 'patched', 'crystal', 'organic'] as const)[s % 5]!), deep = 6 + (s % 90), c = (Math.fround(deep + districtCode({ ward: w } as Block, look)) % 1) * 128;
      expect(c).toBeLessThan(96); expect(WARD[Math.floor(c / 12)]).toBe(w); expect(TOWNS[Math.floor(c - Math.floor(c / 12) * 12)]).toBe(purposeBy(look));
    }
  });
  it('is busiest at the corners', () => { expect(bustle(0, false)).toBeGreaterThan(bustle(0.4, false)); expect(bustle(0.4, false)).toBeGreaterThan(bustle(1, false)); });
  it('keeps small beasts that sit, look and leave', () => {
    for (let s = 0; s < 20; s++) { const g = beast(s * 31); expect(g.index!.count / 3).toBeLessThan(1000); g.computeBoundingBox(); expect(g.boundingBox!.max.y).toBeLessThan(0.75); expect(g.boundingBox!.min.y).toBeGreaterThan(-0.05); }
    const up = V(0, 1, 0), all: Perch[] = [0, 20, 40].map((x, i) => ({ at: V(x, 0.7, 0), out: V(0, 0, 1), up, h: 0.7, id: i + 1 })), P = new Prowlers(makeLit(), 5), far = V(0, 1.6, 12);
    P.settle(all, far, 0); expect(P.count).toBe(3); P.update(0.05, 1, far); expect(P.mesh.count).toBe(3);
    // Somebody walks right up to the first of them: it goes, and does not come back while they stand there.
    for (let t = 0; t < 6; t += 0.05) P.update(0.05, 1 + t, V(0, 1.6, 1.5)); expect(P.mesh.count).toBe(2);
    P.settle(all, V(0, 1.6, 1.5), 8); expect(P.count).toBe(2); P.settle(all, V(0, 1.6, 30), 200); expect(P.count).toBe(3); P.dispose();
  });
});
