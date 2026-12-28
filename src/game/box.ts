import * as THREE from 'three';
import { damp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { LitUniforms } from '../render/lit';
import { BOX, itemGeo, thingGeo, thingMat, type BoxKind } from '../render/things';
import type { Table } from '../universe/items';
import type { World } from '../render/world';
import type { Act, Ctx } from './field';
import type { Quarry, Target } from './munitions';

/**
 * A box with a lid, and something in it. For ruins, caves, camps, wrecks and anybody else with something to put away:
 *
 *     // out of doors: `group` is a child of `body.group` lying as `seat` does; points are in metres of that group
 *     this.box = new Crate(c.world, body.lit, this.group, { at: [3, 0, -2], turn: 1.2, seed: site.seed + 1, tier: site.tier, locked: true, open: c.has(site, 'box1'), done: () => c.done(site, 'box1') });
 *     // in a room: `deck.group`, and `world.self` for the light
 *
 * Then pass things on: `update(dt, c)`; `acts(map)` into your own list of acts; `collide(p, r)` from yours; `quarry` with your
 * targets, so that it can be shot open. All of those talk in the group's own metres unless given `map`, which turns a point of
 * the group into the axes the player walks in: `(p, out) => seat.global(p.x, p.y, p.z, out)`; for a room there is nothing to turn.
 * E opens it; a locked one takes the ring in lockring.ts, one `bomb`, or enough shooting. Whichever way, the loot comes out of
 * the lid, goes to the player, and `done` is called once.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Map3 = (p: V3, out: V3) => V3;
export interface BoxOpts {
  at: readonly [number, number, number]; turn?: number; seed: number; tier?: 1 | 2 | 3; table?: Table;
  locked?: boolean; /** Found open, and empty. */ open?: boolean;
  name?: string; /** Said over the loot. */ title?: string;
  /** Leans it over, if it fell: radians about its own x and z. */ tilt?: readonly [number, number];
  done?(): void; /** Instead of rolling loot: hands it over and says so. */ give?(c: Ctx): void;
}
const same: Map3 = (p, out) => out.copy(p);
const TITLE: Record<BoxKind, string> = { crate: 'Crate', chest: 'Chest', locker: 'Locker', toolbox: 'Tool box', cask: 'Cold case' };
export class Box {
  readonly group = new THREE.Group();
  readonly shape;
  open: boolean; locked: boolean; name: string;
  private hinge = new THREE.Group(); private swing = 0; private want = 0; private hp = 40; private c: Ctx | null = null; private map: Map3 = same; private asked = false;
  private mid = V(); private key = {};
  constructor(world: World, lit: LitUniforms, parent: THREE.Object3D, readonly kind: BoxKind, readonly o: BoxOpts) {
    const s = this.shape = BOX[kind], look = o.seed & 3, M = thingMat(world, lit).mat, rng = () => new Rng(hash32(look, kind.length, 0xb0c5));
    this.open = !!o.open; this.locked = !!o.locked && !o.open; this.name = o.name ?? TITLE[kind];
    const part = (n: string, draw: Parameters<typeof thingGeo>[1]) => { const m = new THREE.Mesh(thingGeo(`box:${kind}:${look}:${n}`, draw), M); m.castShadow = m.receiveShadow = true; return m; };
    this.group.add(part('body', (k) => s.body(k, rng())), this.hinge);
    this.hinge.position.set(...s.hinge);
    this.shut = part('lid', (k) => s.lid(k, rng(), false)); this.bar = part('lock', (k) => s.lid(k, rng(), true));
    for (const m of [this.shut, this.bar]) { m.position.set(-s.hinge[0], -s.hinge[1], -s.hinge[2]); this.hinge.add(m); }
    this.group.position.set(...o.at); this.group.rotation.set(o.tilt?.[0] ?? 0, o.turn ?? 0, o.tilt?.[1] ?? 0, 'YXZ');
    if (this.open) this.swing = this.want = s.swing;
    parent.add(this.group); this.set();
  }
  private shut: THREE.Mesh; private bar: THREE.Mesh;
  private set() { if (this.shape.axis === 'x') this.hinge.rotation.x = this.swing; else this.hinge.rotation.y = this.swing; this.shut.visible = !this.locked; this.bar.visible = this.locked; this.mid.set(0, this.shape.h * 0.5, 0).applyEuler(this.group.rotation).add(this.group.position); }
  /** A point of the box in the axes of its group's parent. */
  private out(x: number, y: number, z: number) { return V(x, y, z).applyQuaternion(this.group.quaternion).add(this.group.position); }

  update(dt: number, c: Ctx) {
    this.c = c;
    if (Math.abs(this.want - this.swing) > 1e-3) { this.swing += (this.want - this.swing) * damp(7, dt); this.set(); }
  }
  acts(map: Map3 = same): Act[] {
    this.map = map;
    if (this.open || this.asked) return [];
    const pos = map(this.mid, V()), up = this.kind === 'locker' ? 2.3 : 1.9;
    return [{ key: `box${this.o.seed}`, pos, reach: up, label: this.locked ? `Pick the lock: ${this.name.toLowerCase()}` : `Open the ${this.name.toLowerCase()}`, do: () => this.use() }];
  }
  private use() {
    const c = this.c;
    if (!c) return;
    if (!this.locked) return this.lift(false);
    c.touch.pick({ name: this.name, seed: this.o.seed, hard: this.o.tier ?? 1, pos: this.map(this.mid, V()), won: () => this.lift(false), blown: () => this.blowUp() });
  }
  /** Sets a charge off on it, from three steps away if there is any sense in the player. */
  private blowUp() { const c = this.c!; this.asked = true; c.touch.charge(this.map(this.out(0, this.shape.h * 0.6, this.shape.d * 0.5 + 0.08), V()), () => { this.asked = false; this.lift(true); }); }
  /** Open, however that came about. */
  lift(hard: boolean) {
    const c = this.c;
    if (this.open || !c) return;
    this.open = true; this.locked = false; this.want = this.shape.swing * (hard ? 1.35 : 1); if (hard) this.swing = this.want * 0.5; this.set();
    c.audio.lid(hard ? 1 : 0.4, this.kind === 'toolbox');
    this.o.done?.();
    if (this.o.give) return this.o.give(c);
    const l = c.loot({ seed: this.o.seed, tier: this.o.tier ?? 1 }, this.o.table ?? 'crate', 77, this.o.title ?? this.name);
    const m = this.shape.mouth, from = this.map(this.out(...m), V()), way = this.map(this.out(m[0], m[1] + 1, m[2] + (this.kind === 'locker' ? 1.5 : 0.35)), V()).sub(from).normalize();
    c.touch.pop(l, from, way);
  }
  collide(p: V3, r: number) {
    // Its own metres, turned but not tilted: a fallen crate is still about a crate wide.
    const s = this.shape, g = this.group, t = g.rotation.y, C = Math.cos(t), S = Math.sin(t), dx = p.x - g.position.x, dz = p.z - g.position.z;
    if (Math.abs(dx) > 2 || Math.abs(dz) > 2 || p.y > g.position.y + s.h - 0.1 || p.y < g.position.y - 2) return;
    const x = dx * C - dz * S, z = dx * S + dz * C, hx = s.w / 2 + r, hz = s.d / 2 + r;
    if (Math.abs(x) >= hx || Math.abs(z) >= hz) return;
    let nx = x, nz = z;
    if (hx - Math.abs(x) < hz - Math.abs(z)) nx = Math.sign(x || 1) * hx; else nz = Math.sign(z || 1) * hz;
    p.x = g.position.x + nx * C + nz * S; p.z = g.position.z - nx * S + nz * C;
  }
  private target(map: Map3): Target { const self = this; return { key: this.key, mid: map(this.mid, V()), r: Math.max(this.shape.w, this.shape.h) * 0.55, get dead() { return self.open; }, blow: (b) => { if (self.open || b.how === 'pull' || b.how === 'cold' || b.how === 'lift') return; self.hp -= b.damage * (b.how === 'blast' ? 2 : 1); if (self.hp <= 0 || (!self.locked && b.damage > 4)) self.lift(true); else self.c?.audio.lid(0.15, true); } }; }
  /** What weapons see of it, in the same axes `map` gives. */
  readonly quarry: Quarry = {
    line: (from, dir, max) => { if (this.open) return null; const t = this.target(this.map), d = V().copy(t.mid).sub(from), k = d.dot(dir), off = d.lengthSq() - k * k, r = t.r * 0.8; return k > 0 && k < max && off < r * r ? { d: Math.max(0.1, k - r * 0.6), head: false, t } : null; },
    near: (at, r, out) => { if (this.open) return; const t = this.target(this.map); if (t.mid.distanceTo(at) < r + t.r) out.push(t); },
  };
  dispose() { this.group.removeFromParent(); }
}
const as = (kind: BoxKind) => class extends Box { constructor(world: World, lit: LitUniforms, parent: THREE.Object3D, o: BoxOpts) { super(world, lit, parent, kind, o); } };
/** Waist high at most, and square: supplies. */ export const Crate = as('crate');
/** Older than the crates, with better taste. */ export const Chest = as('chest');
/** Stands up, and opens towards you. */ export const Locker = as('locker');
export const Toolbox = as('toolbox'); export const ColdCase = as('cask');
export { itemGeo };
