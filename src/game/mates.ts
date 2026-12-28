import * as THREE from 'three';
import { smoothstep, type Rgb } from '../core/math';
import { ACT, Crowd, STATURE, type Walkers } from '../render/crowd';
import type { World } from '../render/world';
import type { Footing } from './footing';
import { Troupe } from './mates-walk';

/** What somebody looks like: `cast`, `cloth` and `trim` as in `Walkers`. The seed is their face. */
export interface MateLook { cast: number; scale: number; cloth: Rgb; trim: Rgb; seed: number }
export interface Mate { id: string; name: string; look: MateLook }

/** The player's own crew on foot: standing where they were asked to, or tagging along. The walking itself is in `Troupe`. */
export class Mates {
  /** Not drawn, nor moved, by us: somebody else has them. */
  readonly hidden = new Set<string>();
  private walk: Troupe;
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private crowd: Crowd;
  private data: Walkers;
  private anchor = V();

  constructor(world: World, private on: Footing, private mates: readonly Mate[]) {
    const n = mates.length;
    this.walk = new Troupe(on, mates.map((m) => m.id), this.hidden);
    this.parent = on.body ? on.body.group : world.scene;
    this.parent.add(this.group);
    this.crowd = new Crowd(world, on.body ? on.body.lit : world.self, this.group, Math.max(1, n));
    const D: Walkers = this.data = {
      count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n),
      scale: new Float32Array(n), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT),
    };
    mates.forEach(({ look }, i) => {
      D.seed[i] = look.seed;
      D.cast![i] = look.cast;
      D.uniform!.set(look.cloth, i * 3);
      D.trim!.set(look.trim, i * 3);
    });
  }

  /** Walks with the player from now on. */
  follow(id: string) { this.walk.follow(id); }
  /** Stands there, walking over if it is near. `sit` wants a seat about knee high, with `pos` on the floor under it. */
  post(id: string, at: { pos: THREE.Vector3; face: THREE.Vector3; sit?: boolean }) { this.walk.post(id, at.pos, at.face, at.sit); }
  /** In a seat of something that moves, `pos` being the floor under it: kept there by whoever is driving, once a frame, until told null. */
  ride(id: string, at: { pos: THREE.Vector3; face: THREE.Vector3; up: THREE.Vector3 } | null) { if (at) this.aboard.set(id, at); else this.aboard.delete(id); }
  private aboard = new Map<string, { pos: THREE.Vector3; face: THREE.Vector3; up: THREE.Vector3 }>();
  /** Puts somebody somewhere at once. */
  place(id: string, pos: THREE.Vector3, face?: THREE.Vector3) { this.walk.place(id, pos, face); }
  /** Everything but the camera is in the footing's axes. `facing` is where the player looks. */
  update(dt: number, time: number, player: THREE.Vector3, facing: THREE.Vector3, camWorld: THREE.Vector3) {
    const D = this.data, on = this.on, W = this.walk;
    W.update(dt, player, facing, on.toLocal(camWorld, cam));
    if (player.distanceToSquared(this.anchor) > 300 * 300) this.anchor.copy(player);
    W.souls.forEach((s, i) => {
      const seat = this.aboard.get(s.id); if (seat) { s.pos.copy(seat.pos); s.face.copy(seat.face); s.live = true; s.sit = 1; s.speed = s.gait = 0; }
      const look = this.mates[i]!.look, shown = s.live && !this.hidden.has(s.id), S = STATURE[look.cast]!;
      D.scale![i] = shown ? look.scale : 0;
      // Far enough under to be nobody's business.
      tmp.copy(s.pos).sub(this.anchor).toArray(D.pos, i * 3);
      s.face.toArray(D.dir, i * 3);
      (seat ? up.copy(seat.up) : on.up(s.pos, up)).toArray(D.up, i * 3);
      D.speed[i] = shown ? s.gait : 0;
      // Hands on knees, back nearly straight.
      const e = s.sit, knee = Math.min(0.56, S.hipY * 0.7);
      D.act!.set(e > 0 ? [S.shX * 0.8, knee, -0.34, e, -S.shX * 0.8, knee, -0.34, e, 2 + e, 0.06 * e, 0, 0] : NONE, i * ACT);
    });
    const G = this.group, b = on.body;
    if (b) G.position.copy(this.anchor);
    else {
      G.quaternion.copy(on.quat);
      G.position.copy(this.anchor).applyQuaternion(on.quat).add(on.pos).sub(camWorld);
    }
    G.updateMatrixWorld();
    // The same light everybody else stands in: see People.
    const night = b ? 1 - smoothstep(-0.08, 0.12, up.copy(camWorld).sub(b.pos).normalize().dot(b.sunDir)) : 0;
    this.crowd.ambient.setRGB(0.42, 0.33, 0.23).multiplyScalar(b ? night * (b.terrain?.cityAt(...on.up(player, tmp).toArray(), 1.1) ? 1 : 0.12) : 0.8);
    this.crowd.update(dt, time, D, cam.sub(this.anchor));
  }

  /** Whoever is close enough to talk to. */
  nearest(player: THREE.Vector3, reach: number): { id: string; pos: THREE.Vector3 } | null {
    let best: { id: string; pos: THREE.Vector3 } | null = null, bd = reach;
    for (const s of this.walk.souls) {
      const d = s.pos.distanceTo(player);
      if (s.live && d < bd && !this.hidden.has(s.id)) { bd = d; best = s; }
    }
    return best && { id: best.id, pos: best.pos.clone() };
  }
  where(id: string): { pos: THREE.Vector3; face: THREE.Vector3 } | null {
    const s = this.walk.souls.find((q) => q.id === id);
    return s?.live ? { pos: s.pos.clone(), face: s.face.clone() } : null;
  }
  /** Just above everybody's head, system space. */
  heads(): { id: string; name: string; pos: THREE.Vector3 }[] {
    const out: { id: string; name: string; pos: THREE.Vector3 }[] = [];
    this.walk.souls.forEach((s, i) => {
      if (!s.live || this.hidden.has(s.id)) return;
      const { name, look } = this.mates[i]!, tall = STATURE[look.cast]!.tall * look.scale * this.crowd.sizeOf(i, look.seed, look.cast) - 0.42 * s.sit;
      out.push({ id: s.id, name, pos: this.on.up(s.pos, V()).multiplyScalar(tall + 0.22).add(s.pos).applyQuaternion(this.on.quat).add(this.on.pos) });
    });
    return out;
  }

  dispose() {
    this.crowd.dispose();
    this.parent.remove(this.group);
  }
}
const V = () => new THREE.Vector3();
const tmp = V(), cam = V(), up = V(), NONE = new Array<number>(ACT).fill(0);
