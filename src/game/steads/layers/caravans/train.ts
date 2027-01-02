import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import type { AndroidPose } from '../../../../render/android';
import { ACT, type Walkers } from '../../../../render/crowd';
import { AIRSHIP, CART } from '../../../../render/steads/economy-kit';
import type { Steed } from '../../../../render/steed';
import type { Ware } from '../../../../universe/economy';
import { PACE, along, type Trip } from '../../../../universe/economy-routes';
import { properName } from '../../../../universe/names';
import { PEOPLES, PEOPLE_IDS, kinCast, type PeopleId } from '../../../../universe/peoples';
import { lookQuat } from '../../../flight';
import type { Footing } from '../../../footing';
import type { Mount, Reins } from '../../../ride';
import { V } from '../../../places/open';
import type { Caravans } from './index';

type V3 = THREE.Vector3;
const X = V(), a = V(), b = V(), w = V(), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), ABOUT = new THREE.Quaternion(0, 1, 0, 0), o = { p: V(), on: V() };
/** Anything in the line: how far behind the front it is, how far to the left of the middle, and where that puts it. */
export interface Part { k: 'walker' | 'beast' | 'cart' | 'ship'; d: number; x: number; pos: V3; fwd: V3; up: V3; h: number; at: V3; slope: number; left: number; steed?: Steed; falls?: number; mesh?: THREE.Mesh; spin: number; seed: number; who?: Who; v: number }
export interface Who { name: string; people: PeopleId; cloth: Rgb; trim: Rgb; guard: boolean; child: boolean }
/** How far beyond the end of its track the line may stand. */
const PAST = 26;

/** One caravan, as one sees it. Where it ought to be is a matter of arithmetic; this only draws it, and lets it be stopped. */
export class Train implements Mount {
  readonly carried = true;
  readonly id = 'caravan'; readonly pos = V(); readonly parts: Part[] = []; readonly mode; readonly who: Who; /** Metres gone, by the book and by the feet, less however long somebody has kept them talking. */ u = 0; private u0: number; private t0: number; lag = 0; speed = 0; halt = 0; talking = false; rode = false; private look = { yaw: 0, pitch: 0.12 }; /** What it has on board, and whether anybody has had that off it. */ ware: Ware | null = null; n = 0; robbed = false; fled = 0; /** Hired by the player, and by what name. */ own: string | null = null; guards = 0; seen = false; asked = 0; /** Where it is for anybody asking. */ readonly mid = V(); far = 1e9; private perch = V(); private bell = 1; private first = true; name: string; private sway = 0; duck = 0; cheer = 0; readonly deck = V();
  constructor(readonly W: Caravans, readonly trip: Trip) {
    const r = new Rng(trip.seed), t = trip.track, P = PACE[t.train]; this.mode = t.train; this.t0 = W.clock; this.u0 = trip.there ? t.metres + P.v * (P.rest - trip.left) : t.metres - trip.left * P.v; this.u = this.u0;
    const folk = (n: number): Who => { const q = new Rng(hash32(trip.seed, 0x301, n)), people = trip.from.people && q.chance(0.8) ? trip.from.people : q.pick(PEOPLE_IDS), C = PEOPLES[people].cloth; return { name: properName(q), people, cloth: q.chance(0.35) ? W.paint.a : (q.pick(C) as Rgb), trim: q.pick(C) as Rgb, guard: false, child: false }; };
    this.who = folk(0); this.name = this.mode === 'airship' || this.mode === 'skiff' ? `The ${properName(r)}` : P.name; const f = W.freight(trip); this.ware = f?.ware ?? null; this.n = f?.n ?? 0; this.guards = W.wary ? 2 : r.chance(0.2) ? 1 : 0;
    const add = (k: Part['k'], d: number, x: number, q: Partial<Part> = {}) => { const p: Part = { k, d, x, pos: V(), fwd: V(0, 0, 1), up: V(0, 1, 0), h: 0, at: V(1e9, 0, 0), slope: 0, left: 0, spin: 0, seed: hash32(trip.seed, this.parts.length, 0x9a), v: 0, ...q }; this.parts.push(p); return p; };
    if (this.mode === 'beasts') { const n = W.lean ? 2 : 3 + (trip.seed % 3 === 0 && W.rich ? 1 : 0), L = W.reach * 2 + 1.5; add('walker', 0, 0.2, { who: this.who }); for (let i = 0; i < n; i++) add('beast', 1.6 + W.reach + i * L, (i % 2 ? 1 : -1) * 0.18); add('walker', 1.6 + W.reach + L, W.girth + 0.8, { who: folk(1) }); if (r.chance(0.3)) add('walker', 1.6 + W.reach + L + 0.8, W.girth + 0.75, { who: { ...folk(2), child: true } }); for (let i = 0; i < this.guards; i++) add('walker', i ? n * L + 2.2 : 0.9, i ? -0.4 : -1.5, { who: { ...folk(5 + i), guard: true } }); }
    else if (this.mode === 'carts') { const L = W.reach * 2 + CART.hitch + CART.hl * 2 + 1.7; add('walker', 0, 1.2, { who: this.who }); for (let i = 0; i < (W.lean ? 1 : 2); i++) { add('beast', 0.6 + i * L + W.reach, 0); add('cart', 0.6 + i * L + W.reach * 1.5 + CART.hitch * 0.72 + CART.hl, 0, { mesh: W.cart(this.ware?.cls ?? 'food', trip.seed + i) }); } add('walker', L + 1, -W.girth - 0.75, { who: folk(1) }); for (let i = 0; i < this.guards; i++) add('walker', i ? L * 2 + 0.6 : 2.4, i ? 0.6 : -1.6, { who: { ...folk(5 + i), guard: true } }); }
    else if (this.mode === 'haulers') for (let i = 0; i < (W.lean ? 1 : 2); i++) add('cart', 5 + i * 17, 0, { mesh: W.hauler(trip.seed + i) }); else { add('ship', 0, 0, { mesh: W.flyer(this.mode, this.ware?.cls ?? 'stuff', trip.seed) }); }
  }
  get air() { return PACE[this.mode].air; } get v() { return PACE[this.mode].v; } get metres() { return this.trip.track.metres; }
  /** It has got there. */ get there() { return this.u >= this.metres - 0.5; } get left() { return Math.max(0, (this.metres - this.u) / this.v); }
  /** Nobody is waiting for it any more. */ get over() { const P = PACE[this.mode]; return this.u0 + this.v * (this.W.clock - this.t0) - this.lag > this.metres + P.v * P.rest; }
  /** Still loading. */ get early() { return this.u <= 0; }

  update(dt: number) {
    const W = this.W, c = W.c; if (!dt) return; const due = this.u0 + this.v * (W.clock - this.t0), jump = Math.abs(due - this.lag - this.u) > 40; if (this.halt > 0) this.halt -= dt; const still = this.talking || this.halt > 0 || this.duck > 0; if (still) this.lag += this.v * dt; else this.lag = Math.max(0, this.lag - this.v * 0.3 * dt * (this.air ? 0.3 : 1)); if (jump && !still) this.lag = Math.min(this.lag, 1e9);
    const u = Math.min(this.metres, Math.max(this.u < 0 || this.first ? -1e9 : this.u, due - this.lag)), was = Math.max(0, this.u); this.u = this.talking || this.duck > 0 ? this.u : u; const v = jump || this.first ? 0 : clamp((Math.max(0, this.u) - was) / dt, 0, this.v * 1.5); this.speed += (v - this.speed) * damp(this.air ? 1.2 : 6, dt); if (this.talking || this.halt > 0) this.speed *= 1 - damp(8, dt);
    this.sway += dt; this.fled = Math.max(0, this.fled - dt); this.cheer = Math.max(0, this.cheer - dt); const snap = jump || this.first; this.first = false; const g = Math.max(0, this.u);
    for (const p of this.parts) this.air ? this.fly(p, g, dt, snap) : this.stand(p, g, dt, snap);
    const q = this.parts[this.air ? 0 : this.parts.length >> 1]!; this.mid.copy(q.pos); this.far = this.air ? Math.max(0, q.pos.distanceTo(c.near) - 20) : Math.min(this.mid.distanceTo(c.near), this.parts[0]!.pos.distanceTo(c.near)); if (this.rode) this.sitting();
    if (!this.air && this.far < 90 && this.speed > 0.5 && (this.bell -= dt) < 0) { this.bell = 0.62 + Math.random() * 0.9; if (this.mode !== 'haulers') c.audio.chime(81 + (this.trip.seed % 5) * 2, 0.16 * clamp(1 - this.far / 90, 0, 1), 0.5); }
  }
  /** In line on the ground, each on its own feet. */
  private stand(p: Part, g: number, dt: number, snap: boolean) {
    const W = this.W, t = this.trip.track, R = W.R, way = this.trip.way, s = clamp(g - p.d, -PAST, this.metres + PAST), past = s < 0 ? s : s > this.metres ? s - this.metres : 0; along(t, way > 0 ? s : this.metres - s, o); p.fwd.copy(o.on).multiplyScalar(way); p.up.copy(o.p); X.crossVectors(p.up, p.fwd).normalize();
    // Not through the player’s ship.
    let x = p.x + (this.fled > 0 && p.k === 'walker' ? Math.sin(p.seed) * 6 * smoothstep(0, 1.5, this.fled) : 0); a.copy(p.up).multiplyScalar(R).addScaledVector(p.fwd, past); const P = W.c.parked; if (P) { b.copy(P).setLength(R).sub(a); const ahead = b.dot(p.fwd), aside = b.dot(X), r = W.c.craft.radius + 3; if (Math.abs(ahead) < r + 14 && Math.abs(aside) < r) x += (aside > 0 ? -1 : 1) * r * smoothstep(r + 14, r, Math.abs(ahead)) * clamp(1 - Math.abs(aside) / r + 0.5, 0, 1); }
    a.addScaledVector(X, x).normalize(); const moved = w.copy(a).multiplyScalar(R).distanceToSquared(p.at); if (snap || moved > (this.far < 60 ? 0.04 : 1)) { p.at.copy(w); p.h = W.body.heightAt(a); const L = p.k === 'cart' ? (this.mode === 'haulers' ? 3.4 : 1.6) : W.reach; if (p.k !== 'walker') { const f = (m: number, n: number) => W.body.heightAt(b.copy(w).addScaledVector(p.fwd, m).addScaledVector(X, n).normalize()); p.slope = lerp(p.slope, (f(L, 0) - f(-L, 0)) / (2 * L), snap ? 1 : 0.35); p.left = lerp(p.left, (f(0, 0.6) - f(0, -0.6)) / 1.2, snap ? 1 : 0.35); } }
    a.multiplyScalar(R + p.h + (p.k === 'cart' ? 0.03 : 0)); if (snap) p.pos.copy(a); else { const d = p.pos.distanceTo(a); p.pos.lerp(a, d > 4 ? 1 : damp(14, dt)); } p.up.copy(p.pos).normalize(); p.v = this.speed;
    if (p.steed) { const B = p.steed, k = B.bear, v = p.v * (this.fled > 0 ? 1.4 : 1); k.ahead += (clamp(p.slope, -0.8, 0.8) - k.ahead) * damp(6, dt); k.left += (clamp(p.left, -0.5, 0.5) - k.left) * damp(6, dt); const rest = v < 0.1 && (Math.sin(this.sway * 0.21 + p.seed) > 0.1 || this.there); k.graze += ((rest ? 0.9 : 0) - k.graze) * damp(1.4, dt); k.up += ((v > 0.3 ? 0.12 + 0.06 * Math.sin(this.sway * 1.1 + p.seed) : 0) - k.up) * damp(2, dt); k.yaw += (Math.sin(this.sway * 0.37 + p.seed) * (v < 0.2 ? 0.35 : 0.1) - k.yaw) * damp(1.5, dt); B.step(dt, v, W.walk, W.gallop, 0); B.group.position.copy(p.pos); X.crossVectors(p.up, p.fwd).normalize(); w.crossVectors(X, p.up); B.group.quaternion.setFromRotationMatrix(m4.makeBasis(X, p.up, w)); B.update(); const f = B.falls; if (f !== p.falls) { p.falls = f; const d = p.pos.distanceTo(W.c.near); if (d < 45) { W.c.audio.steed('hoof', 0.5 * (1 - d / 45) ** 1.5, W.size, p.seed); if (d < 30 && Math.random() < 0.5) W.dust(p.pos, 0.35); } } }
    if (p.mesh) { const s2 = p.slope; b.copy(p.fwd).addScaledVector(p.up, s2).normalize(); X.crossVectors(p.up, b).normalize().addScaledVector(p.up, p.left * 0.8).normalize(); w.crossVectors(b, X).normalize(); p.mesh.quaternion.setFromRotationMatrix(m4.makeBasis(X, w, b)); const jog = Math.sin(g * 2.7 + p.d) * 0.012 * Math.min(1, p.v); p.mesh.position.copy(p.pos).addScaledVector(w, jog); p.spin += (p.v * dt) / (this.mode === 'haulers' ? 0.56 : CART.wheel); if (this.mode === 'haulers' && p.v > 1 && Math.random() < dt * 16) W.dust(a.copy(p.pos).addScaledVector(b, -4.5), 1.6); }
  }
  /** Over the country, high enough to miss it, and down to the mast at either end. */
  private fly(p: Part, g: number, dt: number, snap: boolean) {
    const W = this.W, t = this.trip.track, R = W.R, way = this.trip.way, ship = this.mode === 'airship', high = ship ? 150 : 190, far = ship ? 900 : 1100; along(t, way > 0 ? g : this.metres - g, o); p.up.copy(o.p); const e = Math.min(g, this.metres - g), up = smoothstep(0, far, e), end = g < this.metres / 2; b.copy(o.on).multiplyScalar(way); X.crossVectors(p.up, b).normalize();
    // In the axes of the yard it is nearest to: out is away from the place.
    const out = end ? 1 : -1, moor = 1 - smoothstep(0, ship ? 260 : 420, e), side = (ship ? 16.1 : 24) * out; a.copy(p.up).multiplyScalar(R).addScaledVector(X, side * moor).addScaledVector(b, -3 * out * moor).normalize();
    if (snap || !dt || p.at.distanceToSquared(w.copy(a).multiplyScalar(R)) > 900) { p.at.copy(w); let h = W.body.heightAt(a); p.slope = h; for (let i = 1; i <= 4; i++) h = Math.max(h, W.body.heightAt(w.copy(a).multiplyScalar(R).addScaledVector(b, i * 320 * up).normalize())); if (W.body.def.ocean) h = Math.max(h, 0); p.left = h; }
    const base = ship ? 14.9 - 0.35 : (p.mesh?.userData.feet ?? 2), g0 = moor > 0.5 ? (ship ? W.footing(this) : W.body.heightAt(a)) : lerp(p.slope, p.left, up), h1 = g0 + base + (high + (this.trip.seed % 60)) * up + Math.sin(this.sway * 0.5) * (ship ? 0.12 + 1.6 * up : 0.3 * up); if (snap || p.h === 0) p.h = h1; else p.h += (h1 - p.h) * damp(0.9, dt); a.multiplyScalar(R + p.h); if (snap) p.pos.copy(a); else p.pos.lerp(a, damp(5, dt)); p.up.copy(p.pos).normalize();
    p.fwd.copy(b); p.v = this.speed; if (p.mesh) { const roll = Math.sin(this.sway * 0.43) * (ship ? 0.022 : 0.01), pitch = Math.sin(this.sway * 0.31 + 1) * 0.014; b.copy(p.fwd).addScaledVector(p.up, pitch).normalize(); X.crossVectors(p.up, b).normalize().addScaledVector(p.up, roll).normalize(); w.crossVectors(b, X).normalize(); p.mesh.quaternion.setFromRotationMatrix(m4.makeBasis(X, w, b)); p.mesh.position.copy(p.pos); this.deck.set(0.75, AIRSHIP.deck, 1.5).applyQuaternion(p.mesh.quaternion).add(p.pos); }
  }

  /** Puts its people in the crowd. Returns how many there are in it now. */
  people(walkers: Walkers, n: number, most: number, from: V3, t: number): number {
    for (const p of this.parts) {
      if (p.k !== 'walker' || n >= most) continue; const q = p.who!, i = n++, A = walkers.act!, k = i * ACT, near = p.pos.distanceTo(this.W.c.near), face = near < 6 && this.speed < 0.3 ? a.copy(this.W.c.near).sub(p.pos) : a.copy(p.fwd); face.addScaledVector(p.up, -face.dot(p.up)).normalize();
      b.copy(p.pos).sub(from).toArray(walkers.pos, i * 3); face.toArray(walkers.dir, i * 3); p.up.toArray(walkers.up, i * 3); walkers.speed[i] = this.speed * (this.fled > 0 ? 2 : 1); walkers.seed[i] = p.seed; walkers.scale![i] = q.child ? 0.66 : 0.94 + (p.seed % 13) / 100; walkers.cast![i] = kinCast(q.people); walkers.uniform!.set(q.cloth, i * 3); walkers.trim!.set(q.trim, i * 3); A.fill(0, k, k + ACT); walkers.tumble!.fill(0, i * 5, i * 5 + 5);
      if (p === this.parts[0] && this.W.dark && !(this.duck > 0 || this.cheer > 0 || this.robbed)) { A[k] = -0.36; A[k + 1] = 1.24; A[k + 2] = -0.4; A[k + 3] = 1; }
      else if (this.duck > 0) { A[k] = 0.16; A[k + 1] = 1.25; A[k + 2] = -0.1; A[k + 3] = 1; A[k + 4] = -0.16; A[k + 5] = 1.25; A[k + 6] = -0.1; A[k + 7] = 1; A[k + 8] = 0.9; A[k + 9] = 0.4; }
      else if (this.cheer > 0) { const y = Math.sin(t * 9 + i) * 0.1; A[k] = 0.26; A[k + 1] = 1.95 + y; A[k + 2] = -0.1; A[k + 3] = 1; A[k + 4] = -0.26; A[k + 5] = 1.95 - y; A[k + 6] = -0.1; A[k + 7] = 1; }
      else if (this.robbed && this.asked > 0) { A[k] = 0.3; A[k + 1] = 1.75; A[k + 2] = -0.15; A[k + 3] = 1; A[k + 4] = -0.3; A[k + 5] = 1.75; A[k + 6] = -0.15; A[k + 7] = 1; } else if (q.guard) { /* a long stick, which is not there, held across */ A[k] = 0.18; A[k + 1] = 1.16; A[k + 2] = -0.2; A[k + 3] = 0.8; A[k + 4] = -0.14; A[k + 5] = 1.0; A[k + 6] = -0.24; A[k + 7] = 0.8; }
      else if (this.speed < 0.1 && (p.seed + Math.floor(t / 7)) % 3 === 0) { const y = Math.sin(t * 2.4 + i) * 0.09; A[k] = 0.16; A[k + 1] = 1.05 + y; A[k + 2] = -0.4; A[k + 3] = 1; A[k + 4] = -0.14; A[k + 5] = 1.0 - y; A[k + 6] = -0.4; A[k + 7] = 1; A[k + 9] = 0.14; }
    }
    return n;
  }

  // ---- With the player along
  /** The last in the line, so that nobody’s neck is in the view. */
  private get back() { for (let i = this.parts.length; i--; ) if (this.parts[i]!.k === 'beast' && this.parts[i]!.steed?.ready) return this.parts[i]; return undefined; }
  private sitting() { const C = this.parts.find((p) => p.k === 'cart' || p.k === 'ship'); if (this.air) { this.perch.copy(this.deck); this.pos.copy(this.deck); q1.copy(C!.mesh!.quaternion); } else if (C) { this.perch.set(...CART.seat).applyQuaternion(C.mesh!.quaternion).add(C.mesh!.position); this.pos.copy(C.pos); } else { const B = this.back; if (B) { this.pos.copy(B.pos); } else this.pos.copy(this.parts[0]!.pos); } }
  /** Whether there is anywhere to sit. */ get room() { return this.mode === 'skiff' ? false : this.mode === 'beasts' ? !!this.back : true; }
  get parting() { return this.air ? (this.there || this.early ? 'Climb down' : 'Go down the rope') : 'Get off'; }
  taken(by: boolean) { this.rode = by; if (by) { this.look.yaw = 0; this.sitting(); if (this.mode === 'beasts') { const B = this.back; if (B?.steed) B.steed.dress({ ...this.W.tack(this.trip.seed), saddle: true }); } } }
  drive(_dt: number, k: Reins) { this.look.yaw -= k.yaw; this.look.pitch = clamp(this.look.pitch - k.pitch, -0.9, 1.1); if (k.input.pressed('Space') && !this.W.busy) this.W.doze(this); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) {
    const p = this.parts.find((q) => (this.mode === 'beasts' ? q === this.back : q.k === 'cart' || q.k === 'ship')) ?? this.parts[0]!, up = p.up, f = a.copy(p.fwd).applyAxisAngle(up, this.look.yaw).clone(), r = X.crossVectors(f, up).normalize().clone(); f.applyAxisAngle(r, -this.look.pitch); const mid = b.copy(this.perch.lengthSq() > 1 && this.mode !== 'beasts' ? this.perch : p.pos).addScaledVector(up, this.air ? 1.5 : this.mode === 'beasts' ? (p.steed?.back ?? 1.5) + 0.8 : this.mode === 'haulers' ? 2.6 : 0.75).clone(), most = this.air ? 4.4 : this.mode === 'haulers' ? 11 : 5.6, eye = w, /* Past the side of the hood, or there is nothing but hood. */ cart = this.mode === 'carts'; let d = most; for (; d > 1; d -= 0.6) { eye.copy(mid).addScaledVector(f, -d).addScaledVector(up, cart ? 1 : 0.5); if (cart) eye.addScaledVector(r, (d / most) * 2.1);  if (!on.blocked(eye)) break; }
    const low = this.W.R + this.W.body.heightAt(X.copy(eye).normalize()) + 0.6; if (eye.length() < low) eye.setLength(low); lookQuat(X.copy(mid).addScaledVector(f, 12).sub(eye), up, quat); pos.copy(eye).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  private calm(pose: AndroidPose) { pose.speed = 0; pose.forward = 1; pose.strafe = 0; pose.grounded = true; pose.vy = 0; pose.jet = pose.swim = false; pose.crouch = 0; pose.carry = 0; pose.sit = 0; pose.ride = undefined; pose.lookYaw = clamp(((this.look.yaw + Math.PI * 5) % TAU) - Math.PI, -1.2, 1.2); pose.lookPitch = clamp(-this.look.pitch * 0.5, -0.5, 0.5); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing): boolean {
    this.calm(pose); if (this.mode === 'haulers') { pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); return false; }
    if (this.mode === 'beasts') { const B = this.back?.steed; if (!B) return false; B.seat(pos, quat); pos.applyQuaternion(B.group.quaternion).add(B.group.position); quat.premultiply(B.group.quaternion).multiply(ABOUT); pos.addScaledVector(a.set(0, 1, 0).applyQuaternion(quat), -0.385); pose.ride = { k: 1, wide: B.half, broad: B.broad, lean: 0, fore: 0, whoop: 0 }; }
    else { const p = this.parts.find((q) => q.k === 'cart' || q.k === 'ship')!; quat.copy(p.mesh!.quaternion).multiply(ABOUT); pos.copy(this.perch); if (!this.air) { pose.sit = 1; pos.addScaledVector(p.up, -0.52); } else quat.multiply(q1.setFromAxisAngle(a.set(0, 1, 0), clamp(this.look.yaw, -2.4, 2.4))); }
    pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); return true;
  }
  off(on: Footing) { const p = this.parts.find((q) => q.k === 'cart' || q.k === 'ship') ?? this.back ?? this.parts[0]!; X.crossVectors(p.up, p.fwd).normalize(); const y = this.air && (this.there || this.early) ? this.W.ashore(this) : null, q = V().copy(y ?? p.pos); if (!y) q.addScaledVector(X, this.air ? 3 : this.W.girth + 1.3); on.setHeight(q, Math.max(on.floor(q), this.W.body.heightAt(a.copy(q).normalize())) + 0.05); return q; }
  prompts(): [string, string][] { return [...(this.there || this.W.busy ? [] : [['Space', `Sleep until ${this.trip.to.name}`] as [string, string]])]; }
}
