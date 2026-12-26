import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PIRATES, type ShipClass } from '../src/render/hulls';
import { PrizeDeck, boardable } from '../src/render/prize';
import { HOOKS } from '../src/render/prize-look';
import { Plan, SPAWNS } from '../src/render/prize-plan';
import kit from '../src/render/stationkit.ts?raw';
import type { World } from '../src/render/world';

const V = THREE.Vector3, CLASSES: ShipClass[] = ['shuttle', 'courier', 'gunship', 'freighter', 'hauler', 'barge', 'capital'], SEEDS = 24;
const all = CLASSES.flatMap((c) => Array.from({ length: SEEDS }, (_, i) => new Plan(c, i % 3 === 0, i * 7919 + 13)));
/** Opens every door, or shuts them. */
const doors = (p: Plan, open: number) => { for (const d of p.doors) if (!d.arch) { d.open = open; p.slide(d); } };
const tell = (p: Plan) => `${p.cls} ${p.seed}`;

describe('the inside of a prize', () => {
  it('has none in an interceptor', () => { expect(boardable('interceptor')).toBe(false); expect(CLASSES.every(boardable)).toBe(true); expect(() => new Plan('interceptor', false, 1)).toThrow(); });

  it('can be walked from airlock to seat, through every room', () => {
    for (const p of all) {
      doors(p, 1);
      const d = p.steps(p.nearest(p.airlock.pos)), seat = p.nearest(p.seat.pos);
      expect(seat, tell(p)).toBeGreaterThanOrEqual(0);
      expect(d.every((v) => v < Infinity), tell(p)).toBe(true);
      for (const r of p.rooms) expect(p.nodes.some((n) => n.room === r.i), `${tell(p)} ${r.name}`).toBe(true);
      if (p.rooms.some((r) => r.upper)) expect(p.nodes.some((n) => n.pos.y > 2.5), `${tell(p)} gallery`).toBe(true);
      expect(p.cls === 'shuttle' || p.cls === 'courier' ? p.rooms.length <= 6 : p.rooms.length > 6, tell(p)).toBe(true);
    }
  });
  it('leaves every edge clear for a body 0.4 m round', () => {
    const at = new V(), was = new V();
    for (const p of all) {
      doors(p, 1);
      p.nodes.forEach((n, i) => { for (const j of n.to) {
        expect(p.nodes[j]!.to, tell(p)).toContain(i);
        const m = p.nodes[j]!, l = Math.hypot(m.pos.x - n.pos.x, m.pos.z - n.pos.z), k = Math.ceil(l / 0.2);
        let y = n.pos.y;
        for (let q = 0; q <= k; q++) {
          at.lerpVectors(n.pos, m.pos, q / k).setY(y);
          const f = p.solids.floor(at.x, at.y, at.z);
          if (f === null) throw new Error(`${tell(p)}: nothing underfoot at ${at.toArray()}`);
          at.y = y = f;
          p.solids.collide(was.copy(at), 0.4);
          if (was.distanceTo(at) > 1e-6) throw new Error(`${tell(p)}: something in the way at ${at.toArray()}`);
        }
        expect(y).toBeCloseTo(m.pos.y, 1);
      } });
    }
  });
  it('stands everybody and everything on the floor and out of the walls', () => {
    const q = new V();
    for (const p of all) {
      doors(p, 1);
      const places = { spawn: p.spawns, cover: p.cover, crate: p.crates, node: p.nodes, walk: p.walks, door: [p.airlock, p.seat] };
      for (const [what, list] of Object.entries(places)) for (const { pos } of list) {
        const f = p.solids.floor(pos.x, pos.y + 0.05, pos.z), n = `${tell(p)} ${what} ${pos.toArray().map((v) => v.toFixed(2))}`;
        expect(f, n).not.toBeNull();
        expect(Math.abs(f! - pos.y), n).toBeLessThan(0.02);
        p.solids.collide(q.copy(pos), 0.4);
        expect(q.distanceTo(pos), n).toBeLessThan(1e-6);
        expect(p.whereIs(pos), n).not.toBeNull();
      }
      for (const w of p.walks) expect(p.solids.walkable(w.pos, q.copy(w.pos).addScaledVector(w.dir, w.length), 0.4), tell(p)).toBe(true);
    }
  });
  it('crews and stocks each class', () => {
    for (const p of all) {
      expect(p.spawns.map((s) => s.rank), tell(p)).toEqual(SPAWNS[p.cls]);
      expect(p.whereIs(p.spawns[0]!.pos)!.front, tell(p)).toBe(true);
      for (let i = 0; i < p.spawns.length; i++) for (let j = 0; j < i; j++) expect(p.spawns[i]!.pos.distanceTo(p.spawns[j]!.pos), tell(p)).toBeGreaterThan(0.8);
      expect(p.crates.length, tell(p)).toBeGreaterThanOrEqual(2);
      expect(p.cover.filter((c) => c.low).length, tell(p)).toBeGreaterThanOrEqual(p.cls === 'shuttle' ? 2 : 5);
      if (p.cls === 'gunship' || p.cls === 'capital' || (p.pirate && p.cls !== 'shuttle')) expect(p.crates.some((c) => c.kind === 'arms'), tell(p)).toBe(true);
    }
  });
  it('hides people who are behind something', () => {
    for (const p of all.filter((_, i) => i % 8 === 0)) for (const c of p.cover) {
      const h = p.solids.ray(c.pos.clone().setY(c.pos.y + 0.6), c.away, 1);
      if (c.low) expect(h, tell(p)).not.toBeNull();
    }
  });
  it('sees both ways or neither, and not through shut doors', () => {
    for (const p of all.filter((_, i) => i % 8 === 0)) {
      const eye = (i: number) => p.nodes[i % p.nodes.length]!.pos.clone().setY(p.nodes[i % p.nodes.length]!.pos.y + 1.5);
      for (const open of [1, 0.4, 0]) { doors(p, open); for (let i = 0; i < 300; i++) { const a = eye(i * 7), b = eye(i * 13 + 5); expect(p.solids.sight(a, b)).toBe(p.solids.sight(b, a)); } }
      for (const d of p.doors.filter((q) => !q.arch)) {
        const n = d.ax === 'x' ? new V(0.5, 0, 0) : new V(0, 0, 0.5), a = new V(d.x, d.y + 1.4, d.z).sub(n), b = new V(d.x, d.y + 1.4, d.z).add(n);
        doors(p, 0); expect(p.solids.sight(a, b)).toBe(false); expect(p.solids.ray(a, n.clone().normalize(), 5)!.d).toBeCloseTo(0.44, 2);
        doors(p, 1); expect(p.solids.sight(a, b)).toBe(true);
      }
    }
  });
  it('keeps shots aboard', () => {
    for (const p of all.filter((_, i) => i % 8 === 0)) { doors(p, 0); for (let i = 0; i < 400; i++) { const o = p.nodes[i % p.nodes.length]!.pos.clone(); o.y += 1.3; const h = p.solids.ray(o, new V(Math.sin(i * 1.7), Math.sin(i * 0.9) * 0.8, Math.cos(i * 1.7)).normalize(), 200); expect(h, tell(p)).not.toBeNull(); expect(h!.normal.length()).toBe(1); } }
  });
  it('answers three hundred questions in well under a millisecond', () => {
    const p = all.find((q) => q.cls === 'capital')!, eyes = p.nodes.map((n) => n.pos.clone().setY(n.pos.y + 1.5));
    let best = Infinity;
    for (let k = 0; k < 30; k++) { const t = performance.now(); for (let i = 0; i < 300; i++) p.solids.sight(eyes[(i * 7) % eyes.length]!, eyes[(i * 31 + k) % eyes.length]!); best = Math.min(best, performance.now() - t); }
    expect(best).toBeLessThan(2);
  });
});

describe('the deck round it', () => {
  it('still finds the shader lines it builds on', () => { for (const h of Object.values(HOOKS)) expect(kit).toContain(h); });
  const world = () => ({ scene: new THREE.Scene(), fx: new THREE.Scene(), camPos: new V() }) as unknown as World;
  it('behaves as a deck before it has been drawn', () => {
    for (const cls of CLASSES) for (const faction of [0, PIRATES]) {
      const w = world(), d = new PrizeDeck(w, { id: 'x', name: 'Test', cls, faction, seed: 5, hullRadius: 20, hullHalf: new V(6, 4, 17), guestRadius: 11, guestClearance: 2.4 });
      const p = d.airlock.pos;
      expect(d.floor(p.x, p.y, p.z)).toBe(0);
      expect(d.sheltered(p)).toBe(true);
      expect(d.whereIs(p)).toBe('airlock');
      expect(d.whereIs(d.docks[0]!.pos)).toBeNull();
      expect(d.docks[0]!.pos.x + 11).toBeLessThan(Math.min(-6, ...d.rooms.map((r) => r.at.x - r.half.x)));
      expect(d.clearance(d.docks[0]!.pos)).toBeGreaterThan(11);
      d.dispose();
      expect(w.scene.children).toHaveLength(0);
    }
  });
  it('opens doors for people and shuts them after', () => {
    const d = new PrizeDeck(world(), { id: 'x', name: 'Test', cls: 'gunship', faction: 1, seed: 9, hullRadius: 25, hullHalf: new V(13, 4, 24), guestRadius: 9, guestClearance: 2 });
    const q = d.doors.find((x) => !x.arch)!, who = new V(q.x, q.y, q.z);
    d.tick(0.5); expect(q.open).toBe(0);
    d.movers = [who]; for (let i = 0; i < 40; i++) d.tick(0.05); expect(q.open).toBe(1);
    d.movers = []; for (let i = 0; i < 80; i++) d.tick(0.05); expect(q.open).toBe(0);
    d.openCrate(0); expect(d.crates[0]!.open).toBe(true);
  });
});
