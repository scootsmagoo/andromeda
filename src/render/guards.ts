import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { hash32 } from '../core/rng';
import type { Drop, FightView, Firefight, Guard } from '../game/firefight';
import { FACTIONS } from '../universe/civ';
import { SMALL_ARM, type ArmId, type GuardRank } from '../universe/smallarms';
import { carry, seat, type Seat } from './android-hold';
import { ACT, Crowd, STATURE, type Walkers } from './crowd';
import type { LitUniforms } from './lit';
import { ArmRack, armModel, lyingArm, reloadCurve } from './sidearms';
import { Tracers } from './tracers';
import type { World } from './world';

/** A crew under arms, and everything that is fired at them: what a `Firefight` looks like. */

const PIRATES = 100;
interface Dress { cast: number; scale: number; cloth: Rgb; trim: Rgb }
const mul = (c: Rgb, k: number, add = 0): Rgb => [c[0] * k + add, c[1] * k + add, c[2] * k + add];
/** Uniforms: the hand in overalls, the marine in dark cloth with a painted helmet, the breaker built like a door, the captain in the good coat. */
export function dress(faction: number, rank: GuardRank, seed: number): Dress {
  const f = FACTIONS[faction], pick = hash32(seed, 3);
  if (!f) {
    // Pirates own no uniforms. They own black things, and things that were somebody else's.
    const rag: Rgb[] = [[0.2, 0.035, 0.03], [0.24, 0.15, 0.03], [0.05, 0.13, 0.12], [0.16, 0.05, 0.14], [0.22, 0.19, 0.14]], trim = rag[pick % rag.length]!, black: Rgb = [0.022, 0.02, 0.021];
    if (rank === 'hand') return { cast: [0, 1, 2, 1][pick % 4]!, scale: 1, cloth: pick & 16 ? mul(rag[(pick >>> 5) % rag.length]!, 0.55) : [0.07, 0.06, 0.05], trim };
    if (rank === 'guard') return { cast: pick & 1 ? 2 : 1, scale: 1.02, cloth: black, trim };
    return rank === 'heavy' ? { cast: 3, scale: 1.36, cloth: black, trim: [0.3, 0.05, 0.03] } : { cast: 0, scale: 1.05, cloth: black, trim: [0.42, 0.045, 0.03] };
  }
  const robot = f.style === 'crystal';
  if (rank === 'hand') return { cast: robot ? 5 : 1, scale: 1, cloth: mul(f.hull, 0.34, 0.01), trim: mul(f.hull, 0.95) };
  if (rank === 'guard') return { cast: robot ? 5 : 1, scale: 1.05, cloth: mul(f.trim, 0.3, 0.012), trim: mul(f.hull, 0.8) };
  if (rank === 'heavy') return { cast: 3, scale: 1.36, cloth: mul(f.trim, 0.42, 0.01), trim: mul(f.hull, 0.7) };
  return { cast: robot ? 5 : 0, scale: 1.05, cloth: mul(f.trim, 0.7, 0.01), trim: mul(f.light, 0.5) };
}

interface Body { d: Dress; size: number; lie: THREE.Vector3; fell: boolean; hit: number; struck: THREE.Vector3; force: number; act: Float32Array }
const TWO = (id: ArmId) => SMALL_ARM[id].hands === 2;

export interface FightSceneOptions { /** Colours; 100 or anything unknown is pirates. */ faction?: number; /** Light the bodies stand in: the arena's own, or `world.self`. */ lit?: LitUniforms; max?: number }

export class FightScene implements FightView {
  readonly tracers: Tracers;
  /** Bodies and guns, in the arena's axes, camera-relative. */
  readonly group = new THREE.Group();
  readonly crowd: Crowd;
  private rack: ArmRack;
  private walkers: Walkers;
  private bodies: Body[] = [];
  private shields: Rgb;
  private faction: number;

  constructor(private world: World, o: FightSceneOptions = {}) {
    const max = o.max ?? 14, lit = o.lit ?? world.self;
    this.faction = o.faction ?? PIRATES;
    const light = FACTIONS[this.faction]?.light ?? [1, 0.25, 0.12];
    this.shields = [lerp(light[0], 0.3, 0.45), lerp(light[1], 0.65, 0.45), lerp(light[2], 1, 0.45)];
    this.tracers = new Tracers(world, lit);
    this.crowd = new Crowd(world, lit, this.group, max);
    this.rack = new ArmRack(world, max * 2, lit);
    this.group.add(this.rack.group);
    world.scene.add(this.group);
    this.walkers = {
      count: 0, pos: new Float32Array(max * 3), dir: new Float32Array(max * 3), up: new Float32Array(max * 3), speed: new Float32Array(max), seed: new Uint32Array(max),
      scale: new Float32Array(max).fill(1), uniform: new Float32Array(max * 3), trim: new Float32Array(max * 3), cast: new Uint8Array(max), act: new Float32Array(max * ACT),
    };
  }

  // ---- things that happen
  flash(arm: ArmId, pos: THREE.Vector3, dir: THREE.Vector3, mine: boolean) { this.tracers.flash(arm, pos, dir, mine); }
  streak(arm: ArmId, from: THREE.Vector3, to: THREE.Vector3) { this.tracers.streak(arm, from, to); }
  arc(from: THREE.Vector3, to: THREE.Vector3, hit: boolean) { this.tracers.arc(from, to, hit); }
  spark(pos: THREE.Vector3, normal: THREE.Vector3, arm: ArmId) { this.tracers.spark(pos, normal, arm); }
  thud(pos: THREE.Vector3, dir: THREE.Vector3, arm: ArmId) { this.tracers.thud(pos, dir, arm); }
  blast(pos: THREE.Vector3, normal: THREE.Vector3) { this.tracers.blast(pos, normal); }
  casing(arm: ArmId, pos: THREE.Vector3, dir: THREE.Vector3) { this.tracers.casing(arm, pos, dir); }
  /** Claude's own shield is told of but not drawn: from inside it is the display's business. */
  ripple(who: Guard | null, dir: THREE.Vector3, broke: boolean) {
    const b = who && this.bodies[who.id];
    if (!who || !b) return;
    b.hit = 0;
    b.force = 1;
    b.struck.copy(dir);
    if (broke) this.tracers.shatter(a.copy(who.pos).setY(who.pos.y + 1), this.shields);
  }

  private meet(g: Guard): Body {
    const d = dress(this.faction, g.rank, g.seed);
    // Hands with a pistol tucked in, marines with theirs out: see Firefight for when they are drawn.
    return { d, size: d.scale, lie: new THREE.Vector3(), fell: false, hit: 9, struck: new THREE.Vector3(0, 0, 1), force: 0, act: new Float32Array(ACT) };
  }

  update(dt: number, time: number, f: Firefight, cam: THREE.Vector3) {
    for (const g of [this.group, this.tracers.fx, this.tracers.solid]) {
      g.position.copy(f.frame.pos).sub(cam);
      g.quaternion.copy(f.frame.quat);
      g.updateMatrixWorld();
    }
    this.tracers.floor = (x, y, z) => f.arena.floor(x, y, z);
    const D = this.walkers, n = Math.min(f.guards.length, D.speed.length);
    this.rack.begin();
    for (let i = 0; i < n; i++) this.pose(f, f.guards[i]!, (this.bodies[i] ??= this.meet(f.guards[i]!)), i, dt, time);
    D.count = n;
    f.drops.forEach((d) => this.drop(d));
    this.rack.end();
    this.crowd.update(dt, time, D, f.toLocal(cam, v));
    for (const b of f.bolts) this.tracers.bolt(b.arm, b.pos, b.dir, !!b.by);
    this.tracers.update(dt, time);
  }

  private pose(f: Firefight, g: Guard, B: Body, i: number, dt: number, time: number) {
    const D = this.walkers, L = g.look, S = STATURE[B.d.cast]!, k = B.size * this.crowd.sizeOf(i, g.seed, B.d.cast), A = B.act, two = TWO(g.arm);
    const breath = Math.sin(time * 1.6 + g.id * 2), speed = Math.hypot(g.vel.x, g.vel.z);
    const drop = S.legL * 0.46 * L.crouch + 0.012;
    // The trunk: side on when aiming, thrown by hits, curled behind cover.
    const lean = lerp(0.03, two ? 0.12 : 0.05, L.aim) + 0.42 * L.crouch * (1 - 0.35 * L.aim) - 0.4 * L.flinch * L.fz - 0.06 * L.kick * L.aim - L.pitch * 0.25 * L.aim;
    const twist = -(two ? 0.5 : 0.14) * L.aim - 0.5 * L.flinch * L.fx;
    const drawn = g.armed ? L.drawn : 0, down = smoothstep(0, 0.45, L.fall);
    // Where the shoulders have got to, against the android's that `carry` knows.
    const rise = S.shY - S.hipY, sy = (S.hipY + rise * Math.cos(lean) - drop) * k, sz = -rise * Math.sin(lean) * k;
    const at = armModel(g.arm).points;
    carry({ id: g.arm, at, yaw: 0, pitch: L.pitch, aim: L.aim, hip: 0, run: smoothstep(2.4, 4, speed), kick: L.kick * SMALL_ARM[g.arm].kick * 0.9, reload: L.reload, swing: Math.sin(time * 9 + g.id), beat: Math.cos(time * 18 + g.id), breath }, gun);
    gun.pos.y += (sy - 1.4) * lerp(0.9, 1, L.aim);
    gun.pos.z += sz;
    gun.pos.x -= 0.4 * L.flinch * L.fx * 0.3;
    const t = reloadCurve(L.reload);
    // Palms, in the body's own units.
    a.set(0.012, -0.012, 0.018).applyQuaternion(gun.quat).add(gun.pos).divideScalar(k);
    b.copy(at.fore).addScaledVector(at.palm, -0.025).lerp(c.copy(at.mag), Math.max(t.mag, t.belt)).applyQuaternion(gun.quat).add(gun.pos).lerp(c.set(-0.17, sy - 0.42, -0.1), t.belt).divideScalar(k);
    let wr = drawn, wl = drawn * (two || L.reload > 0 ? 1 : L.aim);
    if (L.hands > 0.001) {
      // Up, and slightly shaking.
      const h = smoothstep(0, 1, L.hands), up = S.shY - drop + S.upper * 0.95 + 0.008 * Math.sin(time * 13 + g.id);
      a.lerp(c.set(S.shX + 0.17, up, -0.13), h);
      b.lerp(c.set(-S.shX - 0.17, up + 0.03, -0.12), h);
      wr = Math.max(wr, h);
      wl = Math.max(wl, h);
    }
    if (down > 0) {
      // Arms go where they fall.
      const s = g.id % 2 ? 1 : -1;
      a.lerp(c.set(S.shX + 0.3, S.shY - 0.1 + 0.3 * s, 0.05), down);
      b.lerp(c.set(-S.shX - 0.34, S.shY - 0.12 - 0.26 * s, 0.05), down);
      wr = Math.max(wr, down);
      wl = Math.max(wl, down);
    }
    const buckle = Math.sin(Math.PI * smoothstep(0, 0.75, L.fall)) * 0.85 + 0.12 * smoothstep(0.6, 1, L.fall);
    A.set([a.x, a.y, a.z, wr, b.x, b.y, b.z, wl, Math.max(L.crouch * (1 - down), buckle), lean * (1 - smoothstep(0.5, 1, L.fall)) + 0.5 * buckle * L.fz * (L.fall > 0 ? -1 : 0), twist * (1 - down), smoothstep(0, 0.3, L.fall)]);

    // The whole of them: upright, or on the way to the floor.
    const pos = v.copy(g.pos), up = u.set(0, 1, 0);
    if (L.fall > 0) {
      const back = L.fz > 0 ? 1 : -1, tip = w.copy(g.face).multiplyScalar(-back);
      if (!B.fell) {
        // Lying takes room. Find out how much of it the walls want back.
        B.fell = true;
        for (const e of [0.95, -0.95]) { a.copy(g.pos).addScaledVector(tip, e).setY(g.pos.y + 0.3); f.arena.collide(b.copy(a), 0.2); B.lie.add(b.sub(a).setY(0)); }
      }
      // Knees first, then over, and one small bounce.
      const x = saturate((L.fall - 0.16) / 0.62), fell = x * x * (1 + 0.04 * Math.sin(Math.PI * saturate((L.fall - 0.78) / 0.22)) * -1), ang = fell * (Math.PI / 2 - 0.03);
      up.multiplyScalar(Math.cos(ang)).addScaledVector(tip, Math.sin(ang)).normalize();
      pos.addScaledVector(tip, -S.tall * 0.5 * k * Math.sin(ang)).addScaledVector(B.lie, smoothstep(0, 1, L.fall));
      pos.y += Math.sin(ang) * (back > 0 ? 0.115 : 0.125) * k + 0.03 * Math.sin(Math.PI * saturate((L.fall - 0.78) / 0.22));
      // Feet stay on the floor while the knees give.
    }
    pos.toArray(D.pos, i * 3);
    up.toArray(D.up, i * 3);
    (L.fall > 0 ? w.copy(g.face).addScaledVector(up, -g.face.dot(up)).normalize() : g.face).toArray(D.dir, i * 3);
    // Backwards is a walk too; the stride only knows how fast.
    D.speed[i] = L.fall > 0 || speed < 0.12 ? 0 : speed;
    D.seed[i] = g.seed;
    D.scale![i] = B.size;
    D.cast![i] = B.d.cast;
    D.uniform!.set(B.d.cloth, i * 3);
    D.trim!.set(B.d.trim, i * 3);
    D.act!.set(A, i * ACT);

    body.setFromRotationMatrix(m4.makeBasis(a.set(-g.face.z, 0, g.face.x), b.set(0, 1, 0), c.copy(g.face).negate()));
    if (drawn > 0.35) this.rack.add(g.arm, m4.compose(a.copy(gun.pos).applyQuaternion(body).add(g.pos), q.copy(body).multiply(gun.quat), one.setScalar(smoothstep(0.35, 0.6, drawn))));

    // The bubble: barely there until something hits it.
    B.hit += dt;
    B.force *= 1 - damp(1.6, dt);
    const idle = g.shield > 0 && g.state !== 'calm' && L.fall === 0 ? 0.028 + 0.012 * breath : 0;
    if (idle > 0 || B.hit < 1.1) this.tracers.shell(a.copy(g.pos).setY(g.pos.y + S.tall * k * lerp(0.5, 0.33, L.crouch)), B.struck, B.hit, B.hit < 1.1 ? B.force * (1 - B.hit / 1.1) * 1.4 : 0, idle, 0.62 * Math.max(1, k * (B.d.cast === 3 ? 1.12 : 1)), this.shields);
  }

  private drop(d: Drop) {
    if (d.taken) return;
    const t = saturate(d.age / 0.5);
    lyingArm(d.arm, d.pos, d.yaw, m4);
    if (t < 1) {
      m4.decompose(a, q, one);
      a.x = lerp(d.from.x, a.x, t);
      a.z = lerp(d.from.z, a.z, t);
      a.y = lerp(d.from.y, a.y, t * t);
      q.multiply(q2.setFromAxisAngle(b.set(0.3, 1, 0.2).normalize(), (1 - t) * 3.6));
      m4.compose(a, q, one);
    }
    this.rack.add(d.arm, m4, clamp((d.age - 0.6) * 2, 0, 1));
  }

  dispose() {
    this.crowd.dispose();
    this.rack.dispose();
    this.tracers.dispose();
    this.world.scene.remove(this.group);
  }
}

const gun: Seat = seat(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), one = new THREE.Vector3();
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), body = new THREE.Quaternion(), m4 = new THREE.Matrix4();
