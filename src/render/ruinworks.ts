import * as THREE from 'three';
import { TAU, damp } from '../core/math';
import { DOOR, S, type Piece, type RuinPlan, type Spot } from '../universe/ruinplan';
import { BeamLock, OrderLock, PitchLock, RingLock, WeightLock } from '../universe/ruinpuzzle';
import { COLD, WARM, raise, strike, type StoneSkin } from './ruinstone';
import type { Rays } from './ruinfx';

/** Whatever moves in a ruin: the door, mirrors, weights, rings, lids. */

const block = (x: number, y: number, z: number, sx: number, sy: number, sz: number, k: number, wear = 0.2, b?: number): Piece => ({ t: 'block', x, y, z, r: 0, sx, sy, sz, k, wear, b });
const drum = (y: number, r0: number, r1: number, h: number, k: number, n = 12): Piece => ({ t: 'drum', x: 0, y, z: 0, r: 0, k, r0, r1, h, n, wear: 0.15, broken: false });
const disc = (x: number, y: number, r: number, h: number, k: number): Piece => ({ t: 'drum', x, y, z: 0, r: 0, k, r0: r, r1: r, h, n: 14, wear: 0, broken: false, rz: -Math.PI / 2 });
const mark = (x: number, y: number, z: number, w: number, art: Extract<Piece, { t: 'mark' }>['art'], ch: number, rx = 0): Piece => ({ t: 'mark', x, y, z, r: 0, k: S.slab, w, h: w, art, ch, rx });
/** All at once, for small things. */
export function make(skin: StoneSkin, seed: number, pieces: Piece[]): THREE.Group { const g = raise(skin, seed, pieces, null); let r = g.next(); while (!r.done) r = g.next(); return r.value; }

/** A stone box with a lid that slides off. */
export class Chest {
  readonly group = new THREE.Group();
  private lid: THREE.Group;
  private k = 0;
  open = false;
  constructor(skin: StoneSkin, seed: number, readonly at: Spot, readonly big = false) {
    const s = big ? 1.3 : 1;
    this.group.position.set(at.x, at.y, at.z); this.group.rotation.y = at.r; this.group.scale.setScalar(s);
    this.group.add(make(skin, seed, [block(0, -0.05, 0, 1.5, 0.18, 0.95, S.dark), block(0, 0.1, 0, 1.3, 0.56, 0.76, S.slab, 0.25), block(-0.42, 0.08, 0, 0.1, 0.62, 0.82, S.brass, 0), block(0.42, 0.08, 0, 0.1, 0.62, 0.82, S.brass, 0), mark(0, 0.19, 0.385, 0.4, 'key', 0), { t: 'block', x: 0, y: 0.655, z: 0, r: 0, sx: 1.1, sy: 0.02, sz: 0.56, k: S.void, wear: 0, b: 0 }]));
    this.lid = make(skin, seed + 1, [block(0, 0, 0, 1.42, 0.17, 0.88, S.dark, 0.3), block(0, 0.14, 0, 0.9, 0.09, 0.5, S.dark, 0.3), block(-0.42, -0.01, 0, 0.11, 0.2, 0.91, S.brass, 0), block(0.42, -0.01, 0, 0.11, 0.2, 0.91, S.brass, 0)]);
    this.group.add(this.lid);
    this.pose();
  }
  /** Without the ceremony, for one that was opened some other day. */
  already() { this.open = true; this.k = 1; this.pose(); }
  private pose() { const k = this.k, a = Math.min(1, k * 1.6), b = Math.max(0, k * 1.6 - 0.6); this.lid.position.set(0, 0.67 + 0.05 * Math.sin(Math.min(1, k * 4) * Math.PI) - b * 0.32, -a * 0.52 - b * 0.12); this.lid.rotation.x = -b * 0.95; }
  update(dt: number, time: number, rays: Rays, gain: number) {
    if (this.open && this.k < 1) { this.k = Math.min(1, this.k + dt / 1.1); this.pose(); }
    const { x, y, z } = this.at;
    if (!this.open) { rays.glow(x, y + 0.75, z, 1.1, COLD, (0.05 + 0.03 * Math.sin(time * 1.7 + x)) * gain); return; }
    if (this.k < 1) rays.glow(x, y + 0.9, z, 1.7, WARM, Math.sin(this.k * Math.PI) * 0.9 * gain);
  }
  dispose() { strike(this.group); }
}

/** Everything in front of the door, drawn as its lock has it. */
export class Works {
  readonly group = new THREE.Group();
  private door: THREE.Group;
  private heads: THREE.Group[] = [];
  private turn: number[] = [];
  private rings: THREE.Group[] = [];
  private spins: THREE.Group[] = [];
  private stones: { g: THREE.Group; at: THREE.Vector3 }[] = [];
  /** 0 shut to 1 gone. */
  open = 0;
  /** Seconds since a mistake, and since something was right. */
  wrong = 9; right = 9;
  constructor(private skin: StoneSkin, readonly plan: RuinPlan) {
    const P = plan.Y + DOOR.up, L = plan.lock, add = (pieces: Piece[], x: number, y: number, z: number) => { const g = make(skin, plan.seed + this.group.children.length, pieces); g.position.set(x, y, z); this.group.add(g); return g; };
    this.door = add([block(0, 0, 0, DOOR.w + 0.3, DOOR.h + 0.15, 0.6, S.slab, 0.12), mark(0, 0.65, 0.315, 3, 'chart', 1), block(0, 0.05, 0.02, DOOR.w, 0.35, 0.62, S.brass, 0), block(0, DOOR.h - 0.42, 0.02, DOOR.w, 0.2, 0.62, S.brass, 0)], 0, P, DOOR.z - 0.32);
    if (L instanceof BeamLock) {
      for (const m of L.mirrors) {
        const p = BeamLock.place(m.i, m.j), g = add([disc(-0.07, 0, 0.62, 0.14, S.brass), disc(-0.095, 0, 0.5, 0.19, S.slab), block(0, -0.86, 0, 0.16, 0.3, 0.7, S.brass, 0), block(0, -0.7, -0.68, 0.14, 0.78, 0.09, S.brass, 0), block(0, -0.7, 0.68, 0.14, 0.78, 0.09, S.brass, 0)], p.x, plan.Y + 1.5, p.z);
        this.heads.push(g); this.turn.push(m.turn);
      }
      const f = BeamLock.place(L.from.i, L.from.j), g = add([disc(-0.3, 0, 0.34, 0.6, S.brass), disc(0.26, 0, 0.24, 0.08, S.light), block(0, -0.4, 0, 0.3, 0.2, 0.5, S.brass, 0)], f.x, plan.Y + 1.5, f.z);
      g.rotation.y = -(L.from.way / 8) * TAU;
    } else if (L instanceof WeightLock) {
      for (const w of L.weight) this.stones.push({ g: add([drum(0, 0.3 + w * 0.012, 0.27 + w * 0.012, 0.3 + w * 0.045, S.slab, 14), drum(0.07, 0.325 + w * 0.012, 0.32 + w * 0.012, 0.07, S.brass, 14), mark(0, 0.306 + w * 0.045, 0.24, 0.48, `n${w}`, 0, -Math.PI / 2)], 0, 0, 0), at: new THREE.Vector3(0, -99, 0) });
    } else if (L instanceof RingLock) {
      [2.1, 3.3, 4.5].forEach((R, i) => { const g = add([{ t: 'arc', x: 0, y: 0, z: 0, r: 0, k: i & 1 ? S.slab : S.dark, R, w: 1.06, d: 0.2, a0: 0, a1: TAU, rx: Math.PI / 2, rz: 0 }, mark(0, 0.112, -R + 0.42, 0.84, 'dot', plan.pch + i, -Math.PI / 2), block(0, -0.02, -R, 0.1, 0.135, 1.0, S.brass, 0)], L.mid.x, plan.Y + 0.06, L.mid.z); this.rings.push(g); this.turn.push(L.now[i]!); });
      add([drum(0, 1.45, 1.4, 0.18, S.slab, 20), mark(0, 0.19, 0.9, 1.8, 'eye', 1, -Math.PI / 2)], L.mid.x, plan.Y + 0.02, L.mid.z);
    }
    for (const s of plan.spin) { const g = add([{ t: 'arc', x: 0, y: 0, z: 0, r: 0, k: S.brass, R: s.R, w: s.w, d: s.w * 0.7, a0: 0, a1: TAU, rx: 0, rz: 0 }, disc(s.R - 0.6, 0, 0.6, 1.2, S.dark)], s.x, s.y, s.z); this.spins.push(g); }
    this.group.updateMatrixWorld();
  }
  /** Straight to how things stand, for a place somebody has been before. */
  settle() { const L = this.plan.lock; if (L instanceof BeamLock) L.mirrors.forEach((m, i) => { this.turn[i] = m.turn; }); if (L instanceof RingLock) L.now.forEach((n, i) => { this.turn[i] = n; }); }
  /** `hands` is where a weight goes while it is being carried. */
  update(dt: number, time: number, rays: Rays, hands: THREE.Vector3 | null, night: number, near: number) {
    const { plan, skin } = this, L = plan.lock, G = skin.glow, c = plan.pch, k = damp(7, dt), gain = skin.gain.value, solved = L.done, set = (i: number, v: number) => { G[i]! += (v - G[i]!) * k; };
    this.wrong += dt; this.right += dt;
    const no = this.wrong < 0.9 ? Math.max(0, Math.sin(this.wrong * 21)) * (1 - this.wrong) : 0, yes = Math.exp(-this.right * 1.4), beat = 0.82 + 0.18 * Math.sin(time * 0.9);
    set(0, (0.12 + 0.5 * night + 0.35 * near) * beat + yes * 0.8); set(1, (this.open > 0 ? 1.1 : solved ? 1.4 : 0.22 + 0.25 * near) * beat + no * 1.2); set(2, 0.45 + 0.35 * near + yes * 0.6); set(3, 1);
    // The door goes down, not up: nobody has ever been hurt by a door that goes down.
    this.door.position.y = plan.Y + DOOR.up - this.open * (DOOR.h + 0.1) + (this.open > 0 && this.open < 1 ? Math.sin(time * 47) * 0.008 : 0); this.door.visible = this.open < 1;
    if (L instanceof OrderLock) L.spots.forEach((_, i) => { const n = L.order.indexOf(i); set(c + i, no > 0 ? no * 1.5 : solved || (n >= 0 && n < L.at) ? 1.5 : 0.16 + 0.1 * near); });
    else if (L instanceof BeamLock) {
      L.mirrors.forEach((m, i) => { const by = ((m.turn - this.turn[i]! + 12) % 8) - 4; this.turn[i] = this.turn[i]! + by * damp(9, dt); this.heads[i]!.rotation.y = -(this.turn[i]! / 16) * TAU; });
      const { pts, hit } = L.trace(), y = plan.Y + 1.5, C = hit ? ([0.65, 0.95, 1] as const) : ([1, 0.78, 0.42] as const);
      // Light reaches a turning mirror's neighbour only once it has finished turning.
      const still = L.mirrors.every((m, i) => Math.abs(((m.turn - this.turn[i]! + 12) % 8) - 4) < 0.06);
      const upto = still ? pts.length : Math.min(pts.length, 2);
      for (let i = 0; i + 1 < upto; i++) { const a = pts[i]!, b = pts[i + 1]!, l = Math.hypot(b.x - a.x, b.z - a.z), t = i + 2 === pts.length && !hit ? Math.min(1, 7 / l) : 1; rays.beam(a.x, y, a.z, a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t, 0.085, C, 0.55 * gain); if (i) rays.glow(a.x, y, a.z, 0.75, C, 0.5 * gain); }
      const f = pts[0]!; rays.glow(f.x, y, f.z, 0.9, WARM, 0.6 * gain); set(c, hit && still ? 2 : 0.25);
      if (hit && still) { const e = pts[pts.length - 1]!; rays.glow(e.x, y, e.z + 0.4, 1.5, COLD, 0.8 * gain); }
    } else if (L instanceof PitchLock) L.now.forEach((n, i) => { for (let j = 0; j < 5; j++) set(c + i * 5 + j, j <= n ? (solved ? 1.8 : 0.9) : 0); });
    else if (L instanceof WeightLock) {
      L.pans.forEach((_, i) => { const n = L.load(i), w = L.want[i]!; set(c + i, n === w ? 1.7 : n > w ? 0.1 + 0.9 * Math.max(0, Math.sin(time * 9)) : 0.12 + (n / w) * 0.35); });
      this.stones.forEach((s, i) => {
        const p = L.spot(i), q = new THREE.Vector3(p.x, plan.Y + (p.pan < 0 ? 0.15 : 0.43), p.z);
        if (L.held === i && hands) q.copy(hands);
        if (s.at.y < -50) s.at.copy(q); else s.at.lerp(q, damp(L.held === i ? 16 : 9, dt));
        s.g.position.copy(s.at);
      });
    } else if (L instanceof RingLock) {
      L.now.forEach((n, i) => { const by = ((((n - this.turn[i]!) % 8) + 12) % 8) - 4; this.turn[i] = this.turn[i]! + by * damp(4.5, dt); this.rings[i]!.rotation.y = -(this.turn[i]! / 8) * TAU; set(c + i, solved || n === L.want[i] ? 1.5 : 0.55); });
    }
    plan.spin.forEach((s, i) => { this.spins[i]!.rotation.set(s.tilt + Math.sin(time * 0.05 + i) * 0.12, time * s.rate, time * s.rate * 1.7, 'YXZ'); });
  }
  dispose() { strike(this.group); }
}
