import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HomeDeck, hasCabin } from '../src/render/home';
import { FINDS_MAX } from '../src/render/home-fit';
import { SEAMS } from '../src/render/home-look';
import { homePlan, settleIn, type Home, type HomeId } from '../src/render/home-plan';
import { PIRATES, type ShipClass } from '../src/render/hulls';
import { DRAW } from '../src/render/prize-fit';
import { Plan, type Piece } from '../src/render/prize-plan';
import kit from '../src/render/stationkit.ts?raw';
import type { World } from '../src/render/world';
import { prizeId, type ShipId } from '../src/universe/arms';

const V = THREE.Vector3, MINE: HomeId[] = ['wayfarer', 'corsair', 'bulwark', 'drayhorse', 'palatine'], CLASSES: ShipClass[] = ['shuttle', 'courier', 'gunship', 'freighter', 'hauler', 'barge', 'capital'];
const shape = (p: Piece) => [p.t, p.x, p.y, p.z, p.q, p.w, p.d, p.h, p.s].join();
interface Place { tell: string; plan: Plan; home: Home }
const own: Place[] = MINE.flatMap((id) => [1, 77].map((s) => ({ tell: `${id} ${s}`, ...homePlan(id, s) })));
const taken: Place[] = CLASSES.flatMap((c) => Array.from({ length: 12 }, (_, i) => { const s = i * 7919 + 13, plan = new Plan(c, i % 3 === 0, s); return { tell: `${c} ${s}`, plan, home: settleIn(plan, s) }; }));
const all = [...own, ...taken];
for (const { plan } of all) for (const d of plan.doors) { d.open = 1; plan.slide(d); }

describe('the inside of your own ship', () => {
  it('is there unless there is no room to stand', () => {
    for (const id of MINE) expect(hasCabin(id), id).toBe(true);
    expect(hasCabin('needle')).toBe(false);
    expect(hasCabin(prizeId('interceptor', 0, 1, 't'))).toBe(false);
    for (const c of CLASSES) expect(hasCabin(prizeId(c, 0, 1, 't')), c).toBe(true);
  });
  it('fits everything that was drawn', () => { for (const { tell, home } of own) expect(home.missed, tell).toEqual([]); });
  it('knows how to draw every piece', () => { for (const { tell, plan } of all) for (const p of plan.pieces) expect(DRAW[p.t] ?? (p.t === 'stow' || p.t.startsWith('crate-')), `${tell} ${p.t}`).toBeTruthy(); });
  it('keeps the same rooms whatever the seed', () => { for (const id of MINE) { const [a, b] = [1, 2].map((s) => homePlan(id, s).plan.pieces.map((p) => [p.t, p.x, p.z].join())); expect(a).toEqual(b); } });

  it('can be walked, with a full hold, from airlock to seat to every post', () => {
    const at = new V(), was = new V();
    for (const { tell, plan: p, home } of all) {
      const from = p.steps(p.nearest(p.airlock.pos));
      for (const [what, pos] of [['airlock', p.airlock.pos], ['seat', p.seat.pos], ...home.posts.map((q) => [`post ${q.kind}`, q.pos])] as [string, THREE.Vector3][]) {
        const n = `${tell} ${what} ${pos.toArray().map((v) => v.toFixed(2))}`, i = p.nearest(pos);
        expect(i, n).toBeGreaterThanOrEqual(0);
        expect(from[i], n).toBeLessThan(Infinity);
        expect(Math.abs(p.solids.floor(pos.x, pos.y + 0.05, pos.z)! - pos.y), n).toBeLessThan(0.02);
        // Clear of furniture, and headroom with it: `collide` counts anything lower than a head.
        p.solids.collide(at.copy(pos), 0.4);
        expect(at.distanceTo(pos), n).toBeLessThan(1e-6);
      }
      for (const n of p.nodes) for (const j of n.to) {
        const m = p.nodes[j]!, k = Math.ceil(n.pos.distanceTo(m.pos) / 0.2);
        let y = n.pos.y;
        for (let q = 0; q <= k; q++) {
          at.lerpVectors(n.pos, m.pos, q / k).setY(y);
          const f = p.solids.floor(at.x, at.y, at.z);
          if (f === null) throw new Error(`${tell}: nothing underfoot at ${at.toArray()}`);
          at.y = y = f;
          p.solids.collide(was.copy(at), 0.4);
          if (was.distanceTo(at) > 1e-6) throw new Error(`${tell}: something in the way at ${at.toArray()}`);
        }
      }
    }
  });
  it('has work for six, in several rooms, each with elbow room', () => {
    for (const { tell, plan, home } of all) {
      expect(home.posts.length, tell).toBeGreaterThanOrEqual(6);
      expect(new Set(home.posts.map((q) => plan.whereIs(q.pos)!.name)).size, tell).toBeGreaterThanOrEqual(3);
      home.posts.forEach((a, i) => { expect(a.face.length(), tell).toBeCloseTo(1, 5); home.posts.slice(0, i).forEach((b) => expect(a.pos.distanceTo(b.pos), `${tell} ${a.kind} ${b.kind}`).toBeGreaterThan(0.79)); });
    }
  });
  it('stands nothing inside anything else', () => {
    const e = 0.02;
    for (const { tell, plan: p } of all) {
      const own = new Set(p.pieces.flatMap((q) => q.solids)), walls = p.solids.all.filter((s) => !own.has(s) && !s.leaf && !s.off);
      p.pieces.forEach((a, i) => { for (const s of a.solids) {
        const hit = (o: typeof s) => s.x0 < o.x1 - e && s.x1 > o.x0 + e && s.y0 < o.y1 - e && s.y1 > o.y0 + e && s.z0 < o.z1 - e && s.z1 > o.z0 + e;
        for (const b of p.pieces.slice(0, i)) if (b.solids.some(hit) && !(a.must && b.must)) throw new Error(`${tell}: ${a.t} in ${b.t}, ${a.room.name} ${a.x}, ${a.z}`);
        if (tell.match(/^(way|cor|bul|dray|pal)/) && walls.some(hit)) throw new Error(`${tell}: ${a.t} in a wall, ${a.room.name} ${a.x}, ${a.z}`);
      } });
    }
  });
  it('has no way out but the airlock', () => {
    for (const { tell, plan: p } of all) for (let i = 0; i < 600; i++) {
      const o = p.nodes[i % p.nodes.length]!.pos.clone(); o.y += 1.3;
      expect(p.solids.ray(o, new V(Math.sin(i * 1.7), Math.sin(i * 0.9) * 0.8, Math.cos(i * 1.7)).normalize(), 200), tell).not.toBeNull();
    }
  });
  it('leaves a captured ship laid out as it was', () => {
    for (const c of CLASSES) for (const s of [13, 7932]) {
      const was = new Plan(c, false, s), now = new Plan(c, false, s); settleIn(now, s);
      expect(now.rooms).toEqual(was.rooms);
      expect(now.pieces.slice(0, was.pieces.length).map(shape), c).toEqual(was.pieces.map(shape));
      expect(now.nodes.map((n) => n.pos.toArray())).toEqual(was.nodes.map((n) => n.pos.toArray()));
    }
  });
  it('has a shelf and somewhere for cargo everywhere', () => { for (const { tell, home } of all) { expect(home.shelf, tell).not.toBeNull(); expect(home.stow.length, tell).toBeGreaterThanOrEqual(2); } });
});

describe('the deck round it', () => {
  const world = () => ({ scene: new THREE.Scene(), fx: new THREE.Scene(), camPos: new V() }) as unknown as World;
  const make = (model: ShipId, w = world()) => new HomeDeck(w, { model, name: 'Kettle', seed: 5, hullRadius: 12, hullHalf: new V(5, 3, 9) });
  const IDS: ShipId[] = [...MINE, ...CLASSES.flatMap((c) => [prizeId(c, 1, 2, 't'), prizeId(c, PIRATES, 0, 't')])];
  it('still finds the shader lines it builds on', () => { for (const h of Object.values(SEAMS)) expect(kit).toContain(h); });
  it('is peaceful, answers before it is drawn, and clears up after itself', () => {
    for (const id of IDS) {
      const w = world(), d = make(id, w), a = d.airlock.pos;
      expect([d.crates.length, d.spawns.length], id).toEqual([0, 0]);
      expect([d.alarm, d.power], id).toEqual([false, 1]);
      expect(Math.abs(d.floor(a.x, a.y, a.z)! - a.y), id).toBeLessThan(0.02);
      expect(d.whereIs(a), id).toBe('airlock');
      expect(d.posts.length, id).toBeGreaterThanOrEqual(6);
      expect(d.deck.posts).toBeUndefined();
      expect('posts' in d.deck).toBe(false);
      expect(d.deck.floor(a.x, a.y, a.z)).toBe(d.floor(a.x, a.y, a.z));
      expect(d.rooms.some((r) => Math.abs(d.seat.pos.x - r.at.x) <= r.half.x && Math.abs(d.seat.pos.z - r.at.z) <= r.half.z), id).toBe(true);
      d.dispose();
      expect(w.scene.children, id).toHaveLength(0);
    }
    expect(() => make('needle')).toThrow();
  });
  it('takes cargo aboard a box at a time, and never blocks the way', () => {
    for (const id of IDS) {
      const d = make(id), solid = () => (d as unknown as { home: Home }).home.stow.filter((p) => p.solids.some((s) => !s.off)).length;
      expect(solid(), id).toBe(0);
      d.cargo = 0.001; expect(solid(), id).toBe(1);
      let last = 0;
      for (const v of [0.25, 0.5, 0.75, 1]) { d.cargo = v; expect(solid(), id).toBeGreaterThanOrEqual(last); last = solid(); }
      expect(last, id).toBe(d.capacity);
      d.cargo = 0; expect(solid(), id).toBe(0);
      d.cargo = NaN; expect(d.cargo).toBe(0);
      d.trophies = 99; expect(d.trophies).toBe(FINDS_MAX);
    }
  });
});
