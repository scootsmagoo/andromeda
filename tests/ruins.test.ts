import { describe, expect, it } from 'vitest';
import { hash32 } from '../src/core/rng';
import { BeamLock, PUZZLES, makePuzzle } from '../src/universe/ruinpuzzle';

describe('the locks on ruins', () => {
  it('open for every seed, and never by themselves', () => {
    const seen = new Set<string>();
    for (const kind of PUZZLES) for (const tier of [1, 2, 3]) for (let s = 0; s < 400; s++) {
      const p = makePuzzle(kind, hash32(s, tier, 7), tier);
      expect(p.done, `${kind} ${tier} ${s}`).toBe(false);
      const way = p.way();
      expect(way.length).toBeGreaterThan(0);
      expect(way.length).toBeLessThan(30);
      if (s < 200) seen.add(`${kind}${tier}${way.join()}`);
      const mess = (s * 7) % 5;
      for (let i = 0; i < mess && !p.done; i++) p.use((s + i * 3) % p.items().length);
      for (const i of p.way()) { const it = p.items()[i]!; expect(Math.abs(it.x)).toBeLessThan(11.5); expect(it.z).toBeLessThan(15); p.use(i); }
      expect(p.done, `${kind} ${tier} ${s} after ${mess}`).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(900);
  });
  it('take as many mirrors as they look as if they do', () => {
    let short = 0;
    for (const tier of [1, 2, 3]) for (let s = 0; s < 300; s++) { const p = makePuzzle('beam', hash32(s, tier, 7), tier) as BeamLock, n = BeamLock.least([p.from.i, p.from.j, p.from.way], p.mirrors.map((m) => [m.i, m.j] as const), [p.eye.i, p.eye.j]); expect(n).toBeGreaterThan(1); if (n < tier + 1) short++; }
    expect(short).toBeLessThan(200);
  });
});

import { LAYOUTS, RuinPlan } from '../src/universe/ruinplan';
import { VAULTS, VaultPlan } from '../src/universe/ruinvault';
import { LEAVES, pickLeaf } from '../src/universe/ruinlore';
import type { Masonry } from '../src/universe/masonry';
import { LAMPS } from '../src/render/lit';
import { SHRINES, ShrinePlan } from '../src/universe/shrineplan';
import { BUILDS, toll } from '../src/game/sentinel';
import * as THREE from 'three';

/** Ground of a few kinds, falling away in front as the game turns it. */
const hill = (k: number, bumps: number) => (x: number, z: number) => -z * k + Math.sin(x * 0.07 + 1) * bumps + Math.sin(z * 0.11 + x * 0.03) * bumps;
/** Everywhere a pair of feet can get to from a spot, on foot or with the jets on. */
interface Spread { stone: Masonry; drift(x: number, z: number): number }
function roam(p: Spread, ground: (x: number, z: number) => number, jets: boolean, from: [number, number, number] = [0, 1e3, 55]) {
  const C = 0.5, N = 130, seen = new Set<number>(), q: [number, number, number][] = [], v = new THREE.Vector3();
  const floor = (x: number, y: number, z: number, step = 0.6) => Math.max(ground(x, z), p.drift(x, z), p.stone.floor(x, y, z, step));
  const put = (i: number, j: number, y: number) => { const k = (i + N) * 400 * 400 + (j + N) * 400 + Math.round((y + 40) * 2); if (seen.has(k)) return; seen.add(k); q.push([i, j, y]); };
  put(Math.round(from[0] / C), Math.round(from[2] / C), floor(from[0], from[1], from[2]));
  for (let n = 0; n < q.length; n++) {
    const [i, j, y] = q[n]!, lid = p.stone.ceiling(i * C, y, j * C);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const x = (i + a) * C, z = (j + b) * C;
      if (Math.abs(i + a) > 124 || Math.abs(j + b) > 124) continue;
      for (const up of jets ? [0, 3, 7, 12, 17] : [0]) {
        if (y + up + 1.9 > lid) break;
        v.set(x, y + up, z);
        p.stone.collide(v, 0.38);
        if (Math.hypot(v.x - x, v.z - z) > 0.12) continue;
        const f = floor(x, y + up, z);
        if (f > y + up + 0.6 || f < -50 || p.stone.ceiling(x, f, z) - f < 1.9) continue;
        put(i + a, j + b, f);
      }
    }
  }
  const on = (x: number, y: number, z: number, r: number) => q.some(([i, j, h]) => Math.hypot(i * C - x, h - y, j * C - z) < r);
  return Object.assign(on, { all: q, C });
}

describe('vaults', () => {
  it('can be walked all over, and not out of', () => {
    for (const kind of VAULTS) for (const tier of [1, 2, 3] as const) for (let s = 0; s < 3; s++) {
      const p = new VaultPlan(hash32(s, tier), tier, kind), on = roam(p, () => -Infinity, false, [0, 0.2, 8.9]), what = `${kind} ${tier} ${s}`;
      expect(p.chests.length).toBe(tier + 1);
      expect(p.lamps.length).toBeLessThanOrEqual(LAMPS - 1);
      p.chests.forEach((c, i) => expect(on(c.x, c.y, c.z, 1.9), `${what} chest ${i}`).toBe(true));
      expect(on(p.leaf.x, p.leaf.y, p.leaf.z, 1.2), `${what} leaf`).toBe(true);
      expect(on(p.guard.x, p.guard.y, p.guard.z, 1), `${what} guard`).toBe(true);
      // Sealed: every step of it has a roof, and none of it goes further than the stone does.
      for (const [i, j, y] of on.all) expect(p.stone.ceiling(i * on.C, y, j * on.C), `${what} sky at ${i * on.C},${j * on.C}`).toBeLessThan(20);
    }
  }, 60000);
  it('have plenty to read, all of it different', () => {
    expect(LEAVES.length).toBeGreaterThanOrEqual(40);
    expect(new Set(LEAVES.map((l) => l[0])).size).toBe(LEAVES.length);
    for (const [t, x] of LEAVES) { expect(`${t}${x}`).not.toMatch(/[!—–]/); expect(x.length).toBeLessThan(420); }
    const read = new Set<number>();
    for (let i = 0; i < LEAVES.length; i++) { const k = pickLeaf(i * 991, read); expect(read.has(k)).toBe(false); read.add(k); }
  });
});

describe('ruins', () => {
  it('can be walked round, solved, climbed and gone down into', () => {
    for (const [li, layout] of LAYOUTS.entries()) for (let s = 0; s < 5; s++) {
      const seed = hash32(s, li), g = hill([0, 0.05, 0.1, 0.16, 0.2, 0.02][s]!, [0.2, 1.5, 1, 0.5, 0.8, 2][s]!), p = new RuinPlan(seed, layout, ((s % 3) + 1) as 1 | 2 | 3, g, { kind: PUZZLES[s % 5]!, layout }), what = `${layout} ${s} ${p.kind}`;
      expect(p.stone.reach, what).toBeLessThan(80);
      const on = roam(p, g, false);
      p.lock.items().forEach((it, i) => { if (it.z < 100) expect(on(it.x, p.Y, it.z, 2), `${what} item ${i}`).toBe(true); });
      expect(on(p.socket.x, p.socket.y, p.socket.z, 1.3), `${what} socket`).toBe(true);
      expect(on(p.down.x, p.down.y, p.down.z, 1.6), `${what} sealed`).toBe(false);
      p.doorSolid.off = true;
      expect(roam(p, g, false)(p.down.x, p.down.y, p.down.z, 1.2), `${what} way down`).toBe(true);
      const fly = roam(p, g, true);
      p.coffers.forEach((c, i) => expect(fly(c.x, c.y, c.z, 1.8), `${what} coffer ${i} at ${[c.x, c.y - p.Y, c.z].map((q) => q.toFixed(1))}`).toBe(true));
      expect(p.coffers.length).toBeGreaterThan(0);
    }
  }, 120000);
});

describe('shrines', () => {
  it('ask for nothing that feet and a minute cannot give', () => {
    const gifts = new Set<string>();
    for (const kind of SHRINES) for (let s = 0; s < 40; s++) {
      const g = hill([0, 0.06, 0.12, 0.2, 0.25][s % 5]!, [0.1, 0.5, 0.3][s % 3]!), p = new ShrinePlan(hash32(s, 77), 'x', (s % 3) + 1, g, kind), what = `${kind} ${s}`, on = roam(p, g, false, [0, 1e3, 14]);
      gifts.add(p.gift);
      if (kind !== 'lamps') expect(on(p.heart.x, p.heart.y, p.heart.z, 1.3), `${what} heart`).toBe(true);
      if (kind !== 'circle') p.spots.forEach((q, i) => expect(on(q.x, q.y - (kind === 'bowl' ? 1 : 0), q.z, 1.7), `${what} spot ${i}`).toBe(true));
      if (kind === 'song') { expect(p.tune.length).toBeGreaterThan(3); p.tune.forEach((t, i) => { expect(p.spots[t]).toBeDefined(); if (i) expect(t).not.toBe(p.tune[i - 1]); }); }
      if (kind === 'lamps') { let way = 0; for (let i = 1; i < p.spots.length; i++) way += Math.hypot(p.spots[i]!.x - p.spots[i - 1]!.x, p.spots[i]!.z - p.spots[i - 1]!.z); expect(p.burn, what).toBeGreaterThan(way / 4.8 + 1.5); }
    }
    expect(gifts.size).toBe(4);
  }, 60000);
});

describe('sentinels', () => {
  it('can be hurt from the front, and hurt more from behind', () => {
    const o = { plate: false, eye: false, core: false, open: false, frozen: false };
    expect(toll('shot', 10, { ...o, plate: true })).toBeLessThan(2);
    for (const how of ['blast', 'shove', 'fire', 'cold', 'lift'] as const) expect(toll(how, 10, { ...o, plate: true }), how).toBeGreaterThanOrEqual(8);
    expect(toll('shot', 10, { ...o, core: true })).toBeGreaterThan(toll('shot', 10, { ...o, eye: true, open: true }));
    expect(toll('shot', 10, { ...o, eye: true, open: true })).toBeGreaterThan(toll('shot', 10, { ...o, eye: true }));
    // With nothing but what a courier starts with: not at once, and not all day.
    BUILDS.forEach((b, i) => { const secs = b.hull / (60 * 1.1 * 0.6); expect(secs).toBeGreaterThan(8); expect(secs).toBeLessThan(50 + i); expect(b.hit).toBeLessThan(60); });
  });
});
