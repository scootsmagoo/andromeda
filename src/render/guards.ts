import { napNow, sizeNow } from '../game/strange/spell';
import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { hash32 } from '../core/rng';
import { RAG, Rag, type Ragdoll } from '../game/ragdoll';
import type { Comrade, Drop, FightView, Firefight, Guard } from '../game/firefight';
import { FACTIONS } from '../universe/civ';
import { SMALL_ARM, type ArmId, type GuardRank } from '../universe/smallarms';
import { carry, seat, type Seat } from './android-hold';
import { PEOPLES, PEOPLE_IDS, kinCast } from '../universe/peoples';
import { ACT, Crowd, STATURE, type Walkers } from './crowd';
import type { LitUniforms } from './lit';
import { ArmRack, armModel, lyingArm, reloadCurve } from './sidearms';
import { Gore } from './gore';
import type { Limb } from '../game/gore';
import { Tracers } from './tracers';
import type { World } from './world';

/** A crew under arms, and everything that is fired at them: what a `Firefight` looks like. */

const PIRATES = 100;
export interface Dress { cast: number; scale: number; cloth: Rgb; trim: Rgb; /** See hats.ts, from 1. */ hat?: number }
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

/** Claude's friends, if nobody has said what they wear: their own clothes, more or less. */
function casual(seed: number): Dress {
  const own: Rgb[] = [[0.05, 0.11, 0.17], [0.2, 0.09, 0.035], [0.06, 0.13, 0.075], [0.17, 0.13, 0.05]], cloth = own[hash32(seed, 5) % own.length]!;
  return { cast: hash32(seed, 3) % 3, scale: 1, cloth, trim: mul(cloth, 1.3, 0.14) };
}
/** Slots kept for them beyond whatever was asked for, and the colour of their shields. */
const FRIENDS = 6, KIND: Rgb = [0.3, 0.85, 1];

interface Body { d: Dress; size: number; hit: number; struck: THREE.Vector3; force: number; act: Float32Array; slot: number;
  /** Springs: the trunk thrown one way and then the other by a blow. Turn, tip, and how fast each. */
  sx: number; sz: number; vx: number; vz: number; lastFlinch: number;
  /** Seconds until the next drip, and how much more there is to come. */ drip: number; leak: number; pooled: boolean; step?: { at: THREE.Vector3; left: boolean } }
/** What people are full of, by the shape they are. Robots are full of oil. */
export const BLOOD: Rgb[] = [[0.12, 0.004, 0.004], [0.12, 0.004, 0.004], [0.12, 0.004, 0.004], [0.1, 0.008, 0.004], [0.012, 0.035, 0.12], [0.01, 0.009, 0.01]];
PEOPLE_IDS.forEach((p) => (BLOOD[kinCast(p)] = PEOPLES[p].blood));
const RIME: Rgb = [0.62, 0.8, 0.92], SOOT: Rgb = [0.018, 0.015, 0.013];
const TWO = (id: ArmId) => SMALL_ARM[id].hands === 2;

export interface FightSceneOptions { /** Colours; 100 or anything unknown is pirates. */ faction?: number; /** Light the bodies stand in: the arena's own, or `world.self`. */ lit?: LitUniforms; max?: number; /** Room for friends beyond that, if there will be more than a few. */ friends?: number; /** Clothes of their own. */ dress?(g: Guard): Dress; /** And for friends without a look of their own. */ ally?(a: Comrade): Dress }

export class FightScene implements FightView {
  readonly tracers: Tracers;
  /** Bodies and guns, in the arena's axes, camera-relative. */
  readonly group = new THREE.Group();
  readonly crowd: Crowd;
  readonly gore: Gore;
  private rack: ArmRack;
  private ownStep = { at: new THREE.Vector3(), left: false };
  private walkers: Walkers;
  private bodies = new Map<Guard | Comrade, Body>();
  private shields: Rgb;
  private faction: number;

  private own: FightSceneOptions['dress']; private pal: FightSceneOptions['ally'];
  constructor(private world: World, o: FightSceneOptions = {}) {
    this.own = o.dress; this.pal = o.ally;
    const max = (o.max ?? 14) + (o.friends ?? FRIENDS), lit = o.lit ?? world.self;
    this.faction = o.faction ?? PIRATES;
    const light = FACTIONS[this.faction]?.light ?? [1, 0.25, 0.12];
    this.shields = [lerp(light[0], 0.3, 0.45), lerp(light[1], 0.65, 0.45), lerp(light[2], 1, 0.45)];
    this.tracers = new Tracers(world, lit);
    this.crowd = new Crowd(world, lit, this.group, max);
    this.gore = new Gore(this.crowd, this.tracers);
    this.rack = new ArmRack(world, max * 2, lit);
    this.group.add(this.rack.group);
    world.scene.add(this.group);
    this.walkers = {
      count: 0, pos: new Float32Array(max * 3), dir: new Float32Array(max * 3), up: new Float32Array(max * 3), speed: new Float32Array(max), seed: new Uint32Array(max),
      rag: new Float32Array(max * 46), scale: new Float32Array(max).fill(1), uniform: new Float32Array(max * 3), trim: new Float32Array(max * 3), cast: new Uint8Array(max), act: new Float32Array(max * ACT),
    };
    if (o.dress) this.walkers.hat = new Uint8Array(max);
  }

  // ---- things that happen
  flash(arm: ArmId, pos: THREE.Vector3, dir: THREE.Vector3, mine: boolean) { this.tracers.flash(arm, pos, dir, mine); }
  streak(arm: ArmId, from: THREE.Vector3, to: THREE.Vector3) { this.tracers.streak(arm, from, to); }
  arc(from: THREE.Vector3, to: THREE.Vector3, hit: boolean) { this.tracers.arc(from, to, hit); }
  spark(pos: THREE.Vector3, normal: THREE.Vector3, arm: ArmId) { this.tracers.spark(pos, normal, arm); }
  thud(pos: THREE.Vector3, dir: THREE.Vector3, arm: ArmId, who?: Guard | Comrade | null, wet = 0) {
    const B = who ? this.bodies.get(who) : null;
    if (!who || !B || wet <= 0 || B.d.cast === 5) { this.tracers.thud(pos, dir, arm); if (B && wet > 0) this.tracers.bleed(pos, dir, saturate(wet / 60), BLOOD[5]!); return; }
    const rgb = BLOOD[B.d.cast]!, bad = saturate(wet / 45);
    this.tracers.bleed(pos, dir, bad, rgb);
    if (Tracers.gore) this.crowd.wound(B.slot, pos, 0.07 + 0.15 * Math.sqrt(bad), rgb);
    B.leak = Math.min(6, B.leak + 1 + bad * 4);
  }
  joints(who: Guard, out: Float64Array) { const B = this.bodies.get(who); return !!B && B.slot >= 0 && this.crowd.joints(B.slot, out); }
  boom(pos: THREE.Vector3, normal: THREE.Vector3, size: number) { if (size < 0) this.tracers.pop(pos); else this.tracers.blast(pos, normal, size); }
  wave(pos: THREE.Vector3, dir: THREE.Vector3) { this.tracers.wave(pos, dir); }
  dust(pos: THREE.Vector3, normal: THREE.Vector3, size: number) { this.tracers.dust(pos, normal, size); }
  thump(who: Guard, pos: THREE.Vector3, speed: number) {
    this.tracers.dust(pos, UP, Math.min(1, speed / 9));
    const B = this.bodies.get(who);
    if (B && B.leak > 0 && speed > 3) this.tracers.stain(pos, UP, 0.12 + 0.03 * Math.min(speed, 9), BLOOD[B.d.cast]!, 1);
  }
  sever(who: Guard, limb: Limb, vel: THREE.Vector3, burst: boolean): boolean {
    const B = this.bodies.get(who);
    if (!B || B.d.cast === 5) { if (B) this.tracers.scrap(a.copy(who.pos).setY(who.pos.y + 1.1), c.copy(vel).normalize(), 5); return false; }
    B.leak = 6;
    return this.gore.sever(who, B.slot, limb, vel, BLOOD[B.d.cast]!, burst);
  }
  blood(who: Guard): Rgb | null { return BLOOD[this.bodies.get(who)?.d.cast ?? 0] ?? null; }
  /** All of them, everywhere. */
  gib(who: Guard, pos: THREE.Vector3, dir: THREE.Vector3): boolean {
    const B = this.bodies.get(who);
    if (!B || !Tracers.gore) return false;
    if (B.d.cast === 5) { this.tracers.scrap(pos, dir, 34); return true; }
    for (const l of ['head', 'armR', 'armL', 'legR', 'legL', 'foreR', 'foreL', 'shinR', 'shinL'] as const) if (!who.woe?.wreck || !who.woe.wreck.off.has(l)) {
      // Whatever goes with something larger goes with it.
      if (/^(fore|shin)/.test(l) && !who.woe?.wreck?.off.has(l.replace('fore', 'arm').replace('shin', 'leg') as Limb)) continue;
      const w = Math.random() * Math.PI * 2; this.gore.sever(who, B.slot, l, new THREE.Vector3(Math.cos(w), 0.9 + Math.random() * 0.8, Math.sin(w)).addScaledVector(dir, 0.6).multiplyScalar(2.5 + Math.random() * 3), BLOOD[B.d.cast]!, false);
    }
    this.gore.close(who);
    this.tracers.mince(pos, dir, BLOOD[B.d.cast]!, B.size);
    return true;
  }
  shatter(who: Guard, pos: THREE.Vector3, dir: THREE.Vector3) { const B = this.bodies.get(who); this.tracers.crumble(pos, dir, 1.6 * (B?.size ?? 1), RIME); }
  blast(pos: THREE.Vector3, normal: THREE.Vector3) { this.tracers.blast(pos, normal); }
  casing(arm: ArmId, pos: THREE.Vector3, dir: THREE.Vector3) { this.tracers.casing(arm, pos, dir); }
  /** Claude's own shield is told of but not drawn: from inside it is the display's business. */
  ripple(who: Guard | Comrade | null, dir: THREE.Vector3, broke: boolean) {
    const b = who && this.bodies.get(who);
    if (!who || !b) return;
    b.hit = 0;
    b.force = 1;
    b.struck.copy(dir);
    if (broke) this.tracers.shatter(a.copy(who.pos).setY(who.pos.y + 1), 'skill' in who ? KIND : this.shields);
  }

  private body(g: Guard | Comrade): Body {
    const known = this.bodies.get(g);
    if (known) return known;
    const b = this.meet(g);
    this.bodies.set(g, b);
    return b;
  }
  private meet(g: Guard | Comrade): Body {
    const d = 'skill' in g ? g.wear ?? this.pal?.(g) ?? casual(g.seed) : this.own?.(g) ?? dress(this.faction, g.rank, g.seed);
    // Hands with a pistol tucked in, marines with theirs out: see Firefight for when they are drawn.
    return { d, size: d.scale, hit: 9, struck: new THREE.Vector3(0, 0, 1), force: 0, act: new Float32Array(ACT), slot: -1, sx: 0, sz: 0, vx: 0, vz: 0, lastFlinch: 0, drip: 0, leak: 0, pooled: false };
  }

  update(dt: number, time: number, f: Firefight, cam: THREE.Vector3) {
    for (const g of [this.group, this.tracers.fx, this.tracers.solid]) {
      g.position.copy(f.frame.pos).sub(cam);
      g.quaternion.copy(f.frame.quat);
      g.updateMatrixWorld();
    }
    this.tracers.floor = (x, y, z) => f.arena.floor(x, y, z);
    this.tracers.wall = (p, d, max) => f.arena.ray(p, d, max);
    const D = this.walkers, first = Math.min(f.guards.length, D.speed.length), n = Math.min(first + f.allies.length, D.speed.length);
    this.rack.begin();
    for (let i = 0; i < first; i++) this.pose(f, f.guards[i]!, this.body(f.guards[i]!), i, dt, time);
    // Friends come after everybody else, so nobody's stride changes hands.
    for (let i = first; i < n; i++) this.pose(f, f.allies[i - first]!, this.body(f.allies[i - first]!), i, dt, time);
    D.count = n;
    f.drops.forEach((d) => this.drop(d));
    this.rack.end();
    this.crowd.ground = this.under ??= Gore.floor((x, y, z) => this.tracers.floor(x, y, z), (p, d, max) => this.tracers.wall?.(p, d, max) ?? null, f.arena.gravity ?? 9.8);
    this.crowd.update(dt, time, D, f.toLocal(cam, v));
    this.gore.update(dt);
    this.walkAbout(f);
    for (const b of f.bolts) this.tracers.bolt(b.arm, b.pos, b.dir, !!b.by);
    for (const t of f.munitions.things) this.tracers.thing(t);
    if (f.charge > 0.02 && f.hasMuzzle && !f.scoped) this.tracers.gather(f.muzzle, f.charge);
    this.tracers.update(dt, time);
  }

  private under: ReturnType<typeof Gore.floor> | null = null;
  /** Whoever goes through it takes some of it along. */
  private walkAbout(f: Firefight) {
    const tread = (who: object, feet: THREE.Vector3, s: { at: THREE.Vector3; left: boolean }) => {
      a.copy(feet).sub(s.at).setY(0); const l = a.length();
      if (l < 0.68) return;
      if (l < 3) { this.gore.tread(who, feet, d.copy(a).divideScalar(l), (s.left = !s.left)); }
      s.at.copy(feet);
    };
    tread(this, f.standsAt, this.ownStep);
    for (const [g, B] of this.bodies) if (g.state !== 'down' && !f.rags.has(g as Guard)) tread(g, g.pos, (B.step ??= { at: g.pos.clone(), left: false }));
  }

  private pose(f: Firefight, g: Guard | Comrade, B: Body, i: number, dt: number, time: number) {
    const D = this.walkers, L = g.look, S = STATURE[B.d.cast]!, k = B.size * this.crowd.sizeOf(i, g.seed, B.d.cast), A = B.act, two = TWO(g.arm);
    B.slot = i; if (D.hat) D.hat[i] = B.d.hat ?? 0;
    const W = g.woe, rag = 'rank' in g ? f.rags.get(g) : undefined;
    this.suffer(f, g, B, rag, dt);
    const big = sizeNow(g);
    if (W?.shards || big <= 0) { D.scale![i] = 0; D.seed[i] = g.seed; D.cast![i] = B.d.cast; return; }
    if (W && W.ice > 0 && !rag) { this.stand(g, B, i); return; }
    if (rag && (!W || W.rise <= 0)) { this.sprawl(g, B, i, rag, 1); return; }
    // Somebody hit leans with it, and then comes back too far.
    if (L.flinch > B.lastFlinch + 0.05) { const k = (L.flinch - B.lastFlinch) * 7; B.vx += L.fx * k; B.vz += L.fz * k; }
    B.lastFlinch = L.flinch;
    for (let s = Math.min(dt, 0.1); s > 0; s -= 1 / 90) { const h = Math.min(s, 1 / 90); B.vx += (-B.sx * 130 - B.vx * 9) * h; B.vz += (-B.sz * 130 - B.vz * 9) * h; B.sx += B.vx * h; B.sz += B.vz * h; }
    const breath = Math.sin(time * 1.6 + i * 2), speed = Math.hypot(g.vel.x, g.vel.z);
    const drop = S.legL * 0.46 * L.crouch + 0.012;
    // The trunk: side on when aiming, thrown by hits, curled behind cover.
    const lean = lerp(0.03, two ? 0.12 : 0.05, L.aim) + 0.42 * L.crouch * (1 - 0.35 * L.aim) * (1 - 0.7 * L.hands) - 0.12 * L.flinch * L.fz - 1.1 * B.sz - 0.06 * L.kick * L.aim - L.pitch * 0.25 * L.aim;
    const twist = -(two ? 0.5 : 0.14) * L.aim - 0.15 * L.flinch * L.fx - 1.5 * B.sx;
    const drawn = g.armed ? L.drawn : 0;
    // Where the shoulders have got to, against the android's that `carry` knows.
    const rise = S.shY - S.hipY, sy = (S.hipY + rise * Math.cos(lean) - drop) * k, sz = -rise * Math.sin(lean) * k;
    const at = armModel(g.arm).points;
    carry({ id: g.arm, at, yaw: 0, pitch: L.pitch, aim: L.aim, hip: 0, run: smoothstep(2.4, 4, speed), kick: L.kick * SMALL_ARM[g.arm].kick * 0.9, reload: L.reload, swing: Math.sin(time * 9 + i), beat: Math.cos(time * 18 + i), breath }, gun);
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
      const h = smoothstep(0, 1, L.hands), up = S.shY - drop + S.upper * 0.95 + 0.008 * Math.sin(time * 13 + i);
      a.lerp(c.set(S.shX + 0.17, up, -0.13), h);
      b.lerp(c.set(-S.shX - 0.17, up + 0.03, -0.12), h);
      // It gets tiring. On their knees they put them on their head.
      const rest = h * smoothstep(0.5, 1, L.crouch), top = S.headY - drop + 0.075 + 0.006 * Math.sin(time * 17 + i * 3);
      a.lerp(c.set(0.085, top, 0.03), rest); b.lerp(c.set(-0.085, top, 0.035), rest);
      wr = Math.max(wr, h);
      wl = Math.max(wl, h);
    }
    A.set([a.x, a.y, a.z, wr, b.x, b.y, b.z, wl, L.crouch, lean, twist, 0]);

    const nap = napNow(g), sit = smoothstep(0, 1, Math.max('sit' in L ? L.sit : 0, nap));
    if (sit > 0) {
      // On the floor, arms round the knees, keeping score.
      const kx = S.shX * 0.55, ky = S.hipY * 0.5 + 0.02 * breath * 0.3, kz = -S.legL * 0.42;
      a.lerp(c.set(kx, ky, kz), sit);
      b.lerp(c.set(-kx, ky + 0.02, kz), sit);
      A.set([a.x, a.y, a.z, Math.max(wr, sit), b.x, b.y, b.z, Math.max(wl, sit), Math.max(A[8]!, sit * 2), lerp(A[9]!, 0.3 + 0.35 * nap + 0.05 * nap * breath, sit), A[10]! * (1 - sit), nap > 0.5 ? 1 : 0]);
    }

    g.pos.toArray(D.pos, i * 3);
    UP.toArray(D.up, i * 3);
    g.face.toArray(D.dir, i * 3);
    // Backwards is a walk too; the stride only knows how fast.
    D.speed[i] = speed < 0.12 ? 0 : speed;
    D.seed[i] = g.seed;
    D.scale![i] = B.size * big;
    D.cast![i] = B.d.cast;
    D.uniform!.set(B.d.cloth, i * 3);
    D.trim!.set(B.d.trim, i * 3);
    D.act!.set(A, i * ACT);

    D.rag![i * 46] = 0;
    if (rag && W) rag.lend(g.pos, g.face, D.rag!, i * 46, 1 - smoothstep(0, 0.75, W.rise));
    body.setFromRotationMatrix(m4.makeBasis(a.set(-g.face.z, 0, g.face.x), b.set(0, 1, 0), c.copy(g.face).negate()));
    if (drawn > 0.35 && big > 0.6) this.rack.add(g.arm, m4.compose(a.copy(gun.pos).applyQuaternion(body).add(g.pos), q.copy(body).multiply(gun.quat), one.setScalar(smoothstep(0.35, 0.6, drawn))));

    // The bubble: barely there until something hits it.
    B.hit += dt;
    B.force *= 1 - damp(1.6, dt);
    const idle = big > 0.9 && !nap && g.shield > 0 && g.state !== 'calm' && !rag ? 0.028 + 0.012 * breath : 0;
    if (idle > 0 || B.hit < 1.1) this.tracers.shell(a.copy(g.pos).setY(g.pos.y + S.tall * k * lerp(0.5, 0.33, L.crouch)), B.struck, B.hit, B.hit < 1.1 ? B.force * (1 - B.hit / 1.1) * 1.4 : 0, idle, 0.62 * Math.max(1, k * (B.d.cast === 3 ? 1.12 : 1)), 'skill' in g ? KIND : this.shields);
  }

  /** Where they are and what they wear, with everything else as it was. */
  private stand(g: Guard | Comrade, B: Body, i: number) {
    const D = this.walkers;
    g.pos.toArray(D.pos, i * 3); UP.toArray(D.up, i * 3); g.face.toArray(D.dir, i * 3);
    D.speed[i] = 0; D.seed[i] = g.seed; D.scale![i] = B.size * sizeNow(g); D.cast![i] = B.d.cast; D.uniform!.set(B.d.cloth, i * 3); D.trim!.set(B.d.trim, i * 3); D.act!.set(B.act, i * ACT); D.rag![i * 46] = 0;
    B.hit += 0.016;
  }
  /** Nobody is holding them up. */
  private sprawl(g: Guard | Comrade, B: Body, i: number, rag: Ragdoll, w: number) {
    // Out cold: eyes shut, hands empty.
    B.act.fill(0); B.act[11] = g.state === 'down' ? 1 : 0;
    this.stand(g, B, i); rag.lend(g.pos, g.face, this.walkers.rag!, i * 46, w);
    B.lastFlinch = g.look.flinch; B.sx = B.sz = B.vx = B.vz = 0; B.hit = 9;
  }
  /** Fire, ice, floating and bleeding: all that goes on by itself. */
  private suffer(f: Firefight, g: Guard | Comrade, B: Body, rag: Ragdoll | undefined, dt: number) {
    const W = g.woe, T = this.tracers, part = (n: number) => rag ? rag.at(n, a) : a.set(g.pos.x, g.pos.y + [0.95, 1.4, 1.6, 1.3, 1.1, 1, 1.3, 1.1, 1, 0.9, 0.5, 0.15, 0.9, 0.5, 0.15][n]! * (1 - 0.35 * g.look.crouch), g.pos.z);
    if (W) {
      if (W.burn > 0) for (let k = 0; k < 3; k++) T.flames(part(Math.floor(Math.random() * RAG)), dt, 1.1);
      if (W.burn > 0) B.d = { ...B.d, cloth: mul(B.d.cloth, 1 - dt * 0.35), trim: mul(B.d.trim, 1 - dt * 0.35) };
      const cold = W.ice > 0 ? 1 : W.chill;
      if (cold > 0.02) this.crowd.tint(B.slot, RIME, cold); else this.crowd.tint(B.slot, SOOT, W.burn > 0 && g.state === 'down' ? 0.5 : 0);
      if (W.float > 0) T.bubble(part(Rag.pelvis), 1.05, (g.seed % 97) / 97);
    }
    if (B.leak <= 0 || B.d.cast === 5) return;
    B.leak -= dt * 0.7; B.drip -= dt;
    const low = f.arena.floor(g.pos.x, g.pos.y + 0.3, g.pos.z);
    if (low === null) return;
    if (B.drip <= 0) {
      // A trail, for whoever is still walking.
      B.drip = 0.16 + Math.random() * 0.4 / (0.4 + B.leak * 0.3);
      if (!rag || !rag.asleep) { part(Rag.pelvis); T.stain(b.set(a.x + (Math.random() - 0.5) * 0.3, low, a.z + (Math.random() - 0.5) * 0.3), UP, 0.04 + Math.random() * 0.09, BLOOD[B.d.cast]!, 1); }
    }
    if (rag?.asleep && !B.pooled && g.state === 'down') { B.pooled = true; part(Rag.neck); T.stain(b.set(a.x, low, a.z), UP, 0.5 + Math.min(B.leak, 6) * 0.11, BLOOD[B.d.cast]!, 0.12, 7); }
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

const UP = new THREE.Vector3(0, 1, 0);
const gun: Seat = seat(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), v = new THREE.Vector3(), one = new THREE.Vector3();
const d = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), body = new THREE.Quaternion(), m4 = new THREE.Matrix4();
