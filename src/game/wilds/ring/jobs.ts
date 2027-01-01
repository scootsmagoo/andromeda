import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../../../core/math';
import type { Mold } from '../../../render/wilds/deep-skin';
import type { Ring } from '../../../render/wilds/ring';
import { gate, lump, plug } from '../../../render/wilds/ring-things';
import type { Foe } from '../../combat';
import type { Shot } from '../../../render/ordnance';
import type { WildCtx } from '../kit';
import { ARCH, BELLWETHER, ENGINE, ENGINES, FANS, R, RIM, SOCKET, SUN_R, TOWNS, blade, bore, near, riverSlope, riverY } from './plan';
import type { RingSound } from './sound';
import { FLAME_OUT, FLOOD, FLOOD_LOST, GATE_DOWN, HOOK, type Line } from './words';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), e = V(), still = V(), q0 = new THREE.Quaternion();
export interface Sight { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }
export type Goal = { title: string; step: string };
/** What the jobs are done with. Points are ring axes unless it says otherwise. */
export interface Core {
  readonly c: WildCtx; readonly ring: Ring; readonly snd: RingSound;
  /** The ship: where, where last frame, how fast. */ readonly p: V3; readonly was: V3; readonly v: V3; readonly lively: boolean;
  tell(l: Line | readonly Line[], first?: boolean): void; done(what: string): void; light(i: number): void; quake(k: number): void; km(p: V3): string;
}
const AMBER = '#f2b96b', BLUE = '#8fd0ff';
const foe = (id: string, name: string, kind: string, radius: number, hull: number): Foe => ({ id: `wild:ring-${id}`, name, kind, pos: V(), vel: V(), radius, side: -1, hull, hullMax: hull, shield: 0, shieldMax: 0, hostile: false });
/** Something that can be got on with, one at a time. */
export interface Job { readonly foes: readonly Foe[]; update(dt: number): void; struck?(i: number): void; gap?(p: V3, g: number): number; goal(): Goal; sights(out: Sight[]): void; act?(): { label: string; do(): void } | null; limit?(p: V3): number; prompts?(): [string, string][]; readonly busy: boolean }
const none: readonly Foe[] = [];

/** What is made once and stands about: ice, the gate, the bandstand. */
export class Props {
  readonly ice: THREE.Mesh[] = []; readonly gate = new THREE.Group(); readonly leaf: THREE.Mesh; readonly pins: THREE.Mesh[] = []; readonly stand: THREE.Mesh; private geos: THREE.BufferGeometry[] = []; readonly gateTh = 0.62; readonly leafAt = { y: 232, v: 0 }; readonly home = V(); readonly homeQ = new THREE.Quaternion();
  constructor(r: Ring) {
    const mat = r.S.make({ paint: 'gloss = 0.5;' }), cold = r.S.make({ paint: 'gloss = 0.9; amb = 1.3; own += col * 0.16;' }), mesh = (m: Mold, k: THREE.Material) => { const g = m.done() as THREE.BufferGeometry; this.geos.push(g); return new THREE.Mesh(g, k); };
    for (let i = 0; i < 5; i++) { const m = mesh(lump(i), cold); m.visible = false; this.ice.push(m); r.works[0]!.group.add(m); m.position.set((i % 2 ? 1 : -1) * 50, (i % 3 - 1) * 55, ICE[i]!); m.rotation.set(i, i * 2, i * 3); m.scale.setScalar(ICE_R); }
    const G = gate(); this.gate.add(mesh(G.towers, mat), (this.leaf = mesh(G.leaf, mat))); r.stand(this.gate, this.gateTh, riverY(this.gateTh), 0, Math.atan(riverSlope(this.gateTh))); r.props.add(this.gate);
    for (let i = 0; i < 4; i++) { const g = new THREE.IcosahedronGeometry(34, 1), n = g.attributes.position!.count; g.setAttribute('aCol', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, k) => [1, 0.45, 0.1, 1.6][k % 4]!), 4)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); this.geos.push(g); const m = new THREE.Mesh(g, mat); m.position.set(0, 512, (i - 1.5) * 270); m.visible = false; this.pins.push(m); this.gate.add(m); }
    const t = TOWNS[BELLWETHER]!; this.stand = mesh(plug(), mat); r.stand(this.stand, t.th, t.y, r.floor(t.th, t.y) + 52); this.home.copy(this.stand.position); this.homeQ.copy(this.stand.quaternion); r.props.add(this.stand); this.leaf.position.y = this.leafAt.y;
  }
  /** Where something of the gate's is, ring axes. */
  at(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.gate.quaternion).add(this.gate.position); }
  gap(r: Ring, p: V3, g: number) {
    b.copy(p).sub(this.gate.position); if (b.lengthSq() < 9e6) { b.applyQuaternion(q0.copy(this.gate.quaternion).invert()); const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => { const X = Math.abs(b.x - x) - hx, Y = Math.abs(b.y - y) - hy, Z = Math.abs(Math.abs(b.z) - z) - hz; return X > 0 || Y > 0 || Z > 0 ? Math.hypot(Math.max(0, X), Math.max(0, Y), Math.max(0, Z)) : Math.max(X, Y, Z); }; g = Math.min(g, box(0, 310, 620, 118, 320, 108), box(0, 545, 0, 36, 26, 540), box(0, this.leafAt.y + 130, 0, 30, 132, 536)); }
    if (this.ice[0]!.visible || this.ice[4]!.visible || this.ice[2]!.visible) { r.intoWorks(0, p, d); if (Math.hypot(d.x, d.y) < 700) for (const m of this.ice) if (m.visible) g = Math.min(g, d.distanceTo(m.position) - m.scale.x * 0.8); } return g;
  }
  dispose() { for (const g of this.geos) g.dispose(); }
}
const ICE = [-1950, -1050, -100, 850, 1800] as const, ICE_R = 285;

/** Old Wheezer: full of ice. */
export class Cork implements Job {
  readonly foes = ICE.map((_, i) => foe(`ice-${i}`, 'Blue ice', 'Forty years of it', ICE_R * 0.9, 90)); private cough = 0; private ok = false; readonly mouth: V3;
  constructor(private k: Core, private x: Props) { this.mouth = k.ring.fromWorks(0, V(0, 0, -ENGINE.long / 2 - 200), V()); this.foes.forEach((f, i) => { x.ice[i]!.visible = true; k.ring.toWorld(k.ring.fromWorks(0, x.ice[i]!.position, a), f.pos); }); }
  get left() { return this.foes.filter((f) => f.hull > 0).length; }
  get busy() { return this.k.ring.intoWorks(0, this.k.p, a).length() < 9000; }
  struck(i: number) {
    const f = this.foes[i]!, m = this.x.ice[i]!, c = this.k.c; m.scale.setScalar(ICE_R * (0.72 + 0.28 * Math.max(0, f.hull / f.hullMax))); this.k.snd.s.tone(1900 + Math.random() * 900, 900, 0.09, 0.07, { type: 'triangle', wet: 0.5 }); if (f.hull > 0) return;
    m.visible = false; for (let n = 0; n < 7; n++) c.ord.hullHit(a.copy(f.pos).add(b.randomDirection().multiplyScalar(ICE_R * 0.6)).clone(), still, 5); c.ord.blast(f.pos.clone(), still, 60, 0.6); c.shake(0.3); this.k.snd.s.air(5200, 700, 0.9, 0.5, { q: 1.2 }); for (let n = 0; n < 7; n++) this.k.snd.s.tone(1500 + Math.random() * 2400, 1200, 0.25, 0.06, { at: n * 0.06 + Math.random() * 0.05, type: 'triangle', wet: 0.6 });
    if (this.left) c.say('Ice cleared', `${this.left} ${this.left === 1 ? 'lump' : 'lumps'} left in the engine`);
  }
  update(dt: number) {
    const k = this.k, r = k.ring; if (this.left || this.ok) return; if (!this.cough) { k.snd.s.tone(50, 90, 0.5, 0.5, { type: 'sawtooth' }); k.snd.s.tone(50, 80, 0.5, 0.5, { at: 0.8, type: 'sawtooth' }); k.snd.ignite(); k.c.say('The engine is starting', 'Hold on'); } this.cough += dt; r.works[0]!.on.value = 0.12 * Math.max(0, Math.sin(this.cough * 8)); k.c.shake(0.02); if (this.cough < 2) return; this.ok = true; k.light(0); k.done('cork');
    // Anybody still inside is on their way.
    r.intoWorks(0, k.p, a); if (Math.hypot(a.x, a.y) < bore(a.z) + 60 && Math.abs(a.z) < ENGINE.long / 2 + 400) { const f = k.c.flight, out = r.dirWorld(d.set(0, 0, 1).applyQuaternion(r.works[0]!.group.quaternion), d); f.vel.copy(out).multiplyScalar(2400); f.boost = 1; f.shake = 1; k.c.shake(1); k.c.announce('Cleared', 'So were you', 2.5); }
  }
  goal() { return { title: 'Old Wheezer', step: this.left ? this.busy ? `Shoot the ice out of the middle of the engine: ${this.left} left` : 'Fly to Old Wheezer, the engine on the edge, and in at the open end' : 'The engine is starting' }; }
  sights(out: Sight[]) { if (!this.busy) out.push({ key: 'wild:ring-e0', pos: this.k.ring.toWorld(this.mouth, V()), label: 'Old Wheezer', sub: `Blocked with ice, ${this.k.km(this.mouth)}`, css: BLUE, edge: true }); else for (const f of this.foes) if (f.hull > 0) { out.push({ key: 'wild:ring-ice', pos: f.pos, label: 'Ice', css: BLUE, edge: true }); break; } }
}

/** The Three Sisters: a turbine to be threaded, three times over. */
export class Fans implements Job {
  readonly foes = none; readonly turn = [0.3, 0.9, 0.1]; readonly rate = [0.22, 0.4, 0.6]; readonly through = [false, false, false]; private knocks = [0, 0, 0]; private z = 0; private in = false; private sore = 0; readonly mouth: V3; private out: V3;
  constructor(private k: Core) { const r = k.ring; this.mouth = r.fromWorks(1, V(0, 0, -ENGINE.long / 2 - 200), V()); this.out = r.fromWorks(1, V(0, 0, ENGINE.long / 2 + 200), V()); }
  get busy() { return this.k.ring.intoWorks(1, this.k.p, a).length() < 8000; }
  get left() { return this.through.filter((t) => !t).length; }
  update(dt: number) {
    const k = this.k, r = k.ring, w = r.works[1]!; this.sore -= dt; for (let i = 0; i < 3; i++) { this.turn[i]! += this.rate[i]! * dt * (this.through[i] ? 9 : 1) * (i === 1 ? -1 : 1); w.fans[i]!.rotation.z = this.turn[i]!; }
    r.intoWorks(1, k.p, a); r.intoWorks(1, k.was, b); const q = Math.hypot(a.x, a.y), inside = q < bore(a.z) + 30 && Math.abs(a.z) < ENGINE.long / 2 + 300;
    if (inside && this.in && b.distanceTo(a) < 1500) for (let i = 0; i < 3; i++) { const z = FANS[i]!; if (this.through[i] || (a.z - z) * (b.z - z) > 0 || a.z === b.z) continue; const t = (z - b.z) / (a.z - b.z), x = lerp(b.x, a.x, t), y = lerp(b.y, a.y, t), way = Math.sign(a.z - b.z);
      if ((Math.hypot(x, y) < 66 || blade(Math.atan2(y, x), this.turn[i]!)) && this.knocks[i]!++ < 2) {
        // Off the blade, and back the way it came, a little.
        const f = k.c.flight, n = r.dirWorld(d.set(0, 0, -way).applyQuaternion(w.group.quaternion), d); f.pos.copy(r.toWorld(r.fromWorks(1, e.set(x, y, z - way * (f.perf.radius + 30)), e), e)); r.toLocal(f.pos, k.p); f.vel.multiplyScalar(0.15).addScaledVector(n, 130); f.throttle *= 0.3; if (this.sore < 0) { k.c.hurt(5, e.copy(f.pos).addScaledVector(n, -20)); k.c.say('You hit a blade', this.knocks[i]! > 1 ? 'It is coming loose. Go at it again' : 'Wait for a gap, then go through it'); this.sore = 1; } f.shake = 1; k.snd.s.tone(190, 150, 1.6, 0.5, { wet: 0.8 }); k.snd.s.tone(512, 500, 1.2, 0.14, { wet: 0.8 }); break;
      }
      this.through[i] = true; k.c.shake(0.35); k.snd.s.air(200, 1900, 1.1, 0.6); k.snd.s.tone(110 * (1 + i * 0.25), 220 * (1 + i * 0.25), 2.4, 0.3, { soft: 0.5, wet: 0.5, type: 'triangle' }); k.c.say(['First', 'Second', 'Third'][2 - this.left] + ' fan turning', this.left ? `${this.left} to go` : 'All three');
    }
    this.in = inside; this.z = a.z; if (!this.left) { k.light(1); k.done('fans'); k.snd.ignite(); }
  }
  goal() { return { title: 'The Three Sisters', step: !this.busy ? 'Fly to the Three Sisters, on the other edge' : `Fly right through the engine, between the blades of all three fans: ${this.left} to go` }; }
  sights(out: Sight[]) { const r = this.k.ring; if (!this.busy) out.push({ key: 'wild:ring-e1', pos: r.toWorld(this.mouth, V()), label: 'The Three Sisters', sub: `Fans stuck, ${this.k.km(this.mouth)}`, css: BLUE, edge: true }); else if (!this.in) { const near_ = this.k.p.distanceTo(this.mouth) < this.k.p.distanceTo(this.out) ? this.mouth : this.out; out.push({ key: 'wild:ring-e1', pos: r.toWorld(near_, V()), label: 'Way in', css: BLUE, edge: true }); } else { let w = -1; for (let i = 0; i < 3; i++) if (!this.through[i] && (w < 0 || Math.abs(FANS[i]! - this.z) < Math.abs(FANS[w]! - this.z))) w = i; if (w >= 0) out.push({ key: 'wild:ring-fan', pos: r.toWorld(r.fromWorks(1, a.set(0, 0, FANS[w]!), a), V()), label: 'Fan', sub: 'Go between the blades', css: BLUE, edge: true }); } }
}

/** All the water there is, on its way to Overlook. */
export class Flood implements Job {
  readonly foes = [0, 1, 2, 3].map((i) => foe(`pin-${i}`, 'Gate catch', 'Rusted shut', 46, 60)); private t = -5; private T = 92; private from = 1.66; private down = -1; private told = false; private roar = 0; readonly busy = true; readonly at: V3;
  constructor(private k: Core, private x: Props) { this.at = x.at(V(0, 400, 0), V()); this.foes.forEach((f, i) => { x.pins[i]!.visible = true; k.ring.toWorld(x.at(x.pins[i]!.position, a), f.pos); }); }
  get left() { return this.foes.filter((f) => f.hull > 0).length; }
  get wait() { return Math.max(0, this.T - Math.max(0, this.t)); }
  struck(i: number) { const f = this.foes[i]!, c = this.k.c; if (f.hull > 0) { this.k.snd.s.tone(700, 650, 0.3, 0.1, { wet: 0.5 }); return; } this.x.pins[i]!.visible = false; c.ord.blast(f.pos.clone(), still, 34, 0.9); this.k.snd.s.tone(330, 120, 0.7, 0.4, { type: 'square', wet: 0.6 }); c.shake(0.25); if (this.left) c.say('Catch gone', `${this.left} left`); else { this.down = 0; this.k.snd.s.tone(70, 30, 1.2, 0.5, { type: 'sawtooth' }); } }
  update(dt: number) {
    const k = this.k, s = k.ring.L.u.uSurge!.value as THREE.Vector4, L = this.x.leafAt; if (!this.told) { this.told = true; k.quake(1); k.tell(FLOOD, true); } if (!k.lively && this.down < 0) return; this.t += dt; if (this.t < 0) return;
    const g = this.x.gateTh + 0.012; if (this.down >= 0) { this.down += dt; if (L.y > 0) { L.v += 260 * dt; L.y = Math.max(0, L.y - L.v * dt); if (!L.y) { k.c.shake(k.p.distanceTo(this.at) < 9000 ? 1 : 0.3); k.snd.s.tone(44, 26, 2.4, 0.9); k.snd.s.air(900, 120, 1.6, 0.6); } } }
    const hit = this.down >= 0 && L.y <= 0, f = clamp(this.t / this.T, 0, 1); let th = lerp(this.from, g, f); if (hit) { this.t = Math.max(this.t, this.T - 5); th = lerp(this.from, g, clamp(this.t / this.T, 0, 1)); } s.set(th, 125 * smoothstep(0, 6, this.t), 0.035, 0);
    k.ring.toWorld(k.ring.place(th, riverY(th), 60, a), a); const c = k.p.distanceTo(k.ring.place(th, riverY(th), 60, b)); if (c < 12e3) { k.c.shake(0.05 * dt * 60 * (1 - c / 12e3) * 0.3); if ((this.roar -= dt) < 0) { this.roar = 0.8; const v = (1 - c / 12e3) ** 2 * 0.5; k.snd.s.air(260, 120, 1.5, v, { soft: 0.4 }); k.snd.s.tone(38, 31, 1.4, v * 0.7); } }
    if (this.t < this.T) return;
    if (hit) { s.y = 0; (this.k.ring.L.u.uWave!.value as THREE.Vector4).z += 16; k.c.shake(0.8); k.snd.s.air(1400, 200, 3, 0.9, { soft: 0.1 }); k.tell(GATE_DOWN, true); k.c.announce('The Long Gate held', 'The water has gone over the edge', 4); k.done('flood'); return; }
    // Missed it. It was only carpets. There is always more where that came from.
    k.tell(FLOOD_LOST, true); k.quake(0.6); this.from = 1.12; this.T = 62; this.t = -6; s.y = 0;
  }
  goal() { return { title: 'The Long Gate', step: this.down >= 0 ? 'The gate is coming down' : `Shoot the ${this.left === 4 ? 'four' : this.left} catches off the Long Gate. ${this.t > 0 ? `The water gets there in ${Math.ceil(this.wait)} seconds` : 'The water is coming'}` }; }
  sights(out: Sight[]) { const far = this.k.p.distanceTo(this.at) > 7000; if (far) out.push({ key: 'wild:ring-gate', pos: this.k.ring.toWorld(this.at, V()), label: 'The Long Gate', sub: `Get there first, ${this.k.km(this.at)}`, css: AMBER, edge: true }); else for (const f of this.foes) if (f.hull > 0) out.push({ key: f.id, pos: f.pos, label: 'Catch', css: AMBER, edge: true }); if (this.t > 0) { const s = this.k.ring.L.u.uSurge!.value as THREE.Vector4; out.push({ key: 'wild:ring-wave', pos: this.k.ring.toWorld(this.k.ring.place(s.x, riverY(s.x), 160, a), V()), label: 'The water', css: '#ff9c7a' }); } }
}

/** The bandstand, which is a part of Big Loud, and is going back. */
export class Tow implements Job {
  readonly foes = none; private on = false; private v = V(); private set = 0; private from = V(); private fromQ = new THREE.Quaternion(); private loose = 0; readonly hole: V3; private holeQ = new THREE.Quaternion(); private said = false; readonly LONG = 180;
  constructor(private k: Core, private x: Props) { const r = k.ring; this.hole = r.fromWorks(2, V(SOCKET[0] + 10, SOCKET[1], SOCKET[2]), V()); this.holeQ.copy(r.works[2]!.group.quaternion).multiply(q0.setFromAxisAngle(a.set(0, 0, 1), -Math.PI / 2)); }
  get busy() { return this.on || this.set > 0; }
  private get at() { return this.x.stand.position; }
  act() {
    if (this.set) return null; if (this.on) return { label: 'Let go of it', do: () => { this.on = false; this.loose = 0; this.v.copy(this.k.v); this.k.c.say('Rope off', 'Fly close to the bandstand to hook it again'); } };
    return this.k.p.distanceTo(this.at) < 900 ? { label: 'Hook the bandstand', do: () => { this.on = true; this.v.set(0, 0, 0); this.k.snd.s.tone(240, 480, 0.3, 0.3, { wet: 0.4 }); this.k.snd.s.tone(90, 70, 0.6, 0.4, { at: 0.2 }); this.k.c.shake(0.3); if (!this.said) { this.said = true; this.k.tell(HOOK, true); } } } : null;
  }
  update(dt: number) {
    const k = this.k, r = k.ring, p = this.at, m = this.x.stand; if (this.set > 0) { this.set += dt; const q = smoothstep(0, 1.6, this.set); p.copy(this.from).lerp(this.hole, q); p.addScaledVector(r.up(this.hole, a), 90 * Math.sin(q * Math.PI)); m.quaternion.copy(this.fromQ).slerp(this.holeQ, q); if (this.set > 1.7) { m.position.copy(this.hole); m.quaternion.copy(this.holeQ); k.snd.s.tone(80, 40, 1.4, 0.8); k.c.shake(0.7); k.light(2); k.done('plug'); k.snd.ignite(); } return; }
    if (!this.on && p.equals(this.x.home)) return;
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, up = r.up(p, a); for (let i = 0; i < n; i++) {
      this.v.addScaledVector(up, -26 * h).multiplyScalar(Math.exp(-h * (this.on ? 0.03 : 0.1))); p.addScaledVector(this.v, h); if (this.on) { b.copy(k.p).addScaledVector(k.v, -dt * (1 - (i + 1) / n)); d.copy(p).sub(b); const l = d.length(); if (l > this.LONG) { d.multiplyScalar(1 / l); p.copy(b).addScaledVector(d, this.LONG); const out = e.copy(this.v).sub(k.v).dot(d); if (out > 0) this.v.addScaledVector(d, -out); } }
    }
    // Not through the ground, nor the wall: it slides up over whatever it meets.
    const g = r.gap(p); if (g < 75) { p.addScaledVector(up, Math.min(75 - g, 400)); const down = this.v.dot(up); if (down < 0) this.v.addScaledVector(up, -down); this.v.multiplyScalar(Math.exp(-dt * (this.on ? 0.8 : 4))); if (this.on && g < 40 && this.v.length() > 120) { k.c.ord.hullHit(r.toWorld(p, e).clone(), still, 3); k.c.shake(0.02); } }
    e.copy(this.on ? d.copy(k.p).sub(p).normalize() : up); q0.setFromUnitVectors(d.set(0, 1, 0).applyQuaternion(m.quaternion), e); m.quaternion.premultiply(new THREE.Quaternion().slerp(q0, damp(4, dt))).normalize();
    if (!this.on) { this.loose += dt; if (Math.hypot(p.x, p.z) > R + 3000 || Math.abs(p.y) > 30e3 || (this.loose > 90 && k.p.distanceTo(p) > 15e3)) { p.copy(this.x.home); m.quaternion.copy(this.x.homeQ); this.v.set(0, 0, 0); k.tell(['Bellwether', 'Your bandstand’s come back. We’ve put it where it was. Do have another go.', 5]); } return; }
    if (p.distanceTo(this.hole) < 420) { this.set = 0.001; this.on = false; this.from.copy(p); this.fromQ.copy(m.quaternion); k.c.say('In it goes'); }
  }
  rope(out: (p: V3, q: V3, sag: number) => void) { if (this.on) out(this.k.p, a.copy(this.at).add(b.set(0, 58, 0).applyQuaternion(this.x.stand.quaternion)), 4); }
  limit() { return this.on ? 560 : Infinity; }
  goal() { const k = this.k; return this.set ? { title: 'Big Loud', step: 'Mind your ears' } : this.on ? { title: 'Big Loud', step: k.p.distanceTo(this.hole) < 7000 ? 'Lower the bandstand into the socket on top of the engine' : 'Tow the bandstand to Big Loud, up over the edge' } : { title: 'Big Loud', step: k.p.distanceTo(this.at) < 5000 ? 'Fly close to the bandstand and press L to hook it' : 'Fly to the bandstand at Bellwether. It is a part of the engine' }; }
  sights(out: Sight[]) { const r = this.k.ring; if (this.set) return; if (this.on) out.push({ key: 'wild:ring-e2', pos: r.toWorld(this.hole, V()), label: 'The socket', sub: `Big Loud, ${this.k.km(this.hole)}`, css: BLUE, edge: true }); else out.push({ key: 'wild:ring-stand', pos: r.toWorld(this.at, V()), label: 'The bandstand', sub: `Bellwether, ${this.k.km(this.at)}`, css: AMBER, edge: true }); }
}

/** The Cold One wants a light, and there is only one fire hot enough. */
export class Flame implements Job {
  readonly foes = none; /** How much of it is left, seconds at a walk. */ left = 0; /** More of it each time it has gone out on them. */ FULL = 120; readonly mouth: V3; private warm = 0;
  constructor(private k: Core) { this.mouth = k.ring.fromWorks(3, V(0, 0, -ENGINE.long / 2 - 100), V()); }
  get busy() { return this.left > 0; }
  arch(i: number, out: V3) { const s = this.k.ring.sun; return out.copy(s.arches[i]!).applyAxisAngle(d.set(0, 1, 0), s.loops.rotation.y).add(this.k.ring.L.sun); }
  /** The arch that is easiest to come at from here. */
  best(out: V3) { let w = 0, n = 1e12; for (let i = 0; i < 7; i++) { const q = this.arch(i, a).distanceTo(this.k.p); if (q < n) { n = q; w = i; } } return this.arch(w, out); }
  update(dt: number) {
    const k = this.k, c = k.c, s = k.ring.L.sun, up = k.p.distanceTo(s) - SUN_R, in_ = this.best(b).distanceTo(k.p);
    if (up < 700 && (this.warm += dt) > 1.2) { this.warm = 0; c.hurt(4, k.ring.toWorld(s, e)); c.say('Too hot', 'Keep a little further from the sun'); }
    if (in_ < 1000) { if (this.left < this.FULL * 0.8) { if (this.left <= 0) { c.say('You have a light', 'Take it to the Cold One. It burns faster while you boost'); k.snd.s.air(200, 2200, 1.2, 0.7); k.snd.s.tone(220, 440, 0.9, 0.25, { type: 'triangle', wet: 0.5 }); } c.shake(0.3); } this.left = this.FULL; }
    if (this.left <= 0) return; this.left -= dt * (c.flight.boost > 0.5 ? 1.7 : 1) * (in_ < 1000 ? 0 : 1);
    const w = V(0, 0, 1).applyQuaternion(c.flight.quat), f = this.left / this.FULL, far = c.flight.perf.radius; for (let i = 0; i < 5; i++) c.ord.lamp(a.copy(c.flight.pos).addScaledVector(w, far * (0.9 + i * 0.55) + Math.random() * 5).clone(), c.flight.vel, ['#fff0c8', '#ffd070', '#ffa040', '#ff7a28', '#e04a18'][i]!, (16 - i * 2) * (0.55 + 0.6 * f) * (far / 12) * (0.8 + Math.random() * 0.4), 3.4 * (0.4 + f));
    if (this.left <= 0) { this.left = 0; this.FULL += 60; k.tell(FLAME_OUT, true); c.say('The flame went out', 'Go back to the sun. Take a bigger one this time'); k.snd.s.air(1800, 300, 0.8, 0.4); return; }
    k.ring.intoWorks(3, k.p, a); if (Math.hypot(a.x, a.y) < 1300 && Math.abs(a.z) < ENGINE.long / 2 + 1500) { this.left = 0; k.light(3); k.done('pilot'); k.snd.ignite(); c.shake(0.8); }
  }
  prompts(): [string, string][] { return []; }
  goal() { return { title: 'The Cold One', step: this.left > 0 ? `Take the flame to the open end of the Cold One: ${Math.ceil(this.left)} seconds of it left. Boosting burns it faster` : 'Fly up to the sun and through an arch of flame' }; }
  sights(out: Sight[]) { const r = this.k.ring; if (this.left > 0) out.push({ key: 'wild:ring-e3', pos: r.toWorld(this.mouth, V()), label: 'The Cold One', sub: `Wants a light, ${this.k.km(this.mouth)}`, css: BLUE, edge: true }); else { this.best(b); out.push({ key: 'wild:ring-arch', pos: r.toWorld(b, V()), label: 'An arch of flame', sub: this.k.km(b), css: AMBER, edge: true }); } }
}

/** A hoop over the sea: how high the middle of it is, and how big. */
const SEA_H = 300, SEA_R = 230;
/** Right round the river, under every bridge, back to the first. */
export class Lap {
  run: { first: number; next: number; way: 1 | -1; t: number; n: number; late: number; quiet: number } | null = null; last: { t: number; best: boolean } | null = null; constructor(private k: Core) {}
  /** The bridge by Overlook. */ get home() { const s = this.marks; let w = 0; s.forEach((o, i) => { if (o.sea) return; if (Math.abs(near(o.th)) < Math.abs(near(s[w]!.th))) w = i; }); return w; }
  get time() { return this.run ? this.run.t + this.run.late : 0; }
  /** The bridges, and where there is sea and no bridge, hoops hung over the water so that nobody has a minute of nothing. */
  private course: { th: number; y: number; sea: boolean }[] | null = null;
  get marks() { if (this.course) return this.course; const S = this.k.ring.things.spans, out: { th: number; y: number; sea: boolean }[] = []; S.forEach((s, i) => { out.push({ th: s.th, y: s.y, sea: false }); const d = S[(i + 1) % S.length]!.th - s.th, gap = d < 0 ? d + TAU : d, n = Math.ceil(gap / 0.46) - 1; for (let k = 1; k <= n; k++) { const th = near(s.th + (gap * k) / (n + 1)); out.push({ th, y: riverY(th), sea: true }); } }); return (this.course = out); }
  at(i: number, out: V3) { const s = this.marks[i]!; return this.k.ring.place(s.th, s.y, s.sea ? SEA_H : 105, out); }
  /** Draws whichever hoop is next, if it is one. */
  hoop(rope: (p: V3, q: V3, sag: number, wide: number) => void) { const q = this.run; if (!q || !this.marks[q.next]!.sea) return; const s = this.marks[q.next]!, r = this.k.ring; for (const [R1, w] of [[SEA_R, 9], [SEA_R + 26, 4]] as const) for (let i = 0; i < 18; i++) { const at = (j: number, o: V3) => r.place(s.th, s.y + Math.cos((j / 18) * TAU) * R1, SEA_H + Math.sin((j / 18) * TAU) * R1, o); rope(at(i, a), at(i + 1, b), 0, w); } }
  update(dt: number) {
    const k = this.k, S = this.marks, t0 = Math.atan2(k.was.z, k.was.x), t1 = Math.atan2(k.p.z, k.p.x), q = this.run, go = near(t1 - t0); if (q) { q.t += dt; q.quiet += dt; if (q.quiet > 75) { this.run = null; k.c.say('Lap stopped', 'Too long since the last bridge'); return; } } if (k.p.distanceTo(k.was) > 1500) return;
    for (let i = 0; i < S.length; i++) {
      const s = S[i]!, u = near(s.th - t0) / (go || 1e-9); if (Math.abs(near(s.th - t0)) > 0.1 || u < 0 || u >= 1) continue; const y = lerp(k.was.y, k.p.y, u), h = R - lerp(Math.hypot(k.was.x, k.was.z), Math.hypot(k.p.x, k.p.z), u), under = s.sea ? Math.hypot(y - s.y, h - SEA_H) < SEA_R + 40 : Math.abs(y - s.y) < 545 && h < ARCH + 46, way = go > 0 ? 1 : -1;
      if (!q) { if (i === this.home && under) { this.run = { first: i, next: (i + way + S.length) % S.length, way, t: 0, n: 1, late: 0, quiet: 0 }; k.snd.hoop(0); k.c.announce('Go', `Under every bridge, through every hoop, and back to this one`, 2.5); } continue; }
      if (i !== q.next || way !== q.way) continue; q.quiet = 0; if (!under) { q.late += 5; k.c.say(s.sea ? 'Missed that hoop' : 'Missed that bridge', 'Five seconds added', true); k.snd.s.tone(190, 120, 0.4, 0.3, { type: 'square' }); } else { k.snd.hoop(q.n); k.c.shake(0.15); } q.n++;
      if (i === q.first) { const t = this.time, old = k.c.best('lap'), best = old === null || t < old; this.run = null; this.last = { t, best }; if (best) k.c.setBest('lap', t); k.snd.s.won(); k.snd.bells(0.6); k.c.announce(`${t.toFixed(1)} seconds`, best ? old === null ? 'Right round the river. That is the time to beat' : `Your best, by ${(old - t).toFixed(1)}` : `Your best is ${old!.toFixed(1)}`, 5); k.c.pay(old === null ? 2500 : best ? 1200 : 400, 'Right round the river'); return; }
      q.next = (q.next + q.way + S.length) % S.length;
    }
  }
  act() { return this.run ? { label: 'Stop the lap', do: () => { this.run = null; this.k.c.say('Lap stopped'); } } : null; }
  goal(): Goal | null { const q = this.run, n = this.marks.length, b = this.k.c.best('lap'); return q ? { title: `Lap ${this.time.toFixed(1)}`, step: `${this.marks[q.next]!.sea ? 'Hoop' : 'Bridge'} ${q.n} of ${n}${b === null ? '' : `. Best ${b.toFixed(1)}`}` } : { title: 'The Hoop', step: `Fly under every bridge, right round the river. Start at the one by Overlook${b === null ? '' : `. Your best is ${b.toFixed(1)} seconds`}` }; }
  sights(out: Sight[]) { const i = this.run ? this.run.next : this.home, p = this.at(i, a); out.push({ key: 'wild:ring-span', pos: this.k.ring.toWorld(p, V()), label: this.run ? (i === this.run.first ? 'Finish' : this.marks[i]!.sea ? 'Next hoop' : 'Next bridge') : 'First bridge', sub: this.run ? undefined : this.k.km(p), css: AMBER, edge: true }); }
}
export { AMBER, BLUE, RIM, TAU, ENGINES, type Shot };
