import * as THREE from 'three';
import { clamp } from '../core/math';
import type { PlanetBody } from '../render/planet';
import { SMALL_ARM } from '../universe/smallarms';
import { RIG, aftermath, plough, type Hull } from './beast-knock';
import type { Ctx } from './field';
import type { Footing } from './footing';
import type { RoverSim } from './rover-sim';

/** Everything a rover can run into that is not the ground: walls, stones, trees, ships, crates, animals and the public. Planet axes. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), n = V(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), s3 = V();

/** Half its width and length, and the circles that stand in for it against walls: where along it, and how wide. */
export const HW = 1.3, HL = 2.35;
const DISCS = [[-1.35, 1.12], [0, 1.2], [1.35, 1.12]] as const;
interface Solid { at: V3; r: number; h: number; kind: 'rock' | 'tree' | 'crystal'; mesh: THREE.InstancedMesh; i: number; /** Small enough to go over, or down. */ small: boolean }
interface Felled { mesh: THREE.InstancedMesh; i: number; from: THREE.Matrix4; axis: V3; t: number; w: number }

export interface KnockHooks {
  /** Hit something, metres a second and where. `what` is for the noise it makes. */
  bump(v: number, at: V3, n: V3, what: 'wall' | 'rock' | 'tree' | 'soft' | 'crate'): void;
}

export class Knocks {
  private near: Solid[] = []; private asked = 0; private down: Felled[] = []; private last = new WeakMap<object, number>(); private gone = new Set<string>();
  constructor(private body: PlanetBody, private sim: RoverSim, private h: KnockHooks) {}

  /** Before the sums of a frame: what the wheels will have to climb over. */
  gather(dt: number) {
    const S = this.sim, p = S.pos;
    S.bumps.length = Math.min(S.bumps.length, this.fixed); this.animals();
    if ((this.asked -= dt) > 0) return;
    this.asked = 0.25; this.near = []; S.bumps = [];
    const R = 13 + S.vel.length() * 0.55, up = S.up(V());
    for (const g of this.body.group.children) {
      if (!g.userData.scatter || g.position.distanceToSquared(p) > 420 * 420) continue;
      for (const k of g.children) {
        const m = k as THREE.InstancedMesh, kit = m.userData.kit as { shadow: boolean; height: number } | undefined; if (!kit?.shadow) continue;
        const A = m.instanceMatrix.array, ox = g.position.x - p.x, oy = g.position.y - p.y, oz = g.position.z - p.z;
        for (let i = 0, j = 0; i < m.count; i++, j += 16) {
          const x = A[j + 12]! + ox, y = A[j + 13]! + oy, z = A[j + 14]! + oz; if (x * x + y * y + z * z > R * R) continue;
          const scale = Math.hypot(A[j]!, A[j + 1]!, A[j + 2]!); if (scale < 0.02 || this.gone.has(`${g.id}/${k.id}/${i}`)) continue;
          const at = V(x + p.x, y + p.y, z + p.z), kind = kit.height === 6 ? 'rock' : kit.height === 8 ? 'crystal' : 'tree';
          if (kind === 'rock') { const r = scale * 0.92, h = scale * 0.72; if (r < 0.12) continue; const small = h < 0.42; if (small) S.bumps.push({ pos: at, r: r * 0.95, h }); this.near.push({ at, r: r * 0.86, h, kind, mesh: m, i, small }); }
          else { const tall = kit.height * scale / (kind === 'tree' ? 1.4 : 1); this.near.push({ at, r: kind === 'tree' ? clamp(tall * 0.03, 0.1, 0.55) : scale * 0.5, h: tall, kind, mesh: m, i, small: kind === 'tree' ? tall < 5.5 : scale < 0.5 }); }
        }
      }
    }
    void up; this.fixed = S.bumps.length;
  }
  private fixed = 0; private hull: Hull | null = null;
  /** Small ones under the wheels, from the last time anybody looked. They have not moved, or not far. */
  private animals() { for (const b of this.soft) this.sim.bumps.push(b); }
  private sorry = 0;
  private soft: { pos: V3; r: number; h: number }[] = [];
  /** Animals, on their feet or off them. They are as solid as they are heavy. */
  private beasts(c: Ctx, on: Footing, up: V3) {
    const S = this.sim, life = c.life; this.soft.length = 0;
    // The player's own are shouldered aside, however large. They were getting out of the way already.
    for (const q of RIG.pets) {
      if (q.ridden || q.wing) continue; const r = q.steed.half + 0.25, d = V().copy(q.pos).sub(S.pos), y = d.dot(up); if (Math.abs(y) > 2.5) continue; const x = d.dot(S.X(0, a)), z = d.dot(S.X(2, a)), cx = clamp(x, -HW, HW), cz = clamp(z, -HL, HL), l = Math.hypot(x - cx, z - cz); if (l >= r) continue;
      const o = l > 1e-3 ? S.X(0, V()).multiplyScalar((x - cx) / l).addScaledVector(S.X(2, a), (z - cz) / l) : S.X(0, V()).multiplyScalar(Math.sign(x) || 1), v = S.vel.dot(o); q.pos.addScaledVector(o, r - l + 0.05);
      if (v > 1) { S.vel.addScaledVector(o, -v * clamp(q.size * 0.2, 0.15, 0.6)); this.h.bump(Math.min(4, v * 0.4), V().copy(q.pos).addScaledVector(o, -r), V().copy(o).negate(), 'soft'); if (c.time > this.sorry) { this.sorry = c.time + 2; c.audio.steed('call', 1, q.size, 1); } }
    } if (!life?.close.length) return;
    const H = (this.hull ??= {
      at: S.pos, X: V(), Z: V(), hw: HW - 0.12, hl: HL - 0.05, down: 0.95, roof: 1.05, mass: 1500, vel: (p, out) => S.at(p, out),
      knock: (p, n, heavy, v) => { const had = S.hits.length; if (S.knock(p, n, heavy, 0.12) > 1 && S.hits.length > had) S.hits[S.hits.length - 1]!.v = v * Math.sqrt(heavy); },
      shift: (d) => S.pos.add(d), over: (pos, r, h) => { if (this.soft.length < 6) this.soft.push({ pos, r, h }); },
    }); S.X(0, H.X); S.X(2, H.Z); void on;
    plough(life, H, c.time, (s) => { this.h.bump(clamp(s.v * Math.sqrt(s.heavy) * 1.6, s.v > 2 ? 1 : 0, 16), s.at, s.n, 'soft'); aftermath(c, s, 1); if (s.what !== 'nudge') life.startle(s.w.p, 26, 'horn'); });
  }

  /** After them: gets it out of whatever it is in, and tells whatever that was. */
  after(dt: number, on: Footing, c: Ctx, live: boolean) {
    const S = this.sim, p = S.pos, up = S.up(V()), X = S.X(0, V()), Z = S.X(2, V()), R = this.body.def.radius;
    const push = (at: V3, d: V3, deep: number, r: number, what: 'wall' | 'rock' | 'tree', heavy = 1) => { p.addScaledVector(d, deep); const v = S.knock(a.copy(at).addScaledVector(d, -r).addScaledVector(up, -0.25), d, heavy); if (v > 0.9) this.h.bump(v, a.copy(at).addScaledVector(d, -r), d, what); };
    // Walls of every sort. They push things about by the feet, so it lends them a pair.
    for (const [z, r] of DISCS) {
      const at = V().copy(p).addScaledVector(Z, z).addScaledVector(up, -0.45), was = b.copy(at); on.collide(at, r);
      n.copy(at).sub(was); n.addScaledVector(up, -n.dot(up)); const d = n.length(); if (d > 0.004) push(at, n.divideScalar(d).clone(), Math.min(d, 0.6), r, 'wall');
    }
    // The ship: a long box on legs.
    const ship = c.craft;
    if (ship.parked) {
      q.copy(on.quat).invert(); const sp = on.toLocal(ship.pos, V()), sx = V(1, 0, 0).applyQuaternion(ship.quat).applyQuaternion(q), sz = V(0, 0, 1).applyQuaternion(ship.quat).applyQuaternion(q), hx = ship.radius * 0.4, hz = ship.radius * 0.8;
      for (const [z, r] of DISCS) { const at = V().copy(p).addScaledVector(Z, z), rel = a.copy(at).sub(sp), x = rel.dot(sx), w = rel.dot(sz), dx = hx + r - Math.abs(x), dz = hz + r - Math.abs(w); if (dx <= 0 || dz <= 0 || Math.abs(rel.dot(up)) > ship.radius) continue; push(at, dx < dz ? sx.clone().multiplyScalar(Math.sign(x) || 1) : sz.clone().multiplyScalar(Math.sign(w) || 1), Math.min(0.5, dx < dz ? dx : dz), r, 'wall'); }
    }
    // Stones and trees.
    const low = p.length() - R - 0.95;
    for (const s of this.near) {
      if (s.kind === 'rock' && s.small) continue;
      const rel = V().copy(s.at).sub(p), y = rel.dot(up); if (y > 1.6 || y + s.h < -0.55 || s.at.length() - R + s.h < low) continue;
      const x = rel.dot(X), z = rel.dot(Z), cx = clamp(x, -1.12, 1.12), cz = clamp(z, -HL + 0.1, HL - 0.1), ex = x - cx, ez = z - cz, d = Math.hypot(ex, ez); if (d > s.r) continue;
      const nn = d > 1e-3 ? V().copy(X).multiplyScalar(-ex / d).addScaledVector(Z, -ez / d) : V().copy(rel).negate().normalize(); nn.addScaledVector(up, -nn.dot(up)).normalize();
      const at = V().copy(p).addScaledVector(X, cx).addScaledVector(Z, cz), v = -S.at(at, V()).dot(nn);
      if (s.kind !== 'rock' && (s.small || s.kind === 'tree')) { if (v > (s.small ? 2.4 : s.h * s.h * 0.145)) { this.fell(s, S.vel); S.vel.multiplyScalar(1 - clamp(0.015 * s.h + (s.small ? 0 : 0.14), 0, 0.4)); this.h.bump(s.small ? Math.min(v, 3) * 0.8 : 6, at, nn, 'tree'); s.r = -1; continue; } }
      p.addScaledVector(nn, Math.min(s.r - d, 0.4)); if (S.knock(at, nn, 1, s.kind === 'tree' ? 0.1 : 0.2) > 0.9) this.h.bump(v, at, nn, s.kind === 'tree' ? 'tree' : 'rock');
    }
    this.near = this.near.filter((s) => s.r > 0);
    this.beasts(c, on, up);
    if (!live) return;
    this.others(on, c, up, X, Z);
    void dt;
  }
  private others(on: Footing, c: Ctx, up: V3, X: V3, Z: V3) {
    const S = this.sim, p = S.pos, v = S.vel.length(), t = c.time, fwd = V().copy(Z).negate();
    // Loose things go where they are sent.
    for (const x of c.touch.loose.list) {
      const g = x.b, rel = a.copy(g.pos).sub(p), r = g.shape.r, dx = HW + r - Math.abs(rel.dot(X)), dz = HL + r - Math.abs(rel.dot(Z)); if (dx <= 0 || dz <= 0 || Math.abs(rel.dot(up)) > 1.4 || x === c.touch.loose.held) continue;
      const side = dx < dz ? V().copy(X).multiplyScalar(Math.sign(rel.dot(X)) || 1) : V().copy(Z).multiplyScalar(Math.sign(rel.dot(Z)) || 1), rate = S.vel.dot(side) - g.vel.dot(side);
      g.pos.addScaledVector(side, Math.min(dx, dz)); if (rate <= 0.05) continue;
      c.touch.loose.nudge(x); g.vel.addScaledVector(side, rate * 1.15).addScaledVector(up, Math.min(4, rate * 0.22)); g.spin.crossVectors(up, side).multiplyScalar(Math.min(12, rate * 1.6));
      if (rate > 3) { S.vel.multiplyScalar(1 - Math.min(0.12, g.shape.mass / 1500)); this.h.bump(rate * 0.3, g.pos.clone(), side.clone().negate(), 'crate'); }
      if (rate > (x.make.frail ?? 99)) c.touch.loose.smash(x);
    }
    const K = c.armed.others;
    K?.way(p, fwd, S.vel, HW, HL, (what, w, size, at) => { const k = what === 'person' ? 0.05 : clamp(size * 0.05, 0.02, 0.4); S.vel.multiplyScalar(1 - k); this.h.bump(what === 'person' ? Math.min(3, w * 0.2) : Math.min(8, w * 0.12 * size), at.clone(), V().copy(S.vel).negate().normalize(), 'soft'); });
    // People who came for a fight, and things that shoot.
    const F = c.armed.fight;
    if (F && c.walker && v > 3) {
      F.toLocal(c.walker.on.pos.clone().add(V().copy(p).applyQuaternion(on.quat)), b); const mid = b.clone(), Fz = F.dirToLocal(V().copy(fwd).applyQuaternion(on.quat), V()), Fv = F.dirToLocal(V().copy(S.vel).applyQuaternion(on.quat), V()).normalize();
      for (const g of F.near(mid, 3.4)) {
        if (g.dead || K?.knows(g.key) || 'b' in g.key || t - (this.last.get(g.key) ?? -9) < 0.8) continue;
        const rel = V().copy(g.mid).sub(mid), z = rel.dot(Fz), x = Math.sqrt(Math.max(0, rel.x * rel.x + rel.z * rel.z - z * z)); if (Math.abs(z) > HL + g.r || x > HW + g.r) continue;
        this.last.set(g.key, t); g.blow({ damage: v * 5, dir: Fv.clone().setY(0.25).normalize(), at: g.mid.clone(), punch: Math.min(14, v * 0.55), how: 'shove', arm: SMALL_ARM.shove }); S.vel.multiplyScalar(0.93); if ('rig' in g.key && g.r > 0.6 && z > 0) S.knock(V().copy(p).addScaledVector(fwd, HL), Z, clamp(g.r * 0.6, 0.3, 0.9), 0.15); this.h.bump(Math.min(4, v * 0.2), V().copy(p).addScaledVector(fwd, HL), Z.clone(), 'soft');
      }
    }
  }

  private fell(s: Solid, way: V3) {
    s.mesh.getMatrixAt(s.i, m4); const up = V().copy(s.at).normalize(); this.gone.add(`${s.mesh.parent?.id}/${s.mesh.id}/${s.i}`);
    this.down.push({ mesh: s.mesh, i: s.i, from: m4.clone(), axis: V().crossVectors(up, way).normalize(), t: 0, w: 1.4 });
  }
  /** Trees on their way down. */
  settle(dt: number) {
    if (!this.down.length) return;
    this.down = this.down.filter((f) => {
      if (!f.mesh.parent?.parent) return false;
      f.w += dt * (2 + 7 * Math.sin(f.t)); f.t = Math.min(1.5, f.t + f.w * dt); f.from.decompose(a, q, s3); q.premultiply(new THREE.Quaternion().setFromAxisAngle(f.axis, f.t));
      f.mesh.setMatrixAt(f.i, m4.compose(a, q, s3)); f.mesh.instanceMatrix.needsUpdate = true; return f.t < 1.5;
    });
  }
  /** Whether a circle on foot is up against something of this list: nothing here is. */
  forget() { this.near = []; this.asked = 0; this.sim.bumps = []; }
}
