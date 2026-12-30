import * as THREE from 'three';
import { clamp, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetBody } from '../../render/planet';
import type { Seat } from '../../render/seat';
import { K, Kit } from '../../render/stationkit';
import type { Dial } from '../../ui/dial';
import type { CustomId, KinSave } from '../../universe/enclave-life';
import { ITEM } from '../../universe/items';
import type { PeopleDef } from '../../universe/peoples';
import type { Act, Ctx } from '../field';
import type { LooseThing } from '../loose';
import { GROWTH, PLANTS, haggle, inTune, onBeat, stageOf } from './enclave-play';

/**
 * One thing to take part in for each people, played with the hands and in the world: the sums are in enclave-play.ts.
 * Each is a patch of ground with its middle at nothing and its front along z, not more than four metres from it to any side.
 */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V();
export interface Host {
  c: Ctx; P: PeopleDef; body: PlanetBody; key: string; seed: number; mat: THREE.Material; dial: Dial; kin(): KinSave; clock(): number;
  /** 1 in the dead of night. */ night(): number;
  /** So many places round the quarter, on the pavement, each facing the road. */ round(n: number): Seat[];
  /** Done, and well. `gift` is only given again once people have had time to forget. */ won(id: CustomId, line: string, gift: Record<string, number>): void;
  minded(by: number): void; save(): void;
  /** Whoever minds it says something. */ says(line: string): void;
}

export abstract class Custom {
  readonly group = new THREE.Group();
  /** Uprights nobody walks through, patch metres. */
  readonly solids: { x: number; z: number; r: number; h: number }[] = [];
  protected t = 0;
  private bin: THREE.BufferGeometry[] = [];
  playing = false;
  constructor(readonly S: Seat, protected h: Host) { this.group.position.copy(S.origin); this.group.quaternion.copy(S.quat); S.body.group.add(this.group); }
  /** Everything that never moves, a slice at a time. */ abstract build(): Generator<void, void>;
  abstract acts(me: THREE.Vector3): Act[];
  /** `me` in patch metres, or null while the player is not on foot and at liberty. */
  abstract step(dt: number, me: THREE.Vector3 | null): void;
  update(dt: number, me: THREE.Vector3 | null) { this.t += dt; this.step(dt, me); if (this.playing && (!me || Math.hypot(me.x, me.z) > 6.5)) this.stop(); }
  stop() { if (this.playing) this.h.dial.hide(); this.playing = false; }
  protected mesh(k: Kit, to: THREE.Object3D = this.group) { const g = k.build(), m = new THREE.Mesh(g, this.h.mat); m.castShadow = m.receiveShadow = true; to.add(m); this.bin.push(g); return m; }
  protected act(key: string, x: number, y: number, z: number, reach: number, label: string, go: () => void, off: string | null = null, hold?: number): Act { return { key: `kin:${key}`, pos: this.S.global(x, y, z, V()), reach, label, do: go, off, hold }; }
  protected get near() { return this.h.c.feet ? clamp(1.2 - this.S.local(this.h.c.feet, a).length() / 40, 0, 1) : 0; }
  protected get stone(): Rgb { return this.h.P.walls[0]!; }
  protected light(i = 0): Rgb { return this.h.P.light[i % this.h.P.light.length]!; }
  dispose() { this.stop(); this.group.removeFromParent(); for (const g of this.bin) g.dispose(); }
}

// ---- Veshi: stones into floating bowls

class Basin extends Custom {
  private bowls: { m: THREE.Object3D; lamp: THREE.Mesh; a: number; lit: number }[] = []; private rings: { m: THREE.Mesh; t: number }[] = []; private stones: { t: LooseThing | null; wait: number }[] = []; private said = 0;
  *build() {
    const k = new Kit(), r = new Rng(this.h.seed), red = this.h.P.cloth[0]!;
    k.mat([0.24, 0.25, 0.24], K.wall, 1).lathe([[2.42, 0], [2.42, 0.16], [2.3, 0.2], [2.26, 0.5], [2.34, 0.56], [2.34, 0.64], [2.06, 0.64], [2.02, 0.56], [2.02, 0.12]], 40);
    k.mat([0.012, 0.06, 0.07], K.glass).lathe([[2.03, 0.44], [0, 0.44]], 40);
    k.glow(this.light(2), 0.16).lathe([[2.02, 0.2], [0, 0.18]], 40); yield;
    // Reeds at the back, and three posts with a line of little lamps from one to the next.
    for (let i = 0; i < 26; i++) { const t = Math.PI + r.range(-0.9, 0.9), q = r.range(2.55, 3), y = r.range(0.9, 1.9); k.mat([0.14, r.range(0.2, 0.3), 0.06], K.leaf, i).rod([Math.sin(t) * q, 0, Math.cos(t) * q], [Math.sin(t) * q * 1.04 + r.range(-0.15, 0.15), y, Math.cos(t) * q * 1.04], 0.016, 4, 0.006); if (i % 3 === 0) k.mat([0.16, 0.07, 0.03]).rod([Math.sin(t) * q * 1.04, y - 0.22, Math.cos(t) * q * 1.04], [Math.sin(t) * q * 1.04, y, Math.cos(t) * q * 1.04], 0.035, 6); }
    const post = [-1.05, 0, 1.05].map((t) => [Math.sin(Math.PI + t) * 3.1, Math.cos(Math.PI + t) * 3.1] as const);
    for (const [x, z] of post) { k.mat(red, K.paint).rod([x, 0, z], [x, 2.6, z], 0.055, 8); k.mat([0.05, 0.04, 0.03]).ball(x, 2.62, z, 0.08, 8); this.solids.push({ x, z, r: 0.08, h: 2.6 }); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 8; j++) { const p = (u: number): [number, number, number] => [post[i]![0] + (post[i + 1]![0] - post[i]![0]) * u, 2.5 - Math.sin(u * Math.PI) * 0.45, post[i]![1] + (post[i + 1]![1] - post[i]![1]) * u]; k.mat([0.04, 0.04, 0.04]).rod(p(j / 8), p((j + 1) / 8), 0.008, 3); if (j) { const [x, y, z] = p(j / 8); k.glow(this.light(j), 5).ball(x, y - 0.1, z, 0.07, 7, 0.1); } }
    // The tray of river stones.
    k.mat([0.2, 0.12, 0.06], K.wall).box(2.95, 0, 1.6, 0.9, 0.16, 0.7, 0.03); yield;
    this.mesh(k);
    // Only the rim is hard, so that a stone goes into the water and not onto a lid.
    for (let i = 0; i < 30; i++) this.solids.push({ x: Math.sin(i * 0.20944) * 2.22, z: Math.cos(i * 0.20944) * 2.22, r: 0.2, h: 0.64 });
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group(), q = new Kit(), lamp = new Kit(), c = this.h.P.cloth[i]!;
      q.mat(c, K.paint).lathe([[0.06, 0], [0.26, 0.05], [0.37, 0.17], [0.35, 0.17], [0.24, 0.075], [0, 0.05]], 22); lamp.glow(this.light(i), 7).at(0, 0.06, 0, () => lamp.lathe([[0.09, 0], [0.1, 0.1], [0.05, 0.16], [0, 0.17]], 12));
      this.mesh(q, g); const l = this.mesh(lamp, g); l.scale.setScalar(0.001); this.group.add(g); this.bowls.push({ m: g, lamp: l, a: i * 2.1, lit: 0 });
    }
    const ring = new Kit(); ring.mat([0.5, 0.62, 0.62], K.glass).lathe([[1, 0], [0.94, 0.012], [0.88, 0]], 26);
    for (let i = 0; i < 3; i++) { const m = this.mesh(ring); m.visible = false; m.castShadow = false; this.rings.push({ m, t: 9 }); }
    for (let i = 0; i < 6; i++) this.stones.push({ t: null, wait: i * 0.1 });
  }
  private lay(i: number) { const s = this.stones[i]!; s.t = this.h.c.touch.loose.set('rock', this.S.global(2.68 + (i % 3) * 0.27, 0.17, 1.42 + (i >> 1 & 1) * 0.3, V()), { owner: this, scale: 0.46, look: i, tint: i % 2 ? [0.2, 0.25, 0.26] : [0.34, 0.3, 0.25] }); s.wait = 0; }
  get mine() { return this.h.c.touch.loose.held?.o.owner === this; }
  acts(): Act[] { return []; }
  step(dt: number, me: THREE.Vector3 | null) {
    const c = this.h.c, L = c.touch.loose, near = !!me && Math.hypot(me.x, me.z) < 40;
    this.bowls.forEach((q, i) => { q.a += dt * (0.24 + i * 0.05) * (i % 2 ? -1 : 1); const r = [0.55, 1.05, 1.5][i]!; q.m.position.set(Math.cos(q.a) * r, 0.42 + Math.sin(this.t * 1.7 + i * 2) * 0.012, Math.sin(q.a) * r); q.m.rotation.set(Math.sin(this.t * 1.3 + i) * 0.05, q.a, Math.cos(this.t * 1.1 + i) * 0.05); q.lit = Math.max(0, q.lit - dt); q.lamp.scale.setScalar(q.lit > 0 ? 1 : 0.001); });
    for (const q of this.rings) { q.t += dt; q.m.visible = q.t < 1.1; if (q.m.visible) q.m.scale.set(0.15 + q.t * 0.7, 1, 0.15 + q.t * 0.7); }
    this.stones.forEach((s, i) => {
      if (s.t && (s.t.gone || !L.list.includes(s.t))) { s.t = null; s.wait = 1; }
      if (!s.t) { if (near && (s.wait -= dt) < 0 && L.roomKey === null) this.lay(i); return; }
      if (L.held === s.t) return;
      const p = this.S.local(s.t.b.pos, a), d = Math.hypot(p.x, p.z);
      if (d < 2.05 && p.y < 0.52 && p.y > -0.5) this.sink(i, p.x, p.z);
      else if (d > 5 && s.t.b.still && (s.wait += dt) > 5) { L.remove(s.t); s.t = null; s.wait = 0; }
    });
    const lit = this.bowls.filter((q) => q.lit > 0).length;
    if (me && (this.mine || (this.said = Math.max(0, this.said - dt)) > 0) && Math.hypot(me.x, me.z) < 12) { this.playing = true; this.h.dial.show({ name: this.h.c.touch.loose.held && this.mine ? 'Throw it into a bowl' : lit ? `${lit} of 3 bowls lit` : 'In the water', marks: this.bowls.map((q) => (q.lit > 0 ? 'y' : '-')).join('') }); }
    else if (this.playing) this.stop();
  }
  override update(dt: number, me: THREE.Vector3 | null) { this.t += dt; this.step(dt, me); }
  private sink(i: number, x: number, z: number) {
    const s = this.stones[i]!, c = this.h.c, thrown = s.t!.flown < 20, ring = this.rings.reduce((p, q) => (q.t > p.t ? q : p));
    c.touch.loose.remove(s.t!); s.t = null; s.wait = 1.6;
    ring.t = 0; ring.m.position.set(x, 0.45, z);
    const hit = this.bowls.find((q) => Math.hypot(q.m.position.x - x, q.m.position.z - z) < 0.46);
    if (!thrown || !hit) { c.audio.splash(0.35 * this.near); this.said = 2.5; return; }
    const fresh = hit.lit <= 0; hit.lit = 45; this.said = 4;
    c.audio.tinkle(5 + this.bowls.indexOf(hit) * 2, this.near);
    if (fresh && this.bowls.every((q) => q.lit > 0)) { for (const q of this.bowls) q.lit = 90; this.h.won('basin', 'All three. Most people get one answer and go home. You will have to decide between them.', { pearl: 1, seagrape: 3 }); }
  }
  override dispose() { this.h.c.touch.loose.clear(this); super.dispose(); }
}

// ---- Korrum: in between the blows of the big hammer

const BEATS = 9;
class Anvil extends Custom {
  private arm = new THREE.Group(); private hand = new THREE.Group(); private bar!: THREE.Mesh; private sparks: { m: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
  private beat = 0; private at = 0; private marks = ''; private struck = false; private swing = 1;
  *build() {
    const k = new Kit(), s = this.stone, iron: Rgb = [0.085, 0.085, 0.09], hot = this.light();
    k.mat(s, K.wall, 2).lathe([[2.5, 0], [2.5, 0.1], [2.38, 0.14], [0, 0.14]], 8, { flat: true }); k.mat([0.16, 0.1, 0.07], K.wall).at(0, 0.14, 0, () => k.lathe([[0.62, 0], [0.55, 0.5], [0.5, 0.52], [0, 0.52]], 8, { flat: true }));
    k.mat(iron, K.metal, 3).loft([[-0.62, -0.17, 0.66], [-0.3, -0.13, 0.86]].map(([w, d, y]) => [[w!, y!, d!], [-w!, y!, d!], [-w!, y!, -d!], [w!, y!, -d!]] as [number, number, number][]), { caps: true });
    k.box(0, 0.86, 0, 1.3, 0.2, 0.42, 0.03); k.at(0.65, 0.96, 0, () => k.lathe([[0.1, 0], [0.085, 0.16], [0.03, 0.42], [0, 0.44]], 12), 0, 0, -Math.PI / 2); yield;
    // The frame of the trip hammer behind it, and the fire behind that.
    for (const e of [-1, 1]) { k.mat(s, K.wall, 4).box(e * 0.62, 0.14, -1.35, 0.4, 2.5, 0.5, 0.06); this.solids.push({ x: e * 0.62, z: -1.35, r: 0.32, h: 2.6 }); }
    k.mat(iron, K.metal).rod([-0.7, 1.75, -1.35], [0.7, 1.75, -1.35], 0.08, 10); k.mat(s, K.wall, 5).box(0, 2.64, -1.35, 1.9, 0.34, 0.66, 0.08);
    k.mat(s, K.wall, 6).at(0, 0.1, -2.6, () => k.lathe([[0.95, 0], [0.95, 0.55], [0.82, 0.62], [0.7, 0.6], [0.66, 0.32], [0, 0.3]], 10, { flat: true })); this.solids.push({ x: 0, z: -2.6, r: 0.95, h: 0.8 });
    const r = new Rng(this.h.seed); for (let i = 0; i < 30; i++) { const t = r.range(0, 6.28), q = r.range(0, 0.6); (i % 3 ? k.glow(hot, r.range(2, 7)) : k.mat([0.02, 0.018, 0.016], K.wall)).ball(Math.cos(t) * q, 0.46 + r.next() * 0.1 - q * 0.05, -2.6 + Math.sin(t) * q, r.range(0.07, 0.13), 6); }
    k.mat([0.2, 0.12, 0.06], K.wall).rod([1.5, 0.14, 0.5], [1.5, 0.95, 0.5], 0.22, 12, 0.24); this.solids.push({ x: 1.5, z: 0.5, r: 0.24, h: 1 }, { x: 0, z: 0, r: 0.66, h: 1.05 }); yield;
    this.mesh(k);
    const h = new Kit(); h.mat([0.22, 0.13, 0.07], K.wall).bar([0, 0, -0.75], [0, 0, 1.35], 0.13, 0.15); h.mat(iron, K.metal, 7).box(0, -0.34, 1.35, 0.34, 0.6, 0.34, 0.03); h.mat([0.5, 0.3, 0.1], K.metal).box(0, -0.02, 1.35, 0.38, 0.06, 0.38);
    this.mesh(h, this.arm); this.arm.position.set(0, 1.75, -1.35); this.group.add(this.arm);
    const m = new Kit(); m.mat([0.22, 0.13, 0.07], K.wall).rod([0, 0, 0], [0, 0, -0.62], 0.022, 8); m.mat([0.22, 0.22, 0.23], K.metal).at(0, 0, -0.62, () => m.box(0, -0.13, 0, 0.12, 0.26, 0.12, 0.015)); this.mesh(m, this.hand); this.hand.position.set(0.34, 1.2, 0.85); this.group.add(this.hand);
    const g = new Kit(); g.glow(hot, 6).box(0, 0, 0, 0.42, 0.07, 0.12, 0.01); this.bar = this.mesh(g); this.bar.position.set(0, 1.06, 0); this.bar.castShadow = false;
    const sp = new Kit(); sp.glow(this.light(1), 14).ball(0, 0, 0, 0.016, 5); for (let i = 0; i < 18; i++) { const q = this.mesh(sp); q.visible = q.castShadow = false; this.sparks.push({ m: q, v: V(), t: 9 }); }
  }
  acts(): Act[] { return this.playing ? [this.act('strike', 0, 0.2, 1, 3, 'Strike', () => this.strike())] : [this.act('anvil', 0, 0.2, 1, 2, 'Take the hammer and strike in time', () => { this.playing = true; this.beat = 0; this.at = 0.02; this.marks = '-'.repeat(BEATS); this.struck = true; this.bar.scale.set(1, 1, 1); this.h.c.audio.reload(); })]; }
  private mark(i: number, c: string) { this.marks = this.marks.slice(0, i) + c + this.marks.slice(i + 1); }
  private strike() {
    this.swing = 0;
    if (this.struck) return;
    this.struck = true;
    const good = onBeat(this.at, this.beat, BEATS);
    this.mark(this.beat, good ? 'y' : 'n'); this.h.c.audio.rap('metal', 1, good ? 9 : 4); if (good) { this.h.c.audio.chime(76 + (this.beat % 3) * 3, 0.35, 0.4); this.spray(9); this.bar.scale.x = Math.min(1.9, this.bar.scale.x + 0.11); this.bar.scale.y *= 0.95; } else this.h.c.audio.deny();
  }
  private spray(n: number) { for (const s of this.sparks) if (s.t > 0.6 && n-- > 0) { s.t = 0; s.v.set((Math.random() - 0.5) * 5, 1.5 + Math.random() * 3, Math.random() * 3); s.m.position.set(0, 1.12, 0); s.m.visible = true; } }
  step(dt: number, me: THREE.Vector3 | null) {
    // Idle, it still goes: the hearth's own time, slowly.
    const pace = this.playing ? 1.12 - 0.045 * this.beat : 2.6, was = this.at; this.at += dt / pace;
    if (this.at >= 1) {
      this.at -= 1; this.h.c.audio.rap('drum', this.near, this.playing ? 9 : 5); if (this.playing) this.h.c.audio.rap('metal', 1, 5); this.spray(4);
      if (this.playing) { if (!this.struck) this.mark(this.beat, 'n'); this.beat += was > 0.5 && this.marks[0] !== '-' ? 1 : 0; this.struck = false; if (this.beat >= BEATS) this.finish(); }
    }
    // Falls fast, goes up slowly.
    const p = this.at, up = p < 0.12 ? p / 0.12 * 0.15 : p < 0.72 ? 0.15 + ((p - 0.12) / 0.6) * 0.85 : 1 - ((p - 0.72) / 0.28) ** 3; this.arm.rotation.x = 0.13 - up * 0.62;
    this.swing = Math.min(1, this.swing + dt * 4.5); this.hand.rotation.x = 0.75 - Math.sin(Math.min(1, this.swing * 1.6) * Math.PI) * 0.95; this.hand.visible = this.playing || !!me;
    for (const s of this.sparks) if (s.m.visible) { s.t += dt; s.v.y -= 9 * dt; s.m.position.addScaledVector(s.v, dt); if (s.t > 0.6) s.m.visible = false; }
    if (this.playing) this.h.dial.show({ name: 'Strike between the blows', sub: 'E', at: this.at, zone: [0.5 - onBeat.half(this.beat), 0.5 + onBeat.half(this.beat)], marks: this.marks });
  }
  private finish() {
    const n = [...this.marks].filter((c) => c === 'y').length; this.stop();
    if (n >= BEATS - 2) this.h.won('anvil', n === BEATS ? 'Not one out of place. Go on, look at it. You will not see a straighter bar this side of home.' : 'That is a good bar. It has your hand in it. Two hands, if you count the hammer.', { titanium: n === BEATS ? 5 : 3, patch: 1 });
    else this.h.says(n > 3 ? 'You were counting. Do not count. Listen to it breathe in, and go then.' : 'Hm. The anvil will forgive you. It is an anvil.');
  }
}

// ---- Ithiri: the harp says something, and is answered

const NOTES = [62, 65, 69, 72, 77];
class Harp extends Custom {
  private strings: { m: THREE.Mesh; x: number; z: number; t: number }[] = []; private phrase: number[] = []; private turn: 'off' | 'harp' | 'mine' = 'off'; private i = 0; private wait = 0; private round = 0; private slips = 0; private marks = ''; private breeze = 2;
  *build() {
    const k = new Kit(), wood: Rgb = [0.3, 0.17, 0.08], pale = this.h.P.walls[0]!;
    // A sweep of masts like a wing, tall at one end, with a string down each.
    k.mat(pale, K.wall, 1).loft([[0, 0.22, 0.5], [0.16, 0.22, 0.42], [0.2, 0, 0.3]].map(([y, , d]) => { const o: [number, number, number][] = []; for (let j = 0; j <= 10; j++) { const t = -1 + j / 5; o.push([t * 2.5, y!, -0.35 - (1 - t * t) * 0.7 + d!]); } for (let j = 10; j >= 0; j--) { const t = -1 + j / 5; o.push([t * 2.5, y!, -0.35 - (1 - t * t) * 0.7 - d!]); } return o; }), { caps: true }); yield;
    const P = this.h.P;
    for (let i = 0; i < 5; i++) {
      const t = -0.8 + i * 0.4, x = t * 2.35, z = -0.35 - (1 - t * t) * 0.7, y = 4.6 - i * 0.55, lean = -0.5;
      k.mat(wood, K.wall, i).rod([x, 0.1, z - 0.2], [x + 0.1, y * 0.6, z - 0.62], 0.07, 8, 0.055); k.rod([x + 0.1, y * 0.6, z - 0.62], [x, y, z + lean * 0.1], 0.055, 8, 0.03); k.mat([0.6, 0.4, 0.14], K.metal).ball(x, y, z - 0.05, 0.06, 8); k.mat([0.6, 0.4, 0.14], K.metal).at(x, 0.2, z, () => k.lathe([[0.07, 0], [0.05, 0.06], [0, 0.07]], 10));
      const c = P.cloth[i % P.cloth.length]!; for (let j = 0; j < 4; j++) { const y0 = y - 0.1 - j * 0.22, w = 0.5 - j * 0.1; k.mat(c, K.leaf, j); k.tri([x, y0, z - 0.08], [x, y0 - 0.22, z - 0.12], [x - w, y0 - 0.16, z - 0.35]); k.tri([x, y0, z - 0.08], [x - w, y0 - 0.16, z - 0.35], [x, y0 - 0.22, z - 0.12]); }
      // Empty eggs, for it to speak through.
      k.mat([0.55, 0.5, 0.4], K.tile, i).ball(x + 0.07, y * 0.62, z - 0.56, 0.13, 12, 0.18); this.solids.push({ x, z: z - 0.25, r: 0.3, h: 3 });
    }
    yield; this.mesh(k);
    for (let i = 0; i < 5; i++) { const t = -0.8 + i * 0.4, x = t * 2.35, z = -0.35 - (1 - t * t) * 0.7, y = 4.6 - i * 0.55, s = new Kit(), c = this.h.P.cloth[i % this.h.P.cloth.length]!; s.glow([0.35 + c[0], 0.35 + c[1], 0.35 + c[2]], 2.4).rod([0, 0, 0], [0, y - 0.3, 0], 0.011, 5); const m = this.mesh(s); m.position.set(x, 0.25, z); m.castShadow = false; this.strings.push({ m, x, z, t: 9 }); }
  }
  private near5(me: THREE.Vector3) { let k = 0; this.strings.forEach((s, i) => { if (Math.hypot(s.x - me.x, s.z - me.z) < Math.hypot(this.strings[k]!.x - me.x, this.strings[k]!.z - me.z)) k = i; }); return k; }
  acts(me: THREE.Vector3): Act[] {
    if (this.turn === 'mine') { const i = this.near5(me), s = this.strings[i]!; return [this.act(`string${i}`, s.x, 0.2, s.z, 2.3, 'Play this string', () => this.pluck(i))]; }
    return this.turn === 'harp' ? [] : [this.act('harp', 0, 0.2, 0.3, 2.6, 'Answer the harp', () => { this.playing = true; this.round = 0; this.slips = 0; this.fresh(); })];
  }
  private fresh() { const r = new Rng(hash32(this.h.seed, this.round, Math.floor(this.t))), n = 3 + this.round; this.phrase = []; while (this.phrase.length < n) { const q = r.int(0, 4); if (q !== this.phrase.at(-1)) this.phrase.push(q); } this.replay(); }
  private replay() { this.turn = 'harp'; this.i = 0; this.wait = 0.9; this.marks = '-'.repeat(this.phrase.length); }
  private sound(i: number, near = this.near) { this.strings[i]!.t = 0; this.h.c.audio.chime(NOTES[i]!, near, 0.8, (i - 2) * 0.25); }
  private pluck(i: number) {
    this.sound(i, 1);
    if (i !== this.phrase[this.i]) { this.marks = this.marks.slice(0, this.i) + 'n' + this.marks.slice(this.i + 1); if (++this.slips > 2) { this.h.says('It is all right. It says a new thing tomorrow, and so will you.'); this.stop(); this.turn = 'off'; } else { this.h.c.audio.deny(); setLater(this, () => this.replay(), 0.9); } return; }
    this.marks = this.marks.slice(0, this.i) + 'y' + this.marks.slice(this.i + 1);
    if (++this.i < this.phrase.length) return;
    if (++this.round > 2) { this.turn = 'off'; this.stop(); this.h.won('harp', 'You answered it. Listen. ...It has gone quiet. It only does that when it is thinking.', { fuelcan: 2, egg: 1 }); }
    else { this.turn = 'harp'; setLater(this, () => this.fresh(), 0.8); }
  }
  later: { f: () => void; t: number } | null = null;
  override stop() { super.stop(); this.turn = 'off'; this.later = null; }
  step(dt: number, me: THREE.Vector3 | null) {
    if (this.later && (this.later.t -= dt) < 0) { const f = this.later.f; this.later = null; f(); }
    if (this.turn === 'harp' && !this.later && (this.wait -= dt) < 0) { if (this.i < this.phrase.length) { this.sound(this.phrase[this.i++]!, 1); this.wait = 0.62 - this.round * 0.05; } else { this.i = 0; this.turn = 'mine'; } }
    if (!this.playing && (this.breeze -= dt) < 0) { this.breeze = 1.5 + Math.random() * 5; const i = Math.floor(Math.random() * 5); this.strings[i]!.t = 0; this.h.c.audio.chime(NOTES[i]! - 12, this.near * 0.3, 1.2); }
    const pick = this.turn === 'mine' && me ? this.near5(me) : -1;
    this.strings.forEach((s, i) => { s.t += dt; const k = Math.exp(-s.t * 2.2), w = 1 + 1.5 * k + (i === pick ? 0.8 : 0); s.m.scale.set(w, 1, w); s.m.position.x = s.x + Math.sin(this.t * 60 + i) * 0.02 * k; });
    if (this.playing) this.h.dial.show({ name: this.turn === 'mine' ? 'Play it back' : 'Listen', sub: this.turn === 'mine' ? 'Stand by a string and press E' : '', marks: this.marks });
  }
}
/** Something a harp does in a moment, unless it has been left by then. */
const setLater = (h: Harp, f: () => void, t: number) => { h.later = { f, t }; };

// ---- Tessar: whoever speaks first has lost

const LOTS = ['idol', 'mask', 'songbox', 'chart', 'voidglass', 'lumen', 'coil', 'keystone', 'gold'] as const;
class Haggle extends Custom {
  private lot = 0; private ask = 0; private q = haggle(1); private s = 0; private tap = 0; private cross = 0; private thing: THREE.Mesh | null = null;
  *build() {
    const k = new Kit(), P = this.h.P, r = new Rng(this.h.seed), blue = P.cloth[0]!, white = P.cloth[1]!, rust = P.cloth[2]!, brass: Rgb = [0.5, 0.3, 0.08];
    // A carpet, a low table with a cloth on it, cushions, and shade over all of it.
    k.mat(rust, K.leaf).box(0, 0, 0, 5.4, 0.025, 4.6); k.mat(white, K.leaf).box(0, 0.012, 0, 5, 0.02, 4.2); k.mat(blue, K.leaf).box(0, 0.02, 0, 4.7, 0.02, 3.9); for (let i = 0; i < 9; i++) for (const e of [-1, 1]) k.mat(i % 2 ? white : rust, K.leaf).at(-2 + i * 0.5, 0.032, e * 1.7, () => k.box(0, 0, 0, 0.2, 0.012, 0.2), Math.PI / 4);
    k.mat([0.24, 0.13, 0.06], K.wall).box(0, 0.05, 0, 1.5, 0.36, 0.8, 0.04); k.mat(blue, K.leaf).box(0, 0.4, 0, 1.6, 0.03, 0.9, 0.01); k.mat(brass, K.metal).box(0, 0.425, 0, 1.2, 0.008, 0.6); k.mat(white, K.leaf).box(0, 0.43, 0, 1.12, 0.01, 0.52); yield;
    for (const [x, z, c] of [[-1.5, 0.9, 2], [1.5, 1, 3], [-1.7, -0.7, 0], [1.7, -0.8, 2], [0, 1.45, 3]] as const) k.mat(P.cloth[c]!, K.leaf, c).at(x, 0.04, z, () => k.lathe([[0.02, 0], [0.32, 0.02], [0.37, 0.09], [0.3, 0.17], [0, 0.18]], 14), r.range(0, 3));
    // Scales, for show.
    k.mat(brass, K.metal).rod([0.62, 0.43, -0.25], [0.62, 0.95, -0.25], 0.014, 8); k.rod([0.38, 0.9, -0.25], [0.86, 0.94, -0.25], 0.01, 6); for (const [x, y] of [[0.38, 0.62], [0.86, 0.66]] as const) { for (const e of [-1, 1]) k.rod([x, y + 0.26, -0.25], [x + e * 0.08, y, -0.25], 0.003, 3); k.at(x, y, -0.25, () => k.lathe([[0.1, 0.02], [0.05, 0], [0, 0]], 12)); }
    for (const [x, z] of [[-2.6, -2.1], [2.6, -2.1], [-2.6, 2.1], [2.6, 2.1]] as const) { k.mat([0.24, 0.13, 0.06], K.wall).rod([x, 0, z], [x, z < 0 ? 2.9 : 2.55, z], 0.05, 8); this.solids.push({ x, z, r: 0.07, h: 2.6 }); }
    const N = 8, M = 6, at = (i: number, j: number): [number, number, number] => { const u = i / N, v = j / M; return [-2.7 + u * 5.4, 2.9 - v * 0.35 - Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.45, -2.2 + v * 4.4]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { k.mat(i % 2 ? white : blue, K.leaf, i); k.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)); k.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)); }
    k.glow(this.light(), 5).ball(0, 2.05, 0, 0.12, 10, 0.17); k.mat([0.05, 0.04, 0.03]).rod([0, 2.2, 0], [0, 2.4, 0], 0.008, 4);
    this.solids.push({ x: 0, z: 0, r: 0.72, h: 0.46 }); yield; this.mesh(k); this.lay();
  }
  private get id() { return LOTS[hash32(this.h.seed, this.lot) % LOTS.length]!; }
  private lay() {
    this.lot = Math.floor(this.h.clock() / 480); this.ask = Math.round((ITEM[this.id]!.worth * 1.9) / 5) * 5;
    if (this.thing) { this.thing.removeFromParent(); this.thing.geometry.dispose(); }
    const k = new Kit(), t = ITEM[this.id]!, c = t.tint as Rgb;
    if (t.glow) k.glow(c, 1.4); else k.mat(c, K.metal);
    if (this.id === 'chart') k.box(0, 0, 0, 0.34, 0.014, 0.24); else if (this.id === 'mask') k.lathe([[0.02, 0], [0.13, 0.03], [0.15, 0.09], [0.08, 0.15], [0, 0.16]], 7, { flat: true }); else if (this.id === 'idol') k.lathe([[0.07, 0], [0.09, 0.05], [0.05, 0.12], [0.08, 0.19], [0.05, 0.26], [0, 0.28]], 9); else if (this.id === 'songbox' || this.id === 'keystone') { k.box(0, 0, 0, 0.2, 0.14, 0.14, 0.02); k.glow([1, 0.7, 0.3], 3).box(0, 0.05, 0.071, 0.1, 0.03, 0.004); } else if (this.id === 'coil') k.lathe([[0.05, 0], [0.12, 0.02], [0.05, 0.05], [0.12, 0.08], [0.05, 0.11], [0.12, 0.14], [0, 0.16]], 16); else for (const [x, y, s] of [[0, 0.07, 0.085], [0.09, 0.04, 0.05], [-0.08, 0.045, 0.055]] as const) k.ball(x, y, 0, s, 6);
    this.thing = this.mesh(k); this.thing.position.set(0, 0.44, 0.02);
  }
  acts(): Act[] {
    if (this.playing) return [this.act('quiet', 0, 0.2, 1.1, 3, 'Let go of E to answer', () => {})];
    const t = this.h.clock(), wait = Math.ceil(this.cross - t), sold = this.h.kin().last[`lot:${this.h.key}`] === this.lot;
    return [this.act('haggle', 0, 0.2, 1.1, 1.9, `Sit and say nothing about the ${ITEM[this.id]!.name.toLowerCase()}`, () => { this.playing = true; this.s = 0; this.tap = 0.5; this.q = haggle(hash32(this.h.seed, Math.floor(t * 10))); this.h.says(`${this.ask} credits. It was my mother’s. I could not possibly.`); }, sold ? 'Sold. There will be something else on the cloth in a few minutes' : wait > 0 ? `You have given offence. Come back in ${wait} seconds` : null)];
  }
  step(dt: number, me: THREE.Vector3 | null) {
    if (this.thing) this.thing.rotation.y += dt * 0.25;
    if (!this.playing) { if (Math.floor(this.h.clock() / 480) !== this.lot && me) this.lay(); return; }
    this.s += dt;
    if ((this.tap -= dt) < 0) { this.tap = this.q.tap(this.s); this.h.c.audio.rap('wood', 1, 2 + 3 * (1 - this.tap)); }
    const price = this.q.price(this.ask, this.s);
    if (this.q.over(this.s)) { this.stop(); this.cross = this.h.clock() + 60; this.h.c.audio.deny(); this.h.minded(-1); this.h.says('Enough. I am not a wall, to be stared at. Go and look at somebody else’s cloth for a minute.'); return; }
    this.h.dial.show({ name: `${price} credits`, sub: 'Hold E and say nothing. Listen to the fingers', at: clamp(1 - (price / this.ask - 0.3) / 0.7, 0, 1), zone: null });
    if (this.h.c.input.held('KeyE')) return;
    this.stop();
    if (this.s < 0.7) { this.h.says('That was not a silence. That was a pause.'); return; }
    this.settle(price);
  }
  private settle(price: number) {
    const c = this.h.c, it = ITEM[this.id]!, P = c.deals.p, off = P.credits < price ? 'Not enough credits' : undefined, end = () => c.talk.close();
    c.talk.open({ name: 'Across the cloth', title: it.name, css: '#5ac8ff', line: `${price} credits, and may my children forgive me. Your hand?`, options: [{ label: 'Shake on it', note: `${price} cr. ${it.name} is worth ${it.worth} cr over a counter`, off, pick: () => { end(); c.deals.earn(-price); c.pack.add(this.id); c.audio.coin(); this.h.kin().last[`lot:${this.h.key}`] = this.lot; const good = price <= it.worth * 0.95; if (good) this.h.won('haggle', 'Robbed, in my own shade, and by somebody who did not say one word. ...It was beautifully done.', {}); else this.h.says('A pleasure. A real pleasure. Do come back. Do bring money.'); this.h.save(); } }, { label: 'Not today', pick: end }] });
  }
  override dispose() { this.thing?.geometry.dispose(); super.dispose(); }
}

// ---- Nuumi: a flame carried round in the dark

const POSTS = 6;
class Lanterns extends Custom {
  private posts: { S: Seat; g: THREE.Group; lamp: THREE.Mesh; lit: number }[] = []; private flame: THREE.Group | null = null; private lost = 0; private on: PlanetBody['lamps'][number] | null = null;
  *build() {
    const k = new Kit(), s = this.stone, r = new Rng(this.h.seed);
    // The mother lamp: a great mooncap, with the flame underneath it.
    k.mat(s, K.wall, 1).lathe([[1.5, 0], [1.5, 0.18], [1.35, 0.24], [0, 0.26]], 24); k.mat([0.3, 0.27, 0.38], K.tile).at(0, 0.24, -0.5, () => k.lathe([[0.34, 0], [0.22, 0.4], [0.18, 1.3], [0.26, 2.05], [0, 2.1]], 18)); k.mat([0.16, 0.1, 0.34], K.tile, 2).at(0, 2.1, -0.5, () => k.lathe([[0.2, 0.1], [1.3, -0.12], [1.5, -0.22], [1.52, -0.16], [1.25, 0.3], [0.7, 0.62], [0, 0.74]], 30));
    for (let i = 0; i < 26; i++) { const t = (i / 26) * 6.283; k.glow(this.light(i % 3), 1.6).rod([Math.cos(t) * 0.3, 2.14, -0.5 + Math.sin(t) * 0.3], [Math.cos(t) * 1.36, 1.93, -0.5 + Math.sin(t) * 1.36], 0.014, 4); } yield;
    for (let i = 0; i < 40; i++) { const t = r.range(0, 6.28), q = r.range(0.4, 1.2); k.glow(this.light(i), 2.5).at(Math.cos(t) * q, 2.12 + 0.62 * (1 - (q / 1.45) ** 2), -0.5 + Math.sin(t) * q, () => k.ball(0, 0, 0, r.range(0.02, 0.055), 6)); }
    k.mat([0.1, 0.1, 0.12], K.metal).at(0, 0.26, 0.55, () => k.lathe([[0.2, 0], [0.12, 0.1], [0.05, 0.6], [0.3, 0.8], [0.27, 0.8], [0, 0.72]], 16)); k.glow(this.light(1), 9).at(0, 0.98, 0.55, () => k.lathe([[0.1, 0], [0.12, 0.08], [0.05, 0.24], [0, 0.34]], 10));
    for (let i = 0; i < 9; i++) { const t = 2.2 + (i / 8) * 4.1, q = r.range(1.7, 2.3), y = r.range(0.2, 0.7); k.mat([0.3, 0.27, 0.38], K.tile).rod([Math.sin(t) * q, 0, Math.cos(t) * q - 0.4], [Math.sin(t) * q, y, Math.cos(t) * q - 0.4], 0.04, 7); k.glow(this.light(i), 1.3).at(Math.sin(t) * q, y, Math.cos(t) * q - 0.4, () => k.lathe([[0.18, -0.04], [0.14, 0.05], [0, 0.11]], 12)); }
    this.solids.push({ x: 0, z: -0.5, r: 0.36, h: 2 }, { x: 0, z: 0.55, r: 0.28, h: 1 }); this.mesh(k); yield;
    const p = new Kit(), l = new Kit(); p.mat([0.05, 0.05, 0.075], K.metal).rod([0, 0, 0], [0, 1.15, 0], 0.045, 8, 0.03); p.at(0, 1.15, 0, () => p.lathe([[0.04, 0], [0.16, 0.04], [0.16, 0.06], [0.02, 0.05]], 14)); for (const e of [0, 1, 2, 3]) p.rod([Math.cos(e * 1.571) * 0.14, 1.2, Math.sin(e * 1.571) * 0.14], [Math.cos(e * 1.571) * 0.14, 1.52, Math.sin(e * 1.571) * 0.14], 0.01, 4); p.mat([0.16, 0.1, 0.34], K.tile).at(0, 1.52, 0, () => p.lathe([[0.24, -0.03], [0.2, 0.05], [0, 0.13]], 16));
    l.glow(this.light(1), 9).at(0, 1.24, 0, () => l.lathe([[0.05, 0], [0.08, 0.08], [0.04, 0.2], [0, 0.26]], 10));
    for (const S of this.h.round(POSTS)) { yield; const g = new THREE.Group(); g.position.copy(S.origin); g.quaternion.copy(S.quat); this.mesh(p, g); const m = this.mesh(l, g); m.castShadow = m.visible = false; S.body.group.add(g); this.posts.push({ S, g, lamp: m, lit: 0 }); }
    const f = new THREE.Group(), q = new Kit(); q.mat([0.1, 0.1, 0.12], K.metal).lathe([[0.02, 0], [0.09, 0.03], [0.1, 0.06], [0.08, 0.05], [0, 0.04]], 12); q.glow(this.light(1), 12).at(0, 0.05, 0, () => q.lathe([[0.03, 0], [0.05, 0.05], [0.025, 0.13], [0, 0.17]], 9)); this.mesh(q, f).castShadow = false; f.visible = false; this.h.body.group.add(f); this.flame = f;
  }
  get dark() { return this.h.night() > 0.45; }
  /** The ones still to be lit, for the display. */
  get left() { return this.playing ? this.posts.filter((p) => p.lit <= 0).map((p) => p.S.origin) : []; }
  acts(): Act[] {
    return this.playing || this.posts.length < 3 ? [] : [this.act('walk', 0, 0.2, 1.1, 2, 'Take the flame round the lamps', () => { this.playing = true; for (const p of this.posts) { p.lit = 0; p.lamp.visible = false; } this.h.c.audio.tinkle(4); this.h.says('Walk. Do not run. They have waited this long.'); }, this.dark ? null : 'The lantern walk is after dark. Come back at night')];
  }
  private kindle(i: number) {
    const p = this.posts[i]!; p.lit = 240; p.lamp.visible = true; this.h.c.audio.tinkle(this.posts.filter((q) => q.lit > 0).length + 3);
    if (this.posts.every((q) => q.lit > 0)) { this.stop(); this.h.won('lanterns', 'All of them. Look back along the street. Now they can see where we went.', { berry: 3, lumen: 1 }); }
  }
  override stop() { super.stop(); if (this.flame) this.flame.visible = false; this.douse(); }
  private douse() { if (!this.on) return; const l = this.h.body.lamps, i = l.indexOf(this.on); if (i >= 0) l.splice(i, 1); this.on = null; }
  override update(dt: number, me: THREE.Vector3 | null) {
    this.t += dt;
    for (const p of this.posts) if (p.lit > 0) { p.lit -= dt; const k = 1 + 0.12 * Math.sin(this.t * 7 + p.S.origin.x); p.lamp.scale.set(k, 1, k); if (p.lit <= 0) p.lamp.visible = false; }
    if (!this.playing) return;
    const c = this.h.c, w = c.walker;
    // Talking to somebody on the way is allowed. Getting into a car is not.
    if (!w || !me && !c.feet || c.room) { this.stop(); return; }
    if (w.speed > 7.2 || w.jetting) { if ((this.lost += dt) > 0.35) { this.stop(); this.lost = 0; c.audio.deny(); this.h.says('It has gone out. You ran. Everybody does, once.'); return; } } else this.lost = 0;
    const up = a.copy(w.pos).normalize(), side = b.copy(w.look).cross(up).normalize(), f = this.flame!;
    f.visible = true; f.position.copy(w.pos).addScaledVector(up, 1.12 + 0.02 * Math.sin(this.t * 5)).addScaledVector(side, 0.3).addScaledVector(w.look, 0.42); f.quaternion.setFromUnitVectors(V(0, 1, 0), up);
    if (!this.on) { this.on = { pos: V(), rgb: [0.5, 2.6, 2.3], reach: 11 } as unknown as PlanetBody['lamps'][number]; this.h.body.lamps.push(this.on); }
    this.on.pos.copy(f.position);
    // Coming up to a lamp is enough: a key for it would be taken by whoever happens to walk past.
    this.posts.forEach((p, i) => { if (p.lit <= 0 && p.S.origin.distanceToSquared(w.pos) < 3.6) this.kindle(i); }); if (!this.playing) return;
    const n = this.posts.filter((p) => p.lit > 0).length; this.h.dial.show({ name: `${n} of ${this.posts.length} lamps`, sub: w.speed > 5.6 ? 'Slower' : 'Walk, do not run', marks: this.posts.map((p) => (p.lit > 0 ? 'y' : '-')).join('') });
  }
  step() {}
  override dispose() { super.dispose(); for (const p of this.posts) p.g.removeFromParent(); this.flame?.removeFromParent(); }
}

// ---- Thessil: something that is there when you come back

const BEDS = 5;
class Garden extends Custom {
  private shown: { m: THREE.Mesh | null; is: string }[] = Array.from({ length: BEDS }, () => ({ m: null, is: '' })); private look = 0;
  private spot = (i: number): [number, number] => [-2.4 + i * 1.2, 0.25 + (i % 2 ? -0.3 : 0.15)];
  *build() {
    const k = new Kit(), r = new Rng(this.h.seed), bark: Rgb = [0.13, 0.08, 0.04];
    // A root that was asked to go round, and earth inside it.
    const ring = (t: number): [number, number, number] => [Math.cos(t) * (3.35 + 0.12 * Math.sin(t * 5)), 0.12 + 0.07 * Math.sin(t * 3), Math.sin(t) * (1.75 + 0.1 * Math.cos(t * 4))]; for (let i = 0; i < 40; i++) k.mat(bark, K.wall, i % 3).rod(ring((i / 40) * 6.283), ring(((i + 1) / 40) * 6.283), 0.17 + 0.04 * Math.sin(i), 8);
    k.mat([0.055, 0.032, 0.017], K.wall).at(0, 0, 0, () => k.lathe([[1, 0.02], [0.9, 0.17], [0, 0.22]], 30), 0, 0, 0); yield;
    const m0 = new Kit(); m0.mat([0.055, 0.032, 0.017], K.wall).lathe([[1, 0.04], [0.92, 0.15], [0, 0.2]], 34); const e = this.mesh(m0); e.scale.set(3.25, 1, 1.66);
    for (let i = 0; i < 60; i++) { const t = r.range(0, 6.28), q = r.range(0.96, 1.16), x = Math.cos(t) * 3.35 * q, z = Math.sin(t) * 1.75 * q, h = r.range(0.12, 0.4); k.mat([0.07 + r.next() * 0.05, 0.2 + r.next() * 0.1, 0.04], K.leaf, i).rod([x, 0, z], [x + r.range(-0.08, 0.08), h, z + r.range(-0.08, 0.08)], 0.016, 4, 0.004); if (i % 4 === 0) k.mat(this.h.P.cloth[1]!, K.leaf, i).ball(x, h, z, 0.045, 6); }
    // An old one leaning over the back, and a water jar.
    const T = (y: number): [number, number, number] => [2.6 - y * 0.25, y, -1.5 + Math.sin(y * 1.2) * 0.15]; for (let i = 0; i < 9; i++) k.mat(bark, K.wall, i % 3).rod(T(i * 0.4), T((i + 1) * 0.4), 0.2 - i * 0.014, 9, 0.186 - i * 0.014); for (let i = 0; i < 26; i++) { const [x, , z] = T(3.6), t = r.range(0, 6.28), q = r.range(0.2, 1.5); k.mat([0.08 + r.next() * 0.06, 0.2 + r.next() * 0.12, 0.05], K.leaf, i).ball(x + Math.cos(t) * q, 3.7 + r.range(-0.3, 0.6) - q * 0.2, z + Math.sin(t) * q, r.range(0.28, 0.5), 7, 0.24); }
    for (let i = 0; i < 6; i++) { const [x, , z] = T(3.4), t = i * 1.05, y = 2.5 + (i % 3) * 0.25; k.mat(bark).rod([x + Math.cos(t), 3.5, z + Math.sin(t)], [x + Math.cos(t), y, z + Math.sin(t)], 0.006, 3); k.glow(this.light(i), 3).ball(x + Math.cos(t), y, z + Math.sin(t), 0.07, 8, 0.1); }
    k.mat([0.3, 0.16, 0.08], K.tile).at(-3.1, 0, 1.75, () => k.lathe([[0.14, 0], [0.26, 0.2], [0.24, 0.42], [0.13, 0.52], [0.16, 0.58], [0.12, 0.57], [0, 0.4]], 18)); this.solids.push({ x: 2.6, z: -1.5, r: 0.25, h: 3 }, { x: -3.1, z: 1.75, r: 0.26, h: 0.6 }); yield; this.mesh(k);
  }
  private id = (i: number) => `${this.h.key}/${i}`;
  acts(me: THREE.Vector3): Act[] {
    const P = this.h.kin().plots, now = this.h.clock(), out: Act[] = [];
    for (let i = 0; i < BEDS; i++) {
      const [x, z] = this.spot(i); if (Math.hypot(me.x - x, me.z - z) > 3) continue;
      const p = P[this.id(i)], s = p ? stageOf(p, now) : -1, k = p && PLANTS[p.k];
      if (!p || !k) out.push(this.act(`bed${i}`, x, 0.2, z, 2, 'Plant something', () => this.choose(i)));
      else if (!p.wet && s >= 1) out.push(this.act(`wet${i}`, x, 0.2, z, 2, `Water the ${k.name.toLowerCase()}`, () => { p.t = now - GROWTH * 0.3; p.wet = true; this.h.c.audio.splash(0.15); this.h.c.say(`${k.name} watered`, `It will be grown in about ${Math.round((GROWTH * 0.7) / 60)} minutes. You need not wait for it`); this.h.save(); }, null, 1.2));
      else if (s >= 3) out.push(this.act(`pick${i}`, x, 0.2, z, 2, `Pick the ${k.name.toLowerCase()}`, () => { p.t = now - GROWTH * 0.55; const [id, n] = k.gives; this.h.won('garden', 'You came back. That is the part that people leave out.', { [id]: n }); this.h.c.audio.pick(2); if ((this.h.kin().last[`fruit:${this.id(i)}`] = now)) this.h.save(); }));
      else out.push(this.act(`wait${i}`, x, 0.2, z, 1.4, `${k.name}, ${s < 1 ? 'just planted' : 'growing'}`, () => {}, s < 1 ? 'It will want water in a minute or so' : `Ready in about ${Math.max(1, Math.ceil((GROWTH - (now - p.t)) / 60))} minutes`));
    }
    return out;
  }
  private choose(i: number) {
    const c = this.h.c, end = () => c.talk.close();
    c.talk.open({ name: 'The common bed', title: 'Seeds in a dish, for anybody', css: '#c8ff8a', line: 'There is a dish of seeds on the edge of the bed. Each of them has been put next to a small drawing of itself, grown.', options: [...Object.entries(PLANTS).map(([id, p]) => ({ label: p.name, note: p.note, pick: () => { end(); this.h.kin().plots[this.id(i)] = { k: id, t: this.h.clock(), wet: false }; c.audio.steed('brush', 0.6, 1); c.say(`${p.name} planted`, 'It will come up in about a minute, and then it will want water'); this.h.save(); } })), { label: 'Leave it', pick: end }] });
  }
  step(dt: number, me: THREE.Vector3 | null) {
    if ((this.look -= dt) > 0) return; this.look = 0.5;
    if (!me && !this.h.c.feet) return;
    const P = this.h.kin().plots, now = this.h.clock();
    this.shown.forEach((s, i) => {
      const p = P[this.id(i)], is = p && PLANTS[p.k] ? `${p.k}${stageOf(p, now)}` : '';
      if (is === s.is) return;
      s.is = is; if (s.m) { s.m.removeFromParent(); s.m.geometry.dispose(); s.m = null; }
      if (!p || !is) return;
      const k = new Kit(), [x, z] = this.spot(i); plant(k, p.k, stageOf(p, now), hash32(this.h.seed, i, p.k.length)); s.m = this.mesh(k); s.m.position.set(x, 0.16, z);
    });
  }
}
/** A shoot, a stem with leaves on it, and at last the thing itself with whatever it bears. */
function plant(k: Kit, id: string, stage: number, seed: number) {
  const r = new Rng(seed), p = PLANTS[id]!, c = p.tint as Rgb, leaf: Rgb = [0.09, 0.26, 0.05];
  k.mat([0.045, 0.026, 0.014], K.wall).lathe([[0.26, 0], [0.16, 0.06], [0, 0.08]], 12);
  if (stage < 1) return;
  const H = [0, 0.22, 0.62, p.tall][stage]!, n = [0, 2, 6, 13][stage]!, stem = (y: number): [number, number, number] => [Math.sin(y * 2 + seed) * 0.06, y, Math.cos(y * 1.7 + seed) * 0.06];
  for (let i = 0; i < 6; i++) k.mat(id === 'resin' ? [0.14, 0.08, 0.04] : [0.1, 0.17, 0.05], K.wall).rod(stem((H * i) / 6), stem((H * (i + 1)) / 6), 0.012 + 0.03 * (stage / 3) * (1 - i / 7), 6);
  for (let i = 0; i < n; i++) { const y = H * (0.25 + (0.75 * (i + 1)) / n), [x, , z] = stem(y), t = i * 2.4, w = 0.1 + 0.13 * (stage / 3) * (1.2 - y / (H + 0.01) * 0.5), u = Math.cos(t), v = Math.sin(t); k.mat([leaf[0] * r.range(0.7, 1.5), leaf[1] * r.range(0.8, 1.3), leaf[2]], K.leaf, i); const q: [number, number, number][] = [[x, y, z], [x + u * w - v * w * 0.45, y + 0.05, z + v * w + u * w * 0.45], [x + u * w * 2.1, y - 0.02, z + v * w * 2.1], [x + u * w + v * w * 0.45, y + 0.05, z + v * w - u * w * 0.45]]; k.quad(q[0]!, q[1]!, q[2]!, q[3]!); k.quad(q[3]!, q[2]!, q[1]!, q[0]!); }
  if (stage > 2) for (let i = 0; i < 7; i++) { const y = H * r.range(0.5, 1.02), [x, , z] = stem(y), t = i * 0.9 + 0.4, q = r.range(0.12, 0.3); (p.glow ? k.glow(c, 2.4) : k.mat(c, K.tile)).ball(x + Math.cos(t) * q, y - 0.05, z + Math.sin(t) * q, 0.055, 9, 0.065); }
}

// ---- Kyth: up until you cannot hear yourself

const TUNES = 4;
class Hum extends Custom {
  private cells: THREE.Mesh[] = []; private at = 0; private zone = 0.5; private round = 0; private miss = 0; private going = false; private beat = 0; private drift = 0; private low = 0;
  *build() {
    const k = new Kit(), wax: Rgb = [0.5, 0.27, 0.06], r = new Rng(this.h.seed), hex = (R: number) => Array.from({ length: 7 }, (_, i) => [Math.cos((i / 6) * 6.283) * R, Math.sin((i / 6) * 6.283) * R] as const);
    // A standing comb, bowed round whoever stands in front of it.
    k.mat([0.2, 0.1, 0.03], K.wall).box(0, 0, -0.75, 4.2, 0.22, 0.9, 0.06); this.solids.push({ x: -1.3, z: -0.75, r: 0.55, h: 2.4 }, { x: 0, z: -0.85, r: 0.55, h: 2.4 }, { x: 1.3, z: -0.75, r: 0.55, h: 2.4 });
    const lit: [number, number, number, number][] = []; let n = 0;
    for (let j = 0; j < 7; j++) for (let i = -4; i <= 4; i++) {
      const x = i * 0.52, y = 0.52 + j * 0.6 * 0.5 * 1.72 * 0.58 * 2 * 0.5 + (i & 1 ? 0.15 : 0), top = 2.9 - i * i * 0.075 + 0.12 * Math.sin(i * 2); if (y > top) continue;
      const t = x * 0.22, z = -1.05 + x * x * 0.11, h = hex(0.29), g = hex(0.225), open = r.next();
      k.at(x, y, z, () => { for (let q = 0; q < 6; q++) { k.mat([wax[0] * r.range(0.7, 1.15), wax[1] * r.range(0.7, 1.1), wax[2]], K.tile, q); const [a0, b0] = h[q]!, [a1, b1] = h[q + 1]!, [c0, d0] = g[q]!, [c1, d1] = g[q + 1]!; k.quad([c0, d0, 0.24], [a0, b0, 0.2], [a1, b1, 0.2], [c1, d1, 0.24]); k.quad([c0, d0, 0.24], [c1, d1, 0.24], [c1 * 0.8, d1 * 0.8, 0.02], [c0 * 0.8, d0 * 0.8, 0.02]); k.quad([a1, b1, 0.2], [a0, b0, 0.2], [a0, b0, -0.12], [a1, b1, -0.12]); } if (open > 0.45) k.glow(this.light(), 0.35 + open); else k.mat([0.1, 0.045, 0.012], K.wall); for (let q = 0; q < 6; q++) k.tri([0, 0, 0.03], [g[q]![0] * 0.8, g[q]![1] * 0.8, 0.02], [g[q + 1]![0] * 0.8, g[q + 1]![1] * 0.8, 0.02]); k.mat([0.24, 0.12, 0.03], K.wall); for (let q = 0; q < 6; q++) k.tri([0, 0, -0.13], [h[q + 1]![0], h[q + 1]![1], -0.12], [h[q]![0], h[q]![1], -0.12]); }, -t);
      if (j === 3 && Math.abs(i) % 2 === 1 && n < TUNES) { lit.push([x, y, z, t]); n++; } if (i === 4) yield;
    }
    k.mat([0.2, 0.1, 0.03], K.wall).at(0, 0, 0.9, () => k.lathe([[0.75, 0], [0.75, 0.05], [0.68, 0.08], [0, 0.08]], 6, { flat: true })); this.mesh(k);
    const c = new Kit(); c.glow(this.light(1), 9).at(0, 0, 0, () => c.lathe([[0.2, 0], [0.13, 0.06], [0, 0.09]], 6, { flat: true }), 0, Math.PI / 2); for (const [x, y, z, t] of lit) { const m = this.mesh(c); m.position.set(x, y, z + 0.06); m.rotation.y = -t; m.visible = m.castShadow = false; this.cells.push(m); }
  }
  acts(): Act[] { return [this.act('hum', 0, 0.2, 0.7, this.playing ? 3 : 2, this.playing ? 'Hold to hum, let go in tune' : 'Put a hand on the comb and hum', () => { if (!this.playing) { this.playing = true; this.round = this.miss = 0; for (const m of this.cells) m.visible = false; this.aim(); this.h.c.audio.drone(50, 0.8, 6); } else if (!this.going) { this.going = true; this.at = 0; } })]; }
  private aim() { this.at = 0; this.going = false; this.zone = 0.36 + ((hash32(this.h.seed, this.round, Math.floor(this.t * 9)) % 1000) / 1000) * 0.5; this.drift = this.round > 1 ? (this.round % 2 ? 0.05 : -0.05) : 0; }
  step(dt: number, me: THREE.Vector3 | null) {
    const A = this.h.c.audio;
    if ((this.low -= dt) < 0 && me) { this.low = 5; A.drone(38, this.near * 0.35, 6); }
    if (!this.playing) return;
    const pitch = (x: number) => 45 + x * 24;
    this.zone = clamp(this.zone + this.drift * dt, 0.3, 0.9);
    if ((this.beat -= dt) < 0) { this.beat = this.going ? 0.13 : 0.7; if (this.going) A.chime(pitch(this.at), 0.7, 0.16); A.chime(pitch(this.zone), this.going ? 0.3 : 0.5, 0.3); }
    if (this.going) {
      this.at += dt * (0.3 + 0.05 * this.round);
      if (!this.h.c.input.held('KeyE') || this.at >= 1) {
        this.going = false;
        if (inTune(this.at, this.zone, this.round)) { this.cells[this.round]!.visible = true; A.chime(pitch(this.zone), 1, 1.4); A.chime(pitch(this.zone) + 7, 0.7, 1.4); if (++this.round >= TUNES) { this.stop(); this.h.won('hum', 'There. Did you hear it? No. That is right. You could not tell which one was you.', { resin: 3, charge: 1 }); return; } this.aim(); }
        else { A.deny(); if (++this.miss > 2) { this.stop(); this.h.says('It is hard with only one of you. Come back. We shall still be on the same note.'); return; } this.at = 0; }
      }
    }
    this.h.dial.show({ name: this.going ? 'Up' : 'Hold E to hum', sub: 'Let go when the two notes are one', at: this.at, zone: [this.zone - inTune.half(this.round), this.zone + inTune.half(this.round)], marks: 'y'.repeat(this.round) + '-'.repeat(TUNES - this.round) });
  }
}

// ---- Unowned: some of it is still awake

const PIECES = 16;
class Belt extends Custom {
  private live: THREE.Mesh[] = []; private dead: THREE.Mesh[] = []; private rib: THREE.Mesh | null = null; private run: { x: number; live: boolean; state: 'on' | 'got'; m: THREE.Mesh; t: number }[] = []; private sent = 0; private wait = 0; private right = 0; private wrong = 0; private marks = '';
  *build() {
    const k = new Kit(), P = this.h.P, white = P.cloth[0]!, orange = P.cloth[1]!, steel: Rgb = [0.24, 0.25, 0.26];
    k.mat([0.05, 0.05, 0.055], K.metal).box(0, 0.78, 0, 5.6, 0.1, 0.74, 0.02); for (const z of [-0.43, 0.43]) { k.mat(orange, K.paint).box(0, 0.76, z, 5.7, 0.2, 0.09, 0.02); } for (const x of [-2.5, -0.9, 0.9, 2.5]) for (const z of [-0.36, 0.36]) k.mat(steel, K.metal).box(x, 0, z, 0.1, 0.78, 0.1); yield;
    // Out of one box and into another. The hatch in the middle is where hands go.
    for (const [x, c] of [[-2.9, white], [2.9, steel]] as const) { k.mat(c, K.paint, x > 0 ? 1 : 0).box(x, 0, 0, 1.05, 1.75, 1.2, 0.06); k.mat([0.01, 0.01, 0.012], K.wall).box(x - Math.sign(x) * 0.53, 0.86, 0, 0.02, 0.5, 0.72); k.mat(orange, K.hazard).box(x - Math.sign(x) * 0.54, 1.4, 0, 0.03, 0.12, 0.9); this.solids.push({ x, z: 0, r: 0.62, h: 1.8 }); }
    for (const x of [-0.42, 0.42]) { k.mat(orange, K.paint).box(x, 0.86, -0.4, 0.06, 1.3, 0.06); k.box(x, 0.86, 0.43, 0.06, 0.16, 0.1); } k.mat(white, K.paint).box(0, 2.12, -0.15, 0.95, 0.09, 0.56, 0.02); k.glow([1, 0.98, 0.92], 5).box(0, 2.1, -0.1, 0.8, 0.02, 0.34);
    k.mat(white, K.paint).box(0, 0, 1.75, 1.3, 0.04, 0.9); k.mat(orange, K.hazard).box(0, 0.04, 1.33, 1.3, 0.012, 0.06); k.mat(P.cloth[2]!, K.paint).box(1.35, 0, 0.95, 0.75, 0.62, 0.6, 0.04); k.mat([0.01, 0.01, 0.012], K.wall).box(1.35, 0.6, 0.95, 0.64, 0.03, 0.5);
    for (let i = -2; i <= 2; i++) this.solids.push({ x: i * 1.1, z: 0, r: 0.5, h: 1 }); this.solids.push({ x: 1.35, z: 0.95, r: 0.36, h: 0.65 }); this.mesh(k); yield;
    const s = new Kit(); for (let i = 0; i < 14; i++) s.mat([0.1, 0.1, 0.11], K.metal).box(-2.6 + i * 0.4, 0.88, 0, 0.03, 0.012, 0.7); this.rib = this.mesh(s); this.rib.castShadow = false;
    // The same things twice: with a steady light, and with one that has gone.
    const make = (n: number, on: boolean) => { const q = new Kit(), c = [[0.3, 0.31, 0.32], [0.36, 0.2, 0.05], [0.12, 0.2, 0.3]][n % 3] as Rgb; q.mat(c, K.metal, n); if (n % 3 === 0) { q.box(0, 0, 0, 0.3, 0.2, 0.24, 0.03); q.at(0.1, 0.2, 0, () => q.lathe([[0.05, 0], [0.05, 0.1], [0, 0.11]], 10)); } else if (n % 3 === 1) { q.lathe([[0.15, 0], [0.17, 0.03], [0.17, 0.2], [0.1, 0.27], [0, 0.28]], 14); } else { q.rod([-0.2, 0.08, 0], [0.18, 0.08, 0], 0.075, 10, 0.065, true); q.ball(0.2, 0.09, 0, 0.1, 10); } if (on) q.glow([0.25, 1, 0.45], 9); else q.mat([0.05, 0.02, 0.02], K.glass); q.ball(n % 3 === 2 ? 0.27 : 0, n % 3 === 2 ? 0.13 : 0.14, n % 3 === 0 ? 0.13 : n % 3 === 1 ? 0.165 : 0.05, 0.038, 8); return q; };
    for (let i = 0; i < 6; i++) { const l = this.mesh(make(i, true)), d = this.mesh(make(i, false)); l.visible = d.visible = false; this.live.push(l); this.dead.push(d); } yield;
  }
  acts(): Act[] { return this.playing ? [this.act('pull', 0, 0.2, 1.3, 3, 'Pull it off the belt', () => this.pull())] : [this.act('belt', 0, 0.2, 1.5, 1.9, 'Sort a load of salvage', () => { this.playing = true; this.clear(); this.sent = this.right = this.wrong = 0; this.wait = 0.4; this.marks = ''; this.h.c.audio.machine('wake', 0.5); })]; }
  private clear() { for (const q of this.run) q.m.visible = false; this.run = []; }
  override stop() { super.stop(); this.clear(); }
  private pull() {
    const q = this.run.filter((p) => p.state === 'on').sort((p, o) => Math.abs(p.x) - Math.abs(o.x))[0];
    if (!q || Math.abs(q.x) > 0.52) { this.h.c.audio.rap('metal', 1, 2); return; }
    q.state = 'got'; q.t = 0; this.tally(q.live);
  }
  private tally(good: boolean) { this.marks += good ? 'y' : 'n'; if (good) { this.right++; this.h.c.audio.click(0.6); } else { this.wrong++; this.h.c.audio.click(0, true); } }
  step(dt: number) {
    const pace = this.playing ? 1.0 + this.sent * 0.055 : 0.25; if (this.rib) this.rib.position.x = ((this.t * pace) % 0.4);
    if (!this.playing) return;
    if ((this.wait -= dt) < 0 && this.sent < PIECES) {
      const live = hash32(this.h.seed, this.sent, Math.floor(this.t)) % 100 < 48, pool = (live ? this.live : this.dead).filter((m) => !m.visible), m = pool[hash32(this.sent, 7) % Math.max(1, pool.length)];
      if (m) { m.visible = true; m.position.set(-2.3, 0.89, 0); m.rotation.y = (this.sent * 1.3) % 0.8 - 0.4; m.scale.setScalar(1); this.run.push({ x: -2.3, live, state: 'on', m, t: 0 }); this.sent++; this.wait = 1.15 / pace; }
    }
    for (const q of [...this.run]) {
      q.t += dt;
      if (q.state === 'on') { const was = q.x; q.x += dt * pace; q.m.position.x = q.x; if (was <= 0.52 && q.x > 0.52) { if (q.live) this.tally(false); else { this.right++; this.marks += 'y'; } } if (q.x > 2.35) { q.m.visible = false; this.run.splice(this.run.indexOf(q), 1); } }
      else { const k = Math.min(1, q.t / 0.45); q.m.position.set(q.x + (1.35 - q.x) * k, 0.89 + Math.sin(k * Math.PI) * 0.55 - k * 0.3, 0.95 * k); if (k >= 1) { q.m.visible = false; this.run.splice(this.run.indexOf(q), 1); this.h.c.audio.rap('metal', 1, 3); } }
    }
    this.h.dial.show({ name: 'Pull the ones with a green light', sub: 'E, as they pass the hatch', marks: this.marks + '-'.repeat(Math.max(0, PIECES - this.marks.length)) });
    if (this.sent >= PIECES && !this.run.some((q) => q.state === 'got' || q.x <= 0.52)) {
      const n = this.right; this.stop();
      if (n >= PIECES - 2) this.h.won('belt', n === PIECES ? 'Not one missed. There are people in that bin who will want to know your name.' : 'That is a good shift. You have an eye. I believe that you have two.', { circuit: 2, powercell: 1 });
      else this.h.says('Some of those were only asleep. We go through the far bin by hand, afterwards. We always do. Try again.');
    }
  }
}

export const customFor = (id: CustomId, S: Seat, h: Host): Custom => new ({ basin: Basin, anvil: Anvil, harp: Harp, haggle: Haggle, lanterns: Lanterns, garden: Garden, hum: Hum, belt: Belt })[id](S, h);
export { Lanterns };
