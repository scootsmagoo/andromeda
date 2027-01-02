import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildHull } from '../src/render/hulls';
import { shapeOf } from '../src/render/wreckkit';
import { bearing } from '../src/game/places/leads';
import { signal } from '../src/game/places/outpost';
import { SIZE, floorOf, planCamp, planOutpost, planPod, type Ground, type Layout } from '../src/universe/openplan';
import type { Solids } from '../src/universe/solids';
import { STORIES, storyFor } from '../src/universe/stories';
import { outP, planWreck } from '../src/universe/wreckplan';

const hill = (s: number): Ground => (x, z) => 0.09 * x * Math.sin(s) + 0.07 * z * Math.cos(s) + Math.sin(x * 0.13 + s) * 0.5 + Math.cos(z * 0.11 - s) * 0.4;
const tiers = [1, 2, 3] as const;
/** Everybody and everything that matters can be walked up to from somebody else's feet. */
function sound(L: Layout, R: number, g: Ground) {
  for (const p of L.props) expect(Math.hypot(p.x, p.z), p.k).toBeLessThan(R + 2);
  for (const h of L.cover) { expect(Math.hypot(h.x, h.z)).toBeLessThan(R + 0.1); expect(L.solids.inside(h.x, g(h.x, h.z) + 0.8, h.z)).toBe(false); }
  for (const s of L.stands) if (s.y === undefined) expect(L.solids.shove(s.x, g(s.x, s.z), s.z, 0.3)).toBeNull();
  for (const n of L.nodes) for (const j of n.to) expect(L.nodes[j]).toBeTruthy();
}

/** Whether somebody a third of a metre thick can walk from there to open ground. */
function escapes(S: Solids, g: Ground, x0: number, y0: number, z0: number) {
  const s = 0.25, seen = new Set(['0,0']), Q = [[0, 0, y0]];
  for (let n = 0; n < Q.length && n < 60000; n++) { const [i, j, y] = Q[n] as [number, number, number]; if (Math.hypot(i, j) * s > 14) return true; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const k = `${i + a},${j + b}`; if (seen.has(k)) continue; const x = x0 + (i + a) * s, z = z0 + (j + b) * s, Y = Math.max(g(x, z), S.floor(x, y + 0.45, z)); if (Y - y > 0.45 || S.shove(x, Y, z, 0.33)) continue; seen.add(k); Q.push([i + a, j + b, Y]); } }
  return false;
}

describe('camps', () => {
  it('fit, have cover inside, and hold what they promise', () => {
    const styles = new Set<string>(), shapes = new Set<string>();
    for (let i = 0; i < 90; i++) {
      const g = hill(i), tier = tiers[i % 3]!, P = planCamp({ seed: i * 7919 + 5, tier, air: i % 2 === 0, friendly: i % 5 === 0 }, g);
      sound(P, 42, g); styles.add(P.style); shapes.add(P.props.map((p) => p.k + Math.round(p.x)).join());
      expect(P.stands.filter((s) => s.rank === 'captain')).toHaveLength(1); expect(P.stands.length).toBeGreaterThanOrEqual(4); expect(P.stands.length).toBeLessThanOrEqual(10);
      expect(P.crates.length).toBeGreaterThan(0); expect(P.cover.length).toBeGreaterThan(6); expect(P.nodes.length).toBeGreaterThan(8); expect(!!P.drop).toBe(tier === 3 && i % 5 !== 0);
    }
    expect(styles.size).toBe(4); expect(shapes.size).toBe(90);
  });
  it('come out the same twice', () => { const o = { seed: 99, tier: 2 as const, air: true, friendly: false }; expect(JSON.stringify(planCamp(o, hill(1)).props)).toBe(JSON.stringify(planCamp(o, hill(1)).props)); });
});
describe('outposts', () => {
  it('have every part of the repair, in reach, and an order to do it in', () => {
    const moods = new Set<string>();
    for (let i = 0; i < 90; i++) {
      const g = hill(i), P = planOutpost({ seed: i * 104729 + 3, tier: tiers[i % 3]! }, g);
      sound(P, 38, g); moods.add(P.mood);
      expect([...P.order].sort()).toEqual([0, 1, 2]); expect(P.props.some((p) => p.k === 'shed')).toBe(true);
      // One can stand in the doorway of the hut, and in front of the breakers.
      const c = Math.cos(P.hut.r), s = Math.sin(P.hut.r), at = (u: number, v: number) => [P.hut.x + c * u + s * v, P.hut.z - s * u + c * v] as const, [x, z] = at(0, SIZE.hut[1]), y = floorOf(P.hut, g);
      expect(P.solids.shove(x, y, z, 0.3)).toBeNull();
      expect(signal(P.peak, P.peak)).toBe(1); expect(signal(P.peak + 0.4, P.peak)).toBeLessThan(0.5);
    }
    expect(moods).toEqual(new Set(['dead', 'kept', 'wrong']));
  });
});
describe('pods', () => {
  it('are one of four things, and footprints lead somewhere', () => {
    const got = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const P = planPod({ seed: i * 31337 + 1, tier: tiers[i % 3]!, name: ['Escape pod', 'Drop pod', 'Supply drop'][i % 3] }, hill(i));
      got.add(P.what); expect(!!P.camp).toBe(P.what === 'empty');
      if (P.camp) { expect(P.trail.length).toBeGreaterThan(40); expect(Math.hypot(P.camp.x, P.camp.z)).toBeGreaterThan(18); expect(Math.hypot(P.camp.x, P.camp.z)).toBeLessThan(70); }
    }
    expect(got.size).toBe(4);
  });
});
describe('wrecks', () => {
  it('can be walked through, end to end', () => {
    const who = new Set<string>(), age = new Set<string>();
    for (const [cls, f] of [['gunship', 0], ['gunship', 2], ['gunship', 3], ['gunship', 100], ['courier', 0], ['courier', 1], ['courier', 3], ['courier', 4]] as const) {
      const shape = shapeOf(buildHull(cls, f, 0).geo);
      for (let i = 0; i < 14; i++) {
        const g = hill(i), P = planWreck({ seed: i * 6151 + f, tier: tiers[i % 3]!, air: i % 3 !== 0 }, shape, g), S = P.solids; who.add(P.who); age.add(P.age);
        S.drop('door');
        // Down the middle of both halves, to the recorder and to the reactor.
        for (const [p, a, b] of [[P.front, P.nose + 1.9, P.cut], [P.rear, P.cut, P.end - 3]] as const) for (let z = a; z < b; z += 0.4) {
          const [x, y, Z] = outP(p, 0, 0, z), coil = Math.hypot(x - P.spot.coil.x, Z - P.spot.coil.z);
          if (coil < 1.1) continue;
          expect(Math.abs(S.floor(x, y + 0.2, Z) - y), `${cls} ${f} ${i} floor`).toBeLessThan(0.35);
          expect(S.shove(x, y, Z, 0.32), `${cls} ${f} ${i} at ${z.toFixed(1)} of ${P.cut.toFixed(1)}`).toBeNull();
          expect(S.ceiling(x, y, Z) - y).toBeGreaterThan(1.85); expect(g(x, Z)).toBeLessThan(y + 0.4);
        }
        // And whoever pulled the coil can get out again, which matters more than most things here. Any side one can get to will do; behind it may be too tight for anybody.
        const C = P.spot.coil; let free = 0, sides = 0;
        for (let a = 0; a < 6.2; a += 0.785) for (const d of [0.9, 1.2]) { const x = C.x + Math.sin(a) * d, z = C.z + Math.cos(a) * d; if (S.shove(x, C.y, z, 0.34)) continue; sides++; if (escapes(S, g, x, C.y, z)) free++; }
        expect(sides, `${cls} ${f} ${i} sides`).toBeGreaterThan(0); expect(free, `${cls} ${f} ${i} tier ${tiers[i % 3]} out`).toBeGreaterThan(0);
        for (const q of [...P.spot.lockers, ...P.spot.cargo]) expect(Math.hypot(q.x, q.z)).toBeLessThan(46);
        for (const h of P.cover) expect(Math.hypot(h.x, h.z)).toBeLessThan(46);
      }
    }
    expect(who.size).toBe(4); expect(age.size).toBe(3);
  }, 30_000);
});
describe('things people wrote', () => {
  it('are many, short, and nobody says the same thing twice', () => {
    expect(STORIES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(STORIES.map((s) => s.id)).size).toBe(STORIES.length); expect(new Set(STORIES.map((s) => s.text)).size).toBe(STORIES.length);
    for (const s of STORIES) { expect(s.text.length, s.id).toBeLessThan(420); expect(s.text).not.toMatch(/[—!]/); expect(s.at.length).toBeGreaterThan(0); }
  });
  it('go on in order, and all of them turn up in the end', () => {
    const read: string[] = [], shelves = ['wreck', 'camp', 'outpost', 'pod'] as const;
    for (let i = 0; i < 900 && read.length < STORIES.length; i++) {
      const s = storyFor(i * 77, shelves[i % 4]!, read);
      if (read.includes(s.id)) continue;
      if (s.chain && s.chain[1] > 1) expect(read).toContain(STORIES.find((q) => q.chain?.[0] === s.chain![0] && q.chain[1] === s.chain![1] - 1)!.id);
      read.push(s.id);
    }
    expect(read.length).toBe(STORIES.length);
  });
});
it('knows north from south', () => { const p = new THREE.Vector3(1000, 0, 0); expect(bearing(p, new THREE.Vector3(1000, 50, 0))).toBe('north'); expect(bearing(p, new THREE.Vector3(1000, 0, -50))).toBe('east'); expect(bearing(p, new THREE.Vector3(1000, -50, 50))).toBe('south-west'); });
