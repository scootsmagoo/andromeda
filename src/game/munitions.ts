import * as THREE from 'three';
import { TAU, clamp, damp } from '../core/math';
import { SMALL_ARM, type ArmId, type SmallArm } from '../universe/smallarms';
import type { Arena, FightView } from './firefight';

/**
 * Everything Claude fires that does not simply arrive: things that bounce, burn, chill, chase, come back, or hang in the
 * air being heavy. Arena axes, metres. It knows of targets, not of who they are: guards, wildlife and passers-by all look alike from here.
 */
type V3 = THREE.Vector3;
export type How = 'shot' | 'blade' | 'fire' | 'cold' | 'blast' | 'shove' | 'pull' | 'lift';
export interface Blow { damage: number; dir: V3; at: V3; /** Metres a second. */ punch: number; how: How; arm: SmallArm; head?: boolean }
export interface Target {
  /** Has given up. Last on anything's list, but on it. */
  meek?: boolean;
  /** Means harm, just now. The crosshair says so, and shots are helped on to it. */
  foe?: boolean;
  /** Alive, and no part of any fight. */
  soul?: boolean;
  /** The same thing for the same somebody, always. */
  key: object;
  mid: V3; /** About how far they reach round `mid`. */ r: number;
  /** Past caring, but still in the way. */ dead: boolean;
  blow(b: Blow): void;
}
/** Things that can be hit and are not guards: whatever lives here. */
export interface Quarry {
  /** The first of them along a line. */
  line(from: V3, dir: V3, max: number): { d: number; head: boolean; t: Target } | null;
  near(at: V3, r: number, out: Target[]): void;
  /** Something loud happened. */
  noise?(at: V3, loud: number): void;
}
/** What a fight does for its munitions. */
export interface Range {
  readonly arena: Arena; readonly view: FightView | null;
  readonly feet: V3; readonly eye: V3;
  line(from: V3, dir: V3, max: number, dead?: boolean): { d: number; head: boolean; t: Target } | null;
  around(at: V3, r: number): Target[];
  /** Where the crosshair is. */
  sight(max: number): V3;
  /** Throws the player about. */
  fling(v: V3, hard: number): void;
  /** Hurts the player, though never fatally. */
  scald(damage: number, at: V3): void;
  boom(at: V3, size: number): void;
  tink(arm: ArmId, at: V3, hard: number): void;
  /** Turns shots of theirs round. */
  deflect(from: V3, dir: V3, reach: number, wide: number): void;
  home(arm: ArmId): void;
}

export type ThingKind = 'grenade' | 'flame' | 'frost' | 'missile' | 'disc' | 'well' | 'hole' | 'fire' | 'bubble';
export interface Thing {
  kind: ThingKind; arm: ArmId; pos: V3; was: V3; vel: V3; age: number; life: number; seed: number;
  /** Bounces so far, and whether it is on its way home. */
  hops: number; back: boolean;
  aim: Target | null; goal: V3 | null;
  hit: Map<object, number>;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), a = V(), b = V(), c = V(), n0 = V();
const rnd = (lo: number, hi: number) => lo + (hi - lo) * Math.random();
export const GRENADE_BLAST = 4.6, WELL_REACH = 8.5, WELL_LAST = 3.4, MISSILE_BLAST = 2.1, SHOVE_REACH = 10;

export class Munitions {
  readonly things: Thing[] = [];
  constructor(private on: Range) {}
  /** Whether one of these is out and about. */
  out(kind: ThingKind) { return this.things.some((t) => t.kind === kind); }
  clear() { this.things.length = 0; }

  private add(kind: ThingKind, arm: ArmId, pos: V3, vel: V3, life: number): Thing {
    const t: Thing = { kind, arm, pos: pos.clone(), was: pos.clone(), vel: vel.clone(), age: 0, life, seed: Math.random(), hops: 0, back: false, aim: null, goal: null, hit: new Map() };
    if (this.things.length < 220) this.things.push(t);
    return t;
  }

  /** One pull. `from` is the muzzle and `dir` the way it ought to go; `power` 0 to 1 for things that are held first. */
  fire(arm: SmallArm, from: V3, dir: V3, power: number, spread: number, gun = from) {
    const on = this.on, side = perp(dir, V()), up = V().copy(side).cross(dir);
    const wide = (k: number) => { const w = Math.sqrt(Math.random()) * k, t = Math.random() * TAU; return V().copy(dir).addScaledVector(side, Math.cos(t) * w).addScaledVector(up, Math.sin(t) * w).normalize(); };
    if (arm.way === 'grenade') this.add('grenade', arm.id, from, wide(spread).multiplyScalar(21).addScaledVector(UP, 3.2), 2.5);
    else if (arm.way === 'well') this.add('well', arm.id, from, wide(spread).multiplyScalar(24).addScaledVector(UP, 1.5), 1.1);
    else if (arm.way === 'bubble') this.add('bubble', arm.id, from, wide(spread).multiplyScalar(26), 2.2);
    else if (arm.way === 'flame') this.add('flame', arm.id, from, wide(spread).multiplyScalar(rnd(15, 19)), rnd(0.62, 0.85));
    else if (arm.way === 'frost') this.add('frost', arm.id, from, wide(spread).multiplyScalar(rnd(21, 25)), rnd(0.5, 0.64));
    else if (arm.way === 'disc') this.add('disc', arm.id, from, dir.clone().multiplyScalar(34), 4.5);
    else if (arm.way === 'swarm') {
      // Whoever is nearest the crosshair first, and round again if there are not enough of them.
      const at = on.sight(arm.range), all = on.around(from, 70).filter((t) => !t.dead && a.copy(t.mid).sub(from).normalize().dot(dir) > 0.72 && on.arena.sight(on.eye, t.mid)).sort((p, q) => (p.meek ? 9 : 0) - (q.meek ? 9 : 0) + a.copy(q.mid).sub(from).normalize().dot(dir) - b.copy(p.mid).sub(from).normalize().dot(dir));
      for (let i = 0; i < arm.pellets; i++) {
        const w = (i / arm.pellets) * TAU + 0.4, d = V().copy(dir).addScaledVector(side, Math.cos(w) * 0.42).addScaledVector(up, Math.sin(w) * 0.3 + 0.22).normalize(), t = this.add('missile', arm.id, from, d.multiplyScalar(rnd(9, 13)), 3.2);
        t.aim = all.length ? all[i % Math.min(all.length, arm.pellets)]! : null;
        t.goal = at.clone(); if (!t.aim) t.goal.add(b.set(rnd(-0.8, 0.8), rnd(-0.4, 0.4), rnd(-0.8, 0.8)));
      }
    } else if (arm.way === 'rail') this.rail(arm, from, dir, power, gun);
    else if (arm.way === 'shove') this.shove(arm, from, dir);
  }

  /** Through everybody in the way, and into the wall behind them. */
  private rail(arm: SmallArm, from: V3, dir: V3, power: number, gun: V3) {
    const on = this.on, wall = on.arena.ray(from, dir, arm.range), reach = wall?.d ?? arm.range, end = V().copy(from).addScaledVector(dir, reach), done = new Set<object>(), p = from.clone();
    for (let i = 0, left = reach; i < 9 && left > 0; i++) {
      const h = on.line(p, dir, left, true);
      if (!h) break;
      const at = V().copy(p).addScaledVector(dir, h.d);
      if (!done.has(h.t.key)) { done.add(h.t.key); h.t.blow({ damage: arm.damage * (0.25 + 0.75 * power) * (h.head ? 1.5 : 1), dir, at, punch: arm.punch * (0.4 + 0.6 * power), how: 'shot', arm, head: h.head }); }
      const go = h.d + 0.7; p.addScaledVector(dir, go); left -= go;
    }
    for (let i = 0; i < 3; i++) on.view?.streak(arm.id, gun, end, true);
    if (wall) { on.view?.spark(end, wall.normal, arm.id); on.tink(arm.id, end, 1); }
  }

  private shove(arm: SmallArm, from: V3, dir: V3) {
    const on = this.on, wall = on.arena.ray(from, dir, SHOVE_REACH);
    on.view?.wave?.(from, dir);
    for (const t of on.around(from, SHOVE_REACH)) {
      const to = V().copy(t.mid).sub(from), d = to.length(); to.divideScalar(d || 1);
      if (to.dot(dir) < (d < 2 ? 0.2 : 0.8) || (!t.dead && !on.arena.sight(from, t.mid))) continue;
      const k = 1 - 0.55 * (d / SHOVE_REACH);
      t.blow({ damage: arm.damage * k, dir: to.lerp(dir, 0.5).addScaledVector(UP, 0.34).normalize(), at: V().copy(t.mid).addScaledVector(dir, -0.2), punch: arm.punch * k, how: 'shove', arm });
    }
    on.deflect(from, dir, SHOVE_REACH, 0.7);
    // Every push pushes back, if there is something to push against.
    if (wall && wall.d < 4.2) { const k = 1 - (wall.d / 4.2) * 0.55; on.fling(V().copy(dir).multiplyScalar(-13.5 * k), 0); on.view?.dust?.(V().copy(from).addScaledVector(dir, wall.d), wall.normal, 1.4 * k); }
  }

  /** Everybody within reach of a point, by how near they are. The player is somebody too. */
  burst(arm: SmallArm, at: V3, normal: V3, reach: number, damage: number, punch: number, big: number) {
    const on = this.on;
    if (on.view?.boom) on.view.boom(at, normal, big); else on.view?.blast(at, normal);
    on.boom(at, big);
    for (const t of on.around(at, reach + 0.4)) {
      const to = V().copy(t.mid).sub(at), d = Math.max(0, to.length() - t.r * 0.5);
      if (d > reach || (d > 0.8 && !on.arena.sight(at, t.mid))) continue;
      const k = 1 - (d / reach) * 0.75;
      t.blow({ damage: damage * k, dir: to.normalize().addScaledVector(UP, 0.55).normalize(), at: at.clone(), punch: punch * k, how: 'blast', arm });
    }
    const me = a.copy(on.feet).setY(on.feet.y + 0.9), d = me.distanceTo(at);
    if (d < reach && on.arena.sight(at, on.eye)) {
      const k = 1 - d / reach, v = V().copy(me).sub(at).normalize().multiplyScalar(4 + 9 * k * big);
      v.y = Math.max(v.y, 3 + 5 * k);
      on.scald(34 * k * big, at); on.fling(v, 0);
    }
  }

  update(dt: number) {
    for (const t of [...this.things]) {
      t.age += dt; t.was.copy(t.pos);
      let keep = t.age < t.life;
      if (t.kind === 'grenade') keep = this.lob(t, dt, keep);
      else if (t.kind === 'well') { if (!this.throwOn(t, dt) || !keep) { this.add('hole', t.arm, t.pos, V(), WELL_LAST).pos.y += 0.35; this.on.tink(t.arm, t.pos, 1); keep = false; } }
      else if (t.kind === 'hole') keep = this.hole(t, dt, keep);
      else if (t.kind === 'bubble') { if (!this.throwOn(t, dt, 0) || !keep || this.on.around(t.pos, 0.75).some((x) => !x.dead)) { this.pop(t); keep = false; } }
      else if (t.kind === 'flame' || t.kind === 'frost') keep = this.breath(t, dt) && keep;
      else if (t.kind === 'fire') this.smoulder(t, dt);
      else if (t.kind === 'missile') keep = this.chase(t, dt, keep);
      else if (t.kind === 'disc') keep = this.spin(t, dt, keep);
      if (!keep) { const i = this.things.indexOf(t); if (i >= 0) this.things.splice(i, 1); }
    }
  }

  /** Moves a thing in a straight line until something is in the way. */
  private go(t: Thing, dt: number): { normal: V3 } | null {
    const l = t.vel.length() * dt;
    if (l < 1e-5) return null;
    const d = n0.copy(t.vel).normalize().clone(), wall = this.on.arena.ray(t.pos, d, l + 0.06);
    t.pos.addScaledVector(d, wall ? Math.max(0, wall.d - 0.06) : l);
    return wall;
  }
  /** Flies until it lands on something or somebody. */
  private throwOn(t: Thing, dt: number, g = this.on.arena.gravity ?? 9.8): boolean {
    t.vel.y -= g * dt;
    const l = t.vel.length() * dt, d = V().copy(t.vel).normalize(), h = this.on.line(t.pos, d, l);
    if (h) { t.pos.addScaledVector(d, h.d); t.aim = h.t; return false; }
    return !this.go(t, dt);
  }

  private lob(t: Thing, dt: number, keep: boolean): boolean {
    const on = this.on, arm = SMALL_ARM[t.arm];
    t.vel.y -= (this.on.arena.gravity ?? 9.8) * 1.1 * dt;
    const l = t.vel.length() * dt, d = V().copy(t.vel).normalize(), h = l > 1e-4 ? on.line(t.pos, d, l + 0.05) : null;
    if (h && !h.t.dead && (t.age > 0.05)) { t.pos.addScaledVector(d, h.d); keep = false; }
    else {
      const wall = this.go(t, dt);
      if (wall) {
        const into = -t.vel.dot(wall.normal);
        t.vel.addScaledVector(wall.normal, into * 1.52);
        // Rolls, once it has stopped jumping.
        t.vel.multiplyScalar(wall.normal.y > 0.6 ? 0.82 : 0.9);
        if (into < 1.2 && wall.normal.y > 0.6) t.vel.y = Math.max(0, t.vel.y * 0.2);
        t.pos.addScaledVector(wall.normal, 0.03);
        if (into > 1.5) { t.hops++; on.tink(t.arm, t.pos, clamp(into / 12, 0.1, 1)); on.view?.spark?.(t.pos, wall.normal, 'arc'); }
      }
    }
    if (!keep) this.burst(arm, V().copy(t.pos).addScaledVector(UP, 0.12), UP, GRENADE_BLAST, arm.damage, arm.punch, 1.35);
    return keep;
  }

  private hole(t: Thing, dt: number, keep: boolean): boolean {
    const on = this.on, arm = SMALL_ARM[t.arm], pull = Math.min(1, t.age / 0.35);
    for (const x of on.around(t.pos, WELL_REACH)) {
      const to = V().copy(t.pos).sub(x.mid), d = to.length();
      if (d > 1.2 && !x.dead && !on.arena.sight(t.pos, x.mid)) continue;
      x.blow({ damage: (d < 1.6 ? 16 : 3) * dt, dir: to.divideScalar(d || 1), at: t.pos, punch: (30 + 22 * (1 - d / WELL_REACH)) * pull * dt, how: 'pull', arm });
    }
    // The player has better boots, but not that much better.
    const me = a.copy(t.pos).sub(on.feet), d = me.length();
    if (d < WELL_REACH * 0.7 && d > 1) on.fling(V().copy(me).setY(0).normalize().multiplyScalar(4 * pull * dt * 10), -1);
    if (!keep) this.burst(arm, t.pos.clone(), UP, 4, arm.damage, 12, 1.1);
    return keep;
  }

  private pop(t: Thing) {
    const on = this.on, arm = SMALL_ARM[t.arm];
    on.view?.boom?.(t.pos, UP, -1); on.tink(t.arm, t.pos, 1);
    for (const x of on.around(t.pos, 2.9)) x.blow({ damage: x.dead ? 0 : arm.damage, dir: UP.clone(), at: t.pos.clone(), punch: 1.4, how: 'lift', arm });
  }

  /** A puff of something, slowing as it spreads. */
  private breath(t: Thing, dt: number): boolean {
    const on = this.on, arm = SMALL_ARM[t.arm], hot = t.kind === 'flame', wide = 0.16 + t.age * 1.15;
    t.vel.multiplyScalar(Math.exp(-dt * (hot ? 1.9 : 1.5)));
    if (hot) t.vel.y += 2.4 * dt;
    const wall = this.go(t, dt);
    if (wall) {
      // Runs along whatever it meets.
      t.vel.addScaledVector(wall.normal, -t.vel.dot(wall.normal) * 1.05).multiplyScalar(0.55); t.pos.addScaledVector(wall.normal, 0.05);
      if (hot && t.hops++ === 0 && Math.random() < 0.13 && this.things.reduce((k, x) => k + (x.kind === 'fire' ? 1 : 0), 0) < 16) {
        const f = on.arena.floor(t.pos.x, t.pos.y + 0.4, t.pos.z);
        if (f !== null && t.pos.y - f < 0.8) this.add('fire', t.arm, a.set(t.pos.x, f, t.pos.z), V(), rnd(2.5, 5));
      }
    }
    for (const x of on.around(t.pos, wide + 0.2)) {
      if (t.hit.has(x.key)) continue;
      t.hit.set(x.key, 1);
      x.blow({ damage: arm.damage, dir: V().copy(t.vel).normalize(), at: V().copy(t.pos), punch: arm.punch, how: hot ? 'fire' : 'cold', arm });
    }
    return true;
  }
  private smoulder(t: Thing, dt: number) {
    if (Math.floor(t.age * 4) === Math.floor((t.age - dt) * 4)) return;
    for (const x of this.on.around(a.copy(t.pos).setY(t.pos.y + 0.4), 0.75)) if (!x.dead) x.blow({ damage: 2.5, dir: UP.clone(), at: t.pos.clone(), punch: 0, how: 'fire', arm: SMALL_ARM[t.arm] });
  }

  private chase(t: Thing, dt: number, keep: boolean): boolean {
    const on = this.on, arm = SMALL_ARM[t.arm], sp = Math.min(38, t.vel.length() + 34 * dt), d = V().copy(t.vel).normalize();
    if (t.aim?.dead) { const next = on.around(t.pos, 26).filter((x) => !x.dead && on.arena.sight(t.pos, x.mid)).sort((p, q) => (p.meek ? 1 : 0) - (q.meek ? 1 : 0))[0]; t.aim = next ?? null; }
    const goal = t.aim ? t.aim.mid : t.goal!;
    // They wander at first, and then remember what they came for.
    const want = V().copy(goal).sub(t.pos), l = want.length(); want.divideScalar(l || 1);
    const w = t.age * 9 + t.seed * 40; want.x += Math.sin(w) * 0.22; want.y += Math.cos(w * 1.3) * 0.18; want.z += Math.sin(w * 0.8 + 2) * 0.22;
    d.lerp(want, damp(t.age < 0.18 ? 1 : 4 + t.age * 7, dt)).normalize(); t.vel.copy(d).multiplyScalar(sp);
    const h = on.line(t.pos, d, sp * dt + 0.05);
    let n = UP;
    if (h) { t.pos.addScaledVector(d, h.d); keep = false; } else { const wall = this.go(t, dt); if (wall) { keep = false; n = wall.normal; } }
    if (l < 0.7) keep = false;
    if (!keep) this.burst(arm, t.pos.clone().addScaledVector(n, 0.1), n, MISSILE_BLAST, arm.damage, arm.punch, 0.55);
    return keep;
  }

  private spin(t: Thing, dt: number, keep: boolean): boolean {
    const on = this.on, arm = SMALL_ARM[t.arm], hand = c.copy(on.feet).setY(on.feet.y + 1.25);
    for (const [k, v] of t.hit) { if (v - dt <= 0) t.hit.delete(k); else t.hit.set(k, v - dt); }
    if (!t.back && (t.age > 2.6 || t.hops > 7 || t.pos.distanceTo(hand) > 75)) t.back = true;
    if (t.back) {
      const to = V().copy(hand).sub(t.pos), l = to.length();
      if (l < 1.1) { on.home(t.arm); return false; }
      t.vel.lerp(to.divideScalar(l).multiplyScalar(40), damp(9, dt));
      // Never lost behind a wall for good.
      if (t.age > 4.4) { on.home(t.arm); return false; }
      // The nearer, the tighter: or it goes round and round something small for ever.
    } else if (t.aim && !t.aim.dead) { const to = V().copy(t.aim.mid).sub(t.pos), l = to.length(); t.vel.lerp(to.setLength(34), damp(8 + 50 / Math.max(0.5, l), dt)); }
    const next = (from: V3) => on.around(from, 22).filter((x) => !x.dead && !t.hit.has(x.key) && on.arena.sight(from, x.mid)).sort((p, q) => (p.meek ? 99 : 0) - (q.meek ? 99 : 0) + p.mid.distanceTo(from) - q.mid.distanceTo(from))[0] ?? null;
    let left = t.vel.length() * dt;
    for (let i = 0; i < 4 && left > 1e-3; i++) {
      const d = V().copy(t.vel).normalize(), wall = on.arena.ray(t.pos, d, left + 0.12), reach = wall ? Math.max(0, wall.d - 0.12) : left;
      // Two centimetres thick and in no mood to stop for anybody.
      const h = on.line(V().copy(t.pos), d, reach + 0.1);
      if (h && !t.hit.has(h.t.key)) {
        t.hit.set(h.t.key, 0.7);
        h.t.blow({ damage: arm.damage * (h.head ? 1.6 : 1), dir: d, at: V().copy(t.pos).addScaledVector(d, h.d), punch: arm.punch, how: 'blade', arm, head: h.head });
        if (!t.back) { t.hops++; t.aim = next(h.t.mid); if (!t.aim) t.back = true; }
      }
      t.pos.addScaledVector(d, reach); left -= reach + (wall ? 0.12 : 0);
      if (!wall) break;
      t.vel.addScaledVector(wall.normal, -2 * t.vel.dot(wall.normal)); t.hops++;
      on.view?.spark(t.pos, wall.normal, t.arm); on.tink(t.arm, t.pos, 0.8);
      t.pos.addScaledVector(wall.normal, 0.04);
      if (!t.back) t.aim = next(t.pos);
    }
    if (!keep) on.home(t.arm);
    return keep;
  }
}
/** Something square to a direction, level if possible: its right. */
const perp = (dir: V3, out: V3) => { out.copy(dir).cross(UP); return out.lengthSq() < 1e-6 ? out.set(1, 0, 0) : out.normalize(); };
