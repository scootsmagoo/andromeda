import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { K, Kit } from '../../../render/stationkit';
import { properName } from '../../../universe/names';
import { MotorPlace, V, type Ctx, type Opt, type Person, type PlotStead, type V3 } from '../motor/base';
import type { Soul } from '../../places/open';
import { garrison } from './save';
import { Legion } from '../../../render/legion';

export { K, Kit, V, hash32, Rng, clamp, properName, THREE };
export type { Act } from '../../field';
export type { Ctx, Opt, Person, PlanetBody, PlotStead, Rgb, Soul, V3 };
export const UNIFORM: Rgb = [0.055, 0.055, 0.065], TRIM: Rgb = [0.42, 0.03, 0.03], DRAB: Rgb = [0.42, 0.38, 0.3], LAMP: Rgb = [1, 0.66, 0.34], COLD: Rgb = [0.85, 0.92, 1], IRON: Rgb = [0.1, 0.1, 0.11], STEEL: Rgb = [0.26, 0.27, 0.29], STONE: Rgb = [0.4, 0.38, 0.34], WOOD: Rgb = [0.2, 0.11, 0.055], CANVAS: Rgb = [0.3, 0.27, 0.18], BRASS: Rgb = [0.55, 0.36, 0.11], LEAF: Rgb = [0.055, 0.12, 0.035], RED: Rgb = [0.4, 0.03, 0.028], WHITE: Rgb = [0.72, 0.7, 0.64], TAR: Rgb = [0.05, 0.05, 0.055];
export const CIVIL: readonly Rgb[] = [[0.3, 0.1, 0.07], [0.09, 0.16, 0.25], [0.34, 0.27, 0.14], [0.13, 0.2, 0.12], [0.26, 0.12, 0.24], [0.4, 0.34, 0.26], [0.14, 0.13, 0.16]];

/** Light in the air, added to the picture as it is drawn. */
const beamMat = (uniforms: Record<string, THREE.IUniform>, vp: string, v: string, fp: string, f: string) => new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\n${vp}\nvoid main() { ${v}\n#include <logdepthbuf_vertex>\n}`, fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${fp}\nvoid main() {\n#include <logdepthbuf_fragment>\n${f}\n}` });
/** What the five plots of the Garrison have in common: uniforms, yard things, lights that sweep, people who pass the time, and what the ward has come to. */
export abstract class Post extends MotorPlace {
  /** 0 by day to 1 after dark. */ night = 0; private sun = V(); private beams: { m: THREE.Mesh; u: Record<string, THREE.IUniform>; x: number; y: number; z: number; a: number; w: number; v: number }[] = []; private passing: { s: Soul; spots: readonly (readonly [number, number])[]; wait: number; r: Rng; pace: number }[] = []; protected after: { t: number; f(): void }[] = [];
  constructor(s: PlotStead, b: PlanetBody, c: Ctx, people = 24, rooms = 10) { super(s, b, c, rooms); const q = c.world.pipe.spec ? c.world.lean : c.world.lean * 0.7; this.most = Math.round(people * (0.5 + 0.5 * clamp(q, 0, 1))); }
  get g() { return garrison(this.c); }
  /** The third file has made up its mind, or the whole ward has. */ get slack() { return !this.his || this.g.file === 1; }
  /** In so many seconds, if anybody is still here. */ soonest(t: number, f: () => void) { this.after.push({ t, f }); }
  /** Something done, its weight, and what it does to the ward; a second time is worth a third. */
  protected deed(key: string, sway: number, why: string): number { const n = this.reign.do(`garrison.${key}`); this.reign.sway('garrison', n > 1 ? sway / 3 : sway, why); return n; }
  protected soul(x: number, z: number, turn: number, o: Partial<Soul> = {}, y?: number): Soul { const g = y ?? Math.max(this.ground(x, z), this.S.floor(x, this.ground(x, z) + 1.5, z)); return this.add({ pos: V(x, g, z), face: V(Math.sin(turn), 0, Math.cos(turn)), seed: hash32(this.stead.seed, this.souls.length, 0x6a), cast: 0, ...o }); }
  protected soldier(x: number, z: number, turn: number, o: Partial<Soul> = {}, y?: number) { return this.soul(x, z, turn, { cloth: UNIFORM, trim: TRIM, hat: 1, cast: 6, ...o }, y); }
  /** Somebody who wanders between spots and stops a while at each. */
  protected stroll(s: Soul, spots: readonly (readonly [number, number])[], pace = 1.3) { this.passing.push({ s, spots, wait: 1, r: new Rng(s.seed), pace }); return s; }
  /** A light on a pole that looks about after dark: `a` the middle of its sweep and `w` half of it. */
  protected sweep(x: number, y: number, z: number, a: number, w: number, long = 62, rgb: Rgb = [1, 0.9, 0.72]) {
    const g = new THREE.BufferGeometry(), P: number[] = [], Q: number[] = [], I: number[] = [], n = 14; for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2; P.push(Math.cos(t) * 0.35, Math.sin(t) * 0.35, 0, Math.cos(t) * long * 0.1, Math.sin(t) * long * 0.1, long); Q.push(i / n, 0, i / n, 1); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I);
    const u = { uK: { value: 0 }, uC: { value: new THREE.Vector3(...rgb) } }, m = new THREE.Mesh(g, beamMat(u, 'attribute vec2 aQ; varying vec2 vQ; varying float vF;', 'vQ = aQ; vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * vec3(position.xy + vec2(1e-4), -0.1 * length(position.xy))); vF = abs(dot(n, normalize(-v.xyz + vec3(1e-5)))); gl_Position = projectionMatrix * v;', 'varying vec2 vQ; varying float vF; uniform float uK; uniform vec3 uC;', 'float a = 1.0 - clamp(vQ.y, 0.0, 1.0); gl_FragColor = vec4(uC * uK * (0.035 + 0.3 * a * a * a) * smoothstep(0.0, 0.75, vF) * smoothstep(0.0, 0.25, a), 1.0);')); m.frustumCulled = false; m.renderOrder = 5; m.visible = false; this.group.add(m); this.bin.push(g, m.material as THREE.Material); this.beams.push({ m, u, x, y, z, a, w, v: 0.2 + (this.beams.length % 3) * 0.06 });
  }
  /** What the lights follow, when they follow something. */ protected hunt: V3 | null = null;

  // ---- Six of them, in step, round the block
  private beat: { L: Legion; a: number; q: number; f: number } | null = null;
  /** Out on patrol along the pavement, `q` metres from the middle. */
  protected patrol(q = 81) { this.later(() => { const L = new Legion(this.c.world, this.group, { cohorts: [{ x: 0, z: 0, files: 2, ranks: 3, ry: 0 }], sentries: [], round: null }, new THREE.Vector4(0, 0, 0, 0), [1, 0.95, 0.9]); L.stroll = new Float32Array(6); this.beat = { L, a: hash32(this.stead.seed, 9) % 600, q, f: 0 }; }); }
  private step(dt: number) {
    const b = this.beat; if (!b) return; const on = this.far < 260 && !this.c.room, v = on ? (this.slack ? 0 : 1.5) : 0, side = b.q * 2, l = ((b.a % (side * 4)) + side * 4) % (side * 4), s = Math.floor(l / side), e = l - s * side - b.q; b.a += v * dt; if (this.slack) b.a = side * 2.22;
    // Clockwise, and square about it. Once nobody is counting they stand in the sun by the gate instead.
    const x = s === 0 ? e : s === 1 ? b.q : s === 2 ? -e : -b.q, z = s === 0 ? -b.q : s === 1 ? e : s === 2 ? b.q : -e, ry = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][s]!; b.f += Math.atan2(Math.sin(ry - b.f), Math.cos(ry - b.f)) * Math.min(1, dt * 4); const c = Math.cos(b.f), sn = Math.sin(b.f);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const o = i * 3 + j, g = b.L.list[o]!, u = (i - 0.5) * 1.1, w = (j - 1) * 1.5, sl = this.slack ? 1 : 0; g.x = x + u * c + w * sn + sl * Math.sin(o * 2.7) * 0.8; g.z = z - u * sn + w * c + sl * Math.cos(o * 1.9) * 0.6; g.y = on ? this.ground(g.x, g.z) : -500; g.ry = b.f + sl * (o * 2.1); b.L.stroll![o] = v; }
    const day = 1 - this.night * 0.82; b.L.key(day, day * 0.95, day * 0.9); b.L.update(this.t, this.me); if (on && v && Math.floor(this.t * 1.9) !== Math.floor((this.t - dt) * 1.9)) { const n = this.ear(x, z, 34); if (n > 0) this.c.audio.rap('drum', n * 0.5, 0.35); }
  }
  override dispose() { this.beat?.L.dispose(); super.dispose(); }

  // ---- Things that stand about. Each on its own bit of ground
  protected at(x: number, z: number, fn: (k: Kit) => void, r = 0, y = this.ground(x, z)) { this.kit.at(x, y, z, () => fn(this.kit), r); return y; }
  protected solid(x: number, z: number, hx: number, hz: number, h: number, r = 0, top = false, y = this.ground(x, z)) { this.S.box({ x, z, r, hx, hz, y0: y - 1, y1: y + h, top }); }
  protected post(x: number, z: number, h = 5, c: Rgb = LAMP, far = true) { const y = this.at(x, z, (k) => { k.mat(IRON).lathe([[0.2, 0], [0.16, 0.5], [0.08, 0.7], [0.06, h]], 8); k.box(0, h - 0.05, 0.3, 0.12, 0.1, 0.8, 0.02); k.glow(c, 5).box(0, h - 0.14, 0.55, 0.3, 0.09, 0.42, 0.02); }, x > 0 ? -0.6 : 0.6); this.lamp(x, y + h - 0.3, z + 0.4, c, 1.7, 9, far); this.solid(x, z, 0.15, 0.15, h); }
  protected seat2(x: number, z: number, r = 0, l = 2.4) { this.at(x, z, (k) => { k.mat(WOOD).box(0, 0.42, 0, l, 0.08, 0.42, 0.015); k.box(0, 0.62, -0.22, l, 0.3, 0.05, 0.01); k.mat(IRON); for (const s of [-1, 1]) { k.box(s * (l / 2 - 0.2), 0, 0, 0.07, 0.42, 0.4); k.box(s * (l / 2 - 0.2), 0.4, -0.22, 0.07, 0.5, 0.06); } }, r); this.solid(x, z, l / 2, 0.24, 0.5, r, true); }
  /** A hedge, clipped to a cube, by order, in a tub, to match. */
  protected cube(x: number, z: number, s = 1.3, r = 0) { this.at(x, z, (k) => { k.mat(STONE, K.wall).box(0, 0, 0, s + 0.2, 0.5, s + 0.2, 0.03); k.mat(LEAF, K.leaf).box(0, 0.45, 0, s, s, s, 0.06); k.mat([0.08, 0.16, 0.05], K.leaf); for (let i = 0; i < 10; i++) { const h = hash32(Math.round(x * 7), Math.round(z * 7), i); k.box(((h & 15) / 15 - 0.5) * s, 0.55 + (((h >> 4) & 15) / 15) * s * 0.8, ((h >> 8) & 1 ? 1 : -1) * s * 0.5, 0.2, 0.2, 0.05, 0.02); } }, r); this.solid(x, z, s / 2 + 0.1, s / 2 + 0.1, s + 0.5, r, true); }
  protected bags(x: number, z: number, l: number, r = 0, rows = 3) { this.at(x, z, (k) => { for (let j = 0; j < rows; j++) for (let i = 0, n = Math.round(l / 0.62) - (j % 2); i < n; i++) { const t = 0.8 + ((i * 7 + j * 5) % 5) * 0.08; k.mat([CANVAS[0] * t, CANVAS[1] * t, CANVAS[2] * t], K.leaf).box((i - (n - 1) / 2) * 0.62, j * 0.27, ((i + j) % 2) * 0.04, 0.64, 0.3, 0.42, 0.11); } }, r); this.solid(x, z, l / 2, 0.28, rows * 0.27 + 0.05, r, true); }
  protected box2(x: number, z: number, s: number, h = s, r = 0, c: Rgb = [0.17, 0.17, 0.1], on = 0) { const y = this.ground(x, z) + on; this.kit.at(x, y, z, () => { const k = this.kit; k.mat(c, K.hull).box(0, 0, 0, s, h, s, 0.03); k.mat(IRON); for (const e of [-1, 1]) { k.box(e * (s / 2 - 0.12), 0, 0, 0.08, h + 0.03, s + 0.04, 0.01); } k.mat(BRASS).box(0, h * 0.5, s / 2 + 0.01, s * 0.24, h * 0.16, 0.03); }, r); this.solid(x, z, s / 2, s / 2, h, r, true, y); }
  protected drum2(x: number, z: number, c: Rgb = RED) { this.at(x, z, (k) => { k.mat(c, K.paint).lathe([[0, 0], [0.3, 0], [0.31, 0.06], [0.29, 0.1], [0.29, 0.42], [0.31, 0.46], [0.29, 0.5], [0.29, 0.84], [0.31, 0.88], [0.3, 0.92], [0, 0.9]], 14); }); this.solid(x, z, 0.3, 0.3, 0.92, 0, true); }
  /** A hut with a hatch in front and somebody's lamp in it: `r` 0 opens to +z. */
  protected hut(x: number, z: number, w: number, d: number, r: number, c: Rgb, name: string, light: Rgb = LAMP) {
    const y = this.ground(x, z), h = 2.7, cs = Math.cos(r), sn = Math.sin(r); this.kit.at(x, y, z, () => { const k = this.kit; k.mat([0.16, 0.15, 0.14], K.wall).box(0, -0.6, 0, w + 0.3, 0.72, d + 0.3, 0.02); k.mat(c, K.wall); k.box(0, 0.1, -d / 2 + 0.07, w, h, 0.14); for (const e of [-1, 1]) k.box(e * (w / 2 - 0.07), 0.1, 0, 0.14, h, d); k.box(0, 0.1, d / 2 - 0.07, w, 1, 0.14); k.box(0, 2.3, d / 2 - 0.07, w, 0.5, 0.14); k.mat(WOOD).box(0, 1.08, d / 2 + 0.1, w - 0.2, 0.07, 0.6, 0.02); k.mat(IRON, K.metal).box(0, h + 0.1, 0.25, w + 0.5, 0.12, d + 1, 0.03); k.glow(light, 3.2).box(0, 2.25, d / 2 - 0.3, w * 0.5, 0.06, 0.12); k.mat(TAR).box(0, 2.42, d / 2 + 0.02, Math.min(w - 0.1, name.length * 0.22 + 0.5), 0.36, 0.06, 0.01); k.text(this.signs, name, 0, 2.6, d / 2 + 0.07, 0.24, [1, 0.78, 0.45], 1.6, w - 0.4); }, r);
    this.lamp(x + sn * (d / 2 - 0.3), y + 2, z + cs * (d / 2 - 0.3), light, 2.2, 6, true); this.S.box({ x, z, r, hx: w / 2, hz: d / 2, y0: y - 1, y1: y + h }); return { x: x + sn * (d / 2 - 0.9), z: z + cs * (d / 2 - 0.9), y: y + 0.1, turn: r };
  }
  /** A line with things on it, drying. */
  protected washing(ax: number, az: number, bx: number, bz: number, h: number, list: readonly Rgb[]) { const k = this.kit, ga = this.ground(ax, az), gb = this.ground(bx, bz), l = Math.hypot(bx - ax, bz - az), r = Math.atan2(-(bz - az), bx - ax), n = Math.floor(l / 0.95); k.mat(IRON); k.rod([ax, ga, az], [ax, ga + h, az], 0.05, 5); k.rod([bx, gb, bz], [bx, gb + h, bz], 0.05, 5); k.rod([ax, ga + h, az], [bx, gb + h, bz], 0.012, 3); for (let i = 1; i < n; i++) { if (i % 7 === 3) continue; const f = i / n, c = list[(i * 5) % list.length]!; k.mat(c, K.leaf); k.at(ax + (bx - ax) * f, ga + (gb - ga) * f + h, az + (bz - az) * f, () => { const w = i % 3 ? 0.36 : 0.26, d = i % 3 ? 0.9 : 1.2, e = 0.06 * Math.sin(i * 2.3); for (const s of [1, -1]) k.quad([-w * s, -d, e], [w * s, -d, -e], [w * s, 0, 0], [-w * s, 0, 0]); }, r); } }

  // ---- Every frame
  tick(dt: number) {
    const u = this.sun.copy(this.stead.dir).applyQuaternion(this.body.quat).dot(this.body.sunDir); this.night = clamp(0.5 - u * 4, 0, 1);
    for (let i = this.after.length - 1; i >= 0; i--) { const q = this.after[i]!; if ((q.t -= dt) <= 0) { this.after.splice(i, 1); q.f(); } }
    for (const q of this.beams) { const on = this.night > 0.3 && this.far < 700 && !this.c.room, h = this.hunt; q.m.visible = on; if (!on) continue; q.u.uK!.value = this.night * (this.slack ? 0.35 : 1); let yaw = q.a + Math.sin(this.t * q.v + q.a * 3) * q.w, tip = 0.36 + 0.06 * Math.sin(this.t * 0.31 + q.a); if (h && Math.hypot(h.x - q.x, h.z - q.z) < 90) { yaw = Math.atan2(h.x - q.x, h.z - q.z); tip = Math.atan2(q.y - h.y, Math.hypot(h.x - q.x, h.z - q.z)); } q.m.position.set(q.x, q.y, q.z); q.m.rotation.set(tip, yaw, 0, 'YXZ'); }
    if (this.far < 220 && !this.c.room) for (const q of this.passing) if (!q.s.gone && !q.s.goal && q.s.hp > 0 && (q.wait -= dt) < 0) { const [x, z] = q.r.pick(q.spots); q.wait = q.r.range(2, 12); q.s.pace = q.pace; q.s.goal = V(x + q.r.range(-1.2, 1.2), 0, z + q.r.range(-1.2, 1.2)); }
    this.step(dt); super.tick(dt);
  }
  /** How near something is, 0 to 1, for the ear. */ ear(x: number, z: number, far = 70) { return clamp(1 - Math.hypot(x - this.me.x, z - this.me.z) / far, 0, 1); }
  protected gone_(x: number, z: number) { return Math.hypot(x - this.me.x, z - this.me.z); }
}
