import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { ArchiveDeck } from '../src/render/archive';
import { GRAINS, grains, livingLights } from '../src/render/archive-map';
import { ArchivePlan, LAST, STAGE, keyAt } from '../src/render/archive-plan';
import type { World } from '../src/render/world';
import { FACTIONS } from '../src/universe/civ';

const V = THREE.Vector3, R = 0.4;
const world = () => ({ scene: new THREE.Scene(), fx: new THREE.Scene(), camPos: new V(), tex: { detail: null } }) as unknown as World;
const deck = () => new ArchiveDeck(world(), { id: 'a', name: 'Archive', seed: 7, ember: [1, 0.3, 0.05] });

/** Walks like a person who knows where they are going: toward it, sliding along whatever is in the way. */
function walk(d: ArchiveDeck, from: THREE.Vector3, stops: THREE.Vector3[]): number {
  const p = from.clone(), step = new V(), was = new V();
  let gone = 0;
  for (const to of stops) for (let i = 0; p.distanceTo(to) > 0.08; i++) {
    if (i > 4000) throw new Error(`stuck at ${p.toArray().map((v) => v.toFixed(2))} on the way to ${to.toArray()}`);
    was.copy(p);
    p.add(step.subVectors(to, p).setY(0).clampLength(0, 0.07));
    d.collide(p, R);
    const f = d.floor(p.x, p.y, p.z);
    if (f === null) throw new Error(`nothing underfoot at ${p.toArray()}`);
    p.y = f; gone += p.distanceTo(was);
  }
  return gone;
}

describe('the Archive', () => {
  const d = deck();
  it('can be walked from the lock to every slab, the cups and the lectern', () => {
    const aisle = (z: number) => new V(0, 0, z), stops: THREE.Vector3[] = [];
    for (const [i, l] of d.leaves.entries()) { if (i === 2) stops.push(aisle(19)); stops.push(aisle(l.pos.z), l.pos, aisle(l.pos.z)); if (i === 2) stops.push(aisle(d.cup.pos.z), d.cup.pos, aisle(d.cup.pos.z)); }
    const far = walk(d, d.lock.pos, [...stops, d.lectern.pos]);
    expect(far).toBeGreaterThan(180); expect(far).toBeLessThan(260);
    expect(walk(d, d.lectern.pos, [d.lock.pos])).toBeLessThan(190);
  });
  it('has five slabs, spaced out, and stands everybody clear of everything', () => {
    expect(d.leaves).toHaveLength(5);
    for (let i = 1; i < 5; i++) expect(d.leaves[i - 1]!.pos.z - d.leaves[i]!.pos.z).toBeGreaterThan(14);
    for (const s of [d.lock, d.lectern, d.cup, ...d.leaves]) {
      const p = s.pos.clone(); d.collide(p, R);
      expect(p.distanceTo(s.pos)).toBeLessThan(1e-6); expect(d.floor(p.x, p.y, p.z)).toBeCloseTo(0, 5); expect(s.face.length()).toBeCloseTo(1, 6); expect(d.sheltered(p)).toBe(true);
    }
  });
  it('lets nobody off the edge, however they are pushed', () => {
    const plan = new ArchivePlan(), r = new Rng(5), p = new V();
    for (const [n, big] of [[40000, 0.35], [8000, 12]] as const) for (const from of [d.lectern.pos, d.lock.pos, d.cup.pos, new V(0, 0, -55)]) {
      p.copy(from);
      let a = r.range(0, 6.28);
      for (let i = 0; i < n / 4; i++) {
        if (r.chance(0.03)) a = r.range(0, 6.28);
        p.x += Math.cos(a) * r.next() * big; p.z += Math.sin(a) * r.next() * big;
        d.collide(p, R);
        const f = d.floor(p.x, p.y, p.z);
        if (f === null || !d.sheltered(p) || !d.whereIs(p)) throw new Error(`out at ${p.toArray()}`);
        // Never closer to a drop than the body is wide.
        const onStage = Math.hypot(p.x, p.z - STAGE.z) <= STAGE.r - R + 1e-6;
        if (!onStage && !plan.areas.some((q) => p.x >= q.x0 + R - 1e-6 && p.x <= q.x1 - R + 1e-6 && p.z >= q.z0 + R - 1e-6 && p.z <= q.z1 - R + 1e-6)) throw new Error(`over the edge at ${p.toArray()}`);
      }
    }
  });
  it('hangs the visitor outside', () => { expect(d.clearance(d.docks[0]!.pos)).toBeGreaterThan(8); expect(d.clearance(d.lectern.pos)).toBeLessThan(0); expect(d.sheltered(d.docks[0]!.pos)).toBe(false); });
  it('lights its lamps ahead of whoever walks in, and not before', () => {
    const e = deck(); e.tick(5, null); expect(e.wake).toBe(0);
    let last = 0;
    for (let z = 101; z > -79; z -= 0.1) { e.tick(0.05, new V(0, 1.6, z)); expect(e.wake).toBeGreaterThanOrEqual(last); last = e.wake; }
    for (let i = 0; i < 100; i++) e.tick(0.1, new V(0, 1.6, -79.8));
    expect(e.wake).toBe(1);
    e.tick(1, new V(0, 1.6, 101)); expect(e.wake).toBe(1);
    expect(keyAt(0, 0, 100)).toBeLessThan(keyAt(0, 0, 0)); expect(keyAt(0, 8, -200)).toBeLessThan(LAST);
  });
  it('plays an ending once, in about ten seconds', () => {
    for (const k of ['amend', 'silence', 'keep'] as const) {
      const e = deck(); e.tick(20, null); expect(e.settled).toBe(false);
      e.resolve(k); let t = 0; while (!e.settled && t < 30) { e.tick(0.1, null); t += 0.1; }
      expect(t).toBeGreaterThan(8); expect(t).toBeLessThan(12);
    }
  });
  it('is the same every time', () => {
    const a = new ArchivePlan().solids.all, b = new ArchivePlan().solids.all; expect(a).toEqual(b);
    expect(grains(4000, 9)).toEqual(grains(4000, 9)); expect(livingLights(3)).toEqual(livingLights(3));
  });
});

describe('the Map', () => {
  it('is a thin disc with a bright middle', () => {
    expect(GRAINS).toBeGreaterThanOrEqual(40000);
    const g = grains(20000, 1); let core = 0, thick = 0, far = 0;
    for (let i = 0; i < 20000; i++) { const r = Math.hypot(g.at[i * 3]!, g.at[i * 3 + 2]!); if (r < 6) core++; else thick += Math.abs(g.at[i * 3 + 1]!); far = Math.max(far, r); }
    expect(core / 20000).toBeGreaterThan(0.1); expect(core / 20000).toBeLessThan(0.45); expect(thick / 20000).toBeLessThan(0.6); expect(far).toBeLessThan(84);
  });
  it('has room for all five peoples', () => {
    const l = livingLights(3), css = new Set(l.map((q) => q.c.join())); expect(l.length).toBeGreaterThan(200); expect(css.size).toBe(FACTIONS.length); for (const q of l) expect(q.t).toBeLessThan(8);
  });
});
