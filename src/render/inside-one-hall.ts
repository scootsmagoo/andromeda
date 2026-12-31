import * as THREE from 'three';
import type { Rgb } from '../core/math';
import { clamp, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { HullStyle } from '../universe/civ';
import type { InsideOf } from '../game/towns/inside';
import type { City } from './city';
import { DAY, GAIN, Stand, dim, palette, type P3, type Palette, type Piece, type Yard } from './civic/kit';
import { LAMPS } from './lit';
import { RoomDeck, type RoomHit } from './roomdeck';
import { Mat, streetMaterial } from './streetkit';
import type { World } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), q = new THREE.Quaternion();
/** Something solid: middle, half sizes (or one radius), from `b` up to `t`, turned by `a`. Its top can be stood on. `bars` stop people and nothing else. */
export interface Lump { x: number; z: number; hx: number; hz: number; b: number; t: number; a?: number; round?: boolean; bars?: boolean; /** Not there just now. */ off?: boolean }
/** Somewhere one can be: a box or a drum of air, `h` high. Where two meet, one can walk through. */
export type Area = { x0: number; x1: number; z0: number; z1: number; h: number } | { x: number; z: number; r: number; h: number };
const round = (q: Area): q is { x: number; z: number; r: number; h: number } => 'r' in q;
/** Within, with `s` to spare. */
const within = (q: Area, x: number, z: number, s: number) => (round(q) ? (x - q.x) ** 2 + (z - q.z) ** 2 <= (q.r - s) ** 2 : x >= q.x0 + s && x <= q.x1 - s && z >= q.z0 + s && z <= q.z1 - s);

/** What each way of building has its floors, walls and lamps made of, indoors. */
export interface Look { wall: Rgb; wall2: Rgb; dado: Rgb; floor: Rgb; floor2: Rgb; wood: Rgb; lamp: Rgb; steel: Rgb; cloth: Rgb; cloth2: Rgb }
const LOOK: Record<HullStyle, Look> = {
  brass: { wall: [0.6, 0.5, 0.36], wall2: [0.42, 0.33, 0.23], dado: [0.2, 0.085, 0.035], floor: [0.36, 0.3, 0.22], floor2: [0.16, 0.08, 0.05], wood: [0.24, 0.11, 0.045], lamp: [1, 0.76, 0.46], steel: [0.12, 0.11, 0.1], cloth: [0.4, 0.045, 0.035], cloth2: [0.62, 0.4, 0.1] },
  clean: { wall: [0.66, 0.68, 0.68], wall2: [0.46, 0.5, 0.52], dado: [0.16, 0.32, 0.36], floor: [0.5, 0.51, 0.51], floor2: [0.3, 0.33, 0.35], wood: [0.42, 0.3, 0.18], lamp: [0.92, 0.96, 1], steel: [0.32, 0.34, 0.36], cloth: [0.05, 0.3, 0.38], cloth2: [0.8, 0.78, 0.7] },
  patched: { wall: [0.36, 0.28, 0.21], wall2: [0.24, 0.23, 0.2], dado: [0.32, 0.12, 0.04], floor: [0.24, 0.215, 0.19], floor2: [0.15, 0.13, 0.12], wood: [0.27, 0.16, 0.08], lamp: [1, 0.78, 0.48], steel: [0.17, 0.15, 0.13], cloth: [0.45, 0.16, 0.03], cloth2: [0.1, 0.26, 0.28] },
  crystal: { wall: [0.38, 0.36, 0.52], wall2: [0.24, 0.22, 0.38], dado: [0.13, 0.08, 0.26], floor: [0.27, 0.26, 0.36], floor2: [0.13, 0.12, 0.21], wood: [0.2, 0.15, 0.25], lamp: [0.8, 0.82, 1], steel: [0.2, 0.2, 0.27], cloth: [0.2, 0.09, 0.42], cloth2: [0.5, 0.62, 0.75] },
  organic: { wall: [0.56, 0.49, 0.35], wall2: [0.36, 0.33, 0.2], dado: [0.22, 0.13, 0.055], floor: [0.33, 0.25, 0.155], floor2: [0.2, 0.17, 0.085], wood: [0.28, 0.17, 0.075], lamp: [1, 0.86, 0.58], steel: [0.2, 0.18, 0.13], cloth: [0.12, 0.26, 0.07], cloth2: [0.62, 0.42, 0.14] },
  iron: { wall: [0.4, 0.385, 0.37], wall2: [0.2, 0.195, 0.19], dado: [0.05, 0.048, 0.05], floor: [0.19, 0.185, 0.18], floor2: [0.05, 0.048, 0.05], wood: [0.075, 0.035, 0.025], lamp: [1, 0.8, 0.66], steel: [0.09, 0.09, 0.095], cloth: [0.42, 0.012, 0.018], cloth2: [0.09, 0.088, 0.09] },
};
export const lookOf = (style: HullStyle) => LOOK[style];
/** The same colour with some of the wind taken out of it: what is right on a crane in the sun shouts under a lamp. */
export const mute = (c: Rgb, s: number, k: number): Rgb => { const g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return [(c[0] + (g - c[0]) * s) * k, (c[1] + (g - c[1]) * s) * k, (c[2] + (g - c[2]) * s) * k]; };

export interface Lamp { x: number; y: number; z: number; r: number; p: number; c?: Rgb; /** Read every frame, for a fire that comes and goes. */ k?: number }
/** Sets the lamps for whatever is drawn with `world.self`, and has it lit as after dark at any hour, so that lamps are lamps. */
class Lights extends THREE.Object3D {
  constructor(private d: Hall) { super(); }
  override updateMatrixWorld(force?: boolean) {
    super.updateMatrixWorld(force); const d = this.d, L = d.lit, view = d.cam.matrixWorldInverse, n = Math.min(LAMPS, d.lamps.length);
    for (let i = 0; i < n; i++) { const l = d.lamps[i]!, c = l.c ?? d.look.lamp, p = l.p * (l.k ?? 1); a.set(l.x, l.y, l.z).applyMatrix4(this.matrixWorld).applyMatrix4(view); L.uLamp.value[i]!.set(a.x, a.y, a.z, l.r); L.uLampC.value[i]!.set(c[0] * p, c[1] * p, c[2] * p); }
    L.uLampN.value = n; L.uSunV.value.set(0, -1, 0).applyQuaternion(this.getWorldQuaternion(q)).transformDirection(view); GAIN.value = 0.9; DAY.value.setRGB(0.5, 0.48, 0.45);
  }
}

const SHAFT = { v: `attribute vec3 aHue; varying vec2 vU; varying vec3 vH;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { vU = uv; vH = aHue; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`, f: `uniform vec3 uDay; uniform float uOn; varying vec2 vU; varying vec3 vH;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
#include <logdepthbuf_fragment>
  float e = smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.75, vU.x), y = vU.y; gl_FragColor = vec4(uDay * vH * uOn * e * (y > 1.5 ? smoothstep(1.55, 1.75, y) * smoothstep(2.45, 2.25, y) : y * y * 0.35), 1.0); }` };

/**
 * The inside of a public building: `RoomDeck` for whoever plans one out of areas and lumps, drawn with the same kit as its outside
 * (`Stand` and `Piece`, in the room's own metres, floor at 0). Shut the plan with `seal` before anybody comes in.
 */
export class Hall extends RoomDeck {
  readonly door = { pos: V(), face: V(0, 0, -1) };
  readonly look: Look; readonly pal: Palette; readonly style: HullStyle; readonly rng: Rng; readonly s: Stand; readonly clock = { value: 0 };
  readonly areas: Area[] = []; readonly lumps: Lump[] = []; readonly lamps: Lamp[] = [];
  /** Things that move, told the time every frame. */ readonly turns: ((dt: number, time: number) => void)[] = [];
  /** How light it is outside, 0 to 1. */ day = 1;
  private pane = { value: new THREE.Color(1, 1, 1) }; private paneMat: THREE.MeshBasicMaterial; private shaft: { uDay: { value: THREE.Color }; uOn: { value: number } } = { uDay: { value: new THREE.Color() }, uOn: { value: 0 } };
  private panes: number[] = []; private paneHue: number[] = []; private beams: number[] = []; private beamUv: number[] = []; private beamHue: number[] = [];
  private bin: { dispose(): void }[] = []; private done = false;
  get lit() { return this.world.self; } get cam() { return this.world.camera; }
  constructor(world: World, city: City, readonly of: InsideOf, radius = 60) {
    super(world, { id: `inside${of.what}`, name: of.name, seed: of.seed }, radius);
    this.style = of.style; const K = LOOK[of.style], Q = palette(of.style); this.look = { ...K, cloth: mute(K.cloth, 0.3, 0.62), cloth2: mute(K.cloth2, 0.3, 0.7), dado: mute(K.dado, 0.35, 0.85), wood: mute(K.wood, 0.28, 0.92) }; this.pal = { ...Q, paint: mute(Q.paint, 0.38, 0.62), paint2: mute(Q.paint2, 0.38, 0.62) }; this.rng = new Rng(hash32(of.seed, 0x1451)); this.glow.setRGB(0.34, 0.33, 0.32);
    const L = city.layout, street = streetMaterial(world.self, { ...city.kit, uClock: this.clock }, city.signs.tex, 400, 500); this.bin.push(street);
    // The kit draws for blocks of a town. This is one block, flat, in the middle of nowhere, with its corner at the origin.
    const block = { eu: [1, 0, 0], ev: [0, 0, 1], dir: [0, 1, 0], ground: 0, key: of.seed, zone: of.block.zone }, yard = { city: { layout: { look: () => L.look(of.block), style: of.style, R: 0 }, signs: city.signs, kit: city.kit }, body: { lit: world.self, heightAt: () => 0 }, street, clock: this.clock, reach: 400 };
    this.s = new Stand(yard as unknown as Yard, block as unknown as Stand['o'], of.scheme, of.what); (this.s as { pal: Palette }).pal = this.pal; this.group.add(this.s.root); this.group.add(new Lights(this));
    this.paneMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true }); this.bin.push(this.paneMat);
  }
  piece(into?: THREE.Object3D) { return this.plates(this.s.piece(into, 90)); }
  /** Plate, seen from near by: in bigger sheets than on a building across the square, and less of a patchwork. */
  private plates(p: Piece) { const u = p.use.bind(p); p.use = (m, a, b = a, k = 1) => (m === Mat.Plate ? u(m, a, [a[0] + (b[0] - a[0]) * 0.35, a[1] + (b[1] - a[1]) * 0.35, a[2] + (b[2] - a[2]) * 0.35], k * 2.6) : u(m, a, b, k)); return p; }
  /** A frame of its own that can be moved about, filled by `draw`. */
  thing(x: number, y: number, z: number, draw: (p: Piece) => void, into?: THREE.Object3D) { const f = this.s.frame(x, y, z, into), p = this.plates(this.s.piece(f, 40)); draw(p); p.done(); return f; }

  // ---- The plan

  area(x0: number, x1: number, z0: number, z1: number, h: number) { this.areas.push({ x0, x1, z0, z1, h }); }
  drum(x: number, z: number, r: number, h: number) { this.areas.push({ x, z, r, h }); }
  solid(x: number, z: number, hx: number, hz: number, t: number, b = 0, turn = 0, bars = false): Lump { const l: Lump = { x, z, hx, hz, b, t, a: turn, bars }; this.lumps.push(l); return l; }
  post(x: number, z: number, r: number, t: number, b = 0): Lump { const l: Lump = { x, z, hx: r, hz: r, b, t, round: true }; this.lumps.push(l); return l; }

  // ---- Daylight

  /** A piece of window by its corners, with what colour it lets in. As bright as it is outside. */
  glass(A: P3, B: P3, C: P3, D: P3, c: Rgb = [1, 1, 1]) { for (const p of [A, B, C, A, C, D]) { this.panes.push(...p); this.paneHue.push(...c); } }
  /** Glass that goes about with a frame of its own: says where each piece is, in the frame's axes. */
  slit(into: THREE.Object3D) { const at: number[] = [], hue: number[] = []; this.more.push({ into, at, hue }); return (A: P3, B: P3, C: P3, D: P3, c: Rgb = [1, 1, 1]) => { for (const p of [A, B, C, A, C, D]) { at.push(...p); hue.push(...c); } }; }
  private more: { into: THREE.Object3D; at: number[]; hue: number[] }[] = [];
  /** Light coming in through a gap from A to B, going the way of `d` until it is on the floor, and the patch it makes there. */
  sunbeam(A: P3, B: P3, d: P3, c: Rgb = [1, 0.95, 0.85], patch = 1.6) {
    const k = (p: P3) => (0.04 - p[1]) / d[1], at = (p: P3, t: number): P3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t], a1 = at(A, k(A)), b1 = at(B, k(B));
    const l = Math.hypot(d[0], d[2]) || 1, off: P3 = [(d[0] / l) * patch, 0, (d[2] / l) * patch], add = (p: P3, o: number): P3 => [p[0] + off[0] * o, p[1], p[2] + off[2] * o];
    for (const [Q, v] of [[[a1, b1, B, A], [0, 0, 1, 1]], [[add(a1, -1), add(b1, -1), add(b1, 1), add(a1, 1)], [1.5, 1.5, 2.5, 2.5]]] as const) for (const i of [0, 1, 2, 0, 2, 3]) { this.beams.push(...Q[i]!); this.beamUv.push(i === 1 || i === 2 ? 1 : 0, v[i]!); this.beamHue.push(...c); }
  }
  /** Everything that has been planned is there from now on. */
  seal() {
    const mesh = (pos: number[], hue: number[], name: string, uv: number[] | null, m: THREE.Material) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute(name, new THREE.Float32BufferAttribute(hue, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.bin.push(g); return new THREE.Mesh(g, m); };
    if (this.panes.length) this.group.add(mesh(this.panes, this.paneHue, 'color', null, this.paneMat));
    if (this.beams.length) { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.shaft, vertexShader: SHAFT.v, fragmentShader: SHAFT.f }); this.bin.push(m); const b = mesh(this.beams, this.beamHue, 'aHue', this.beamUv, m); b.renderOrder = 6; this.group.add(b); }
    for (const q of this.more) q.into.add(mesh(q.at, q.hue, 'color', null, this.paneMat)); this.more = [];
    this.panes = []; this.beams = []; this.paneHue = []; this.beamHue = []; this.beamUv = []; this.done = true;
  }
  get ready() { return this.done; }

  // ---- What is where

  private on(l: Lump, x: number, z: number, r = 0) {
    const dx = x - l.x, dz = z - l.z; if (l.round) return dx * dx + dz * dz < (l.hx + r) ** 2;
    const c = Math.cos(l.a ?? 0), s = Math.sin(l.a ?? 0); return Math.abs(dx * c + dz * s) < l.hx + r && Math.abs(dz * c - dx * s) < l.hz + r;
  }
  floor(x: number, y: number, z: number) {
    if (!this.areas.some((q) => within(q, x, z, -0.3))) return null;
    let f = 0; for (const l of this.lumps) if (!l.off && !l.bars && l.t > f && l.t <= y + 0.5 && this.on(l, x, z)) f = l.t; return f;
  }
  ceiling(x: number, y: number, z: number) {
    let h = 0; for (const q of this.areas) if (q.h > h && within(q, x, z, -0.05)) h = q.h;
    for (const l of this.lumps) if (!l.off && !l.bars && l.b > y + 1 && l.b < h && this.on(l, x, z)) h = l.b; return h || 3;
  }
  collide(p: THREE.Vector3, r: number) {
    for (let n = 0; n < 2; n++) {
      for (const l of this.lumps) {
        if (l.off || p.y > l.t - 0.42 || p.y + 1.6 < l.b) continue; const dx = p.x - l.x, dz = p.z - l.z;
        if (l.round) { const d = Math.hypot(dx, dz), R = l.hx + r; if (d < R) { if (d < 1e-4) p.x += R; else { p.x = l.x + (dx / d) * R; p.z = l.z + (dz / d) * R; } } continue; }
        const c = Math.cos(l.a ?? 0), s = Math.sin(l.a ?? 0), u = dx * c + dz * s, w = dz * c - dx * s, ox = l.hx + r - Math.abs(u), oz = l.hz + r - Math.abs(w); if (ox <= 0 || oz <= 0) continue;
        const U = ox < oz ? u + (u < 0 ? -ox : ox) : u, W = ox < oz ? w : w + (w < 0 ? -oz : oz); p.x = l.x + U * c - W * s; p.z = l.z + U * s + W * c;
      }
      this.keep(p, r);
    }
  }
  /** Nobody leaves by the wall. */
  private keep(p: THREE.Vector3, r: number) {
    let best = Infinity, x = p.x, z = p.z;
    for (const q of this.areas) {
      if (p.y + 1.5 > q.h && q.h < 90 && p.y > 0.6) continue; if (within(q, p.x, p.z, r)) return; let cx: number, cz: number;
      if (round(q)) { const d = Math.hypot(p.x - q.x, p.z - q.z) || 1, k = Math.min(1, Math.max(0, q.r - r) / d); cx = q.x + (p.x - q.x) * k; cz = q.z + (p.z - q.z) * k; } else { cx = clamp(p.x, q.x0 + r, q.x1 - r); cz = clamp(p.z, q.z0 + r, q.z1 - r); }
      const d = (cx - p.x) ** 2 + (cz - p.z) ** 2; if (d < best) { best = d; x = cx; z = cz; }
    }
    p.x = x; p.z = z;
  }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null {
    let best = max; const n = V(); let hit = false; const o = from, d = dir;
    // Through one body of air into the next, for as long as there is a next.
    let t = 0; for (let guard = 0; guard < 14 && t < best; guard++) {
      let far = -1, nx = 0, ny = 0, nz = 0; const e = t + 1e-3, px = o.x + d.x * e, py = o.y + d.y * e, pz = o.z + d.z * e;
      for (const q of this.areas) {
        if (py < -1e-3 || py > q.h || !within(q, px, pz, 0)) continue; let out = Infinity, ax = 0, ay = 0, az = 0;
        if (d.y > 1e-9) { out = (q.h - o.y) / d.y; ay = -1; } else if (d.y < -1e-9) { out = -o.y / d.y; ay = 1; }
        if (round(q)) { const u = o.x - q.x, w = o.z - q.z, A = d.x * d.x + d.z * d.z; if (A > 1e-12) { const B = u * d.x + w * d.z, k = (-B + Math.sqrt(Math.max(0, B * B - A * (u * u + w * w - q.r * q.r)))) / A; if (k < out) { out = k; ay = 0; ax = -(u + d.x * k) / q.r; az = -(w + d.z * k) / q.r; } } }
        else {
          const kx = d.x > 1e-9 ? (q.x1 - o.x) / d.x : d.x < -1e-9 ? (q.x0 - o.x) / d.x : Infinity, kz = d.z > 1e-9 ? (q.z1 - o.z) / d.z : d.z < -1e-9 ? (q.z0 - o.z) / d.z : Infinity;
          if (kx < out) { out = kx; ax = -Math.sign(d.x); ay = az = 0; } if (kz < out) { out = kz; az = -Math.sign(d.z); ax = ay = 0; }
        }
        if (out > far) { far = out; nx = ax; ny = ay; nz = az; }
      }
      if (far < 0) { if (t < best) { best = t; hit = true; if (!guard) n.copy(d).negate(); } break; }
      t = Math.max(far, t + 1e-3); n.set(nx, ny, nz); if (ny > 0) { if (t < best) { best = t; hit = true; } break; }
    }
    for (const l of this.lumps) {
      if (l.bars || l.off) continue; const c = Math.cos(l.a ?? 0), s = Math.sin(l.a ?? 0), ux = o.x - l.x, uz = o.z - l.z, x = ux * c + uz * s, z = uz * c - ux * s, dx = d.x * c + d.z * s, dz = d.z * c - d.x * s;
      let t0 = 0, t1 = best, ax = 0, ay = 0, az = 0;
      if (Math.abs(d.y) < 1e-9) { if (o.y < l.b || o.y > l.t) continue; } else { const u = (l.b - o.y) / d.y, w = (l.t - o.y) / d.y; if (Math.min(u, w) > t0) { t0 = Math.min(u, w); ay = -Math.sign(d.y); } t1 = Math.min(t1, Math.max(u, w)); }
      if (l.round) { const A = dx * dx + dz * dz, B = x * dx + z * dz, C = x * x + z * z - l.hx * l.hx, D = B * B - A * C; if (A < 1e-12) { if (C > 0) continue; } else { if (D < 0) continue; const u = (-B - Math.sqrt(D)) / A, w = (-B + Math.sqrt(D)) / A; if (u > t0) { t0 = u; ay = 0; ax = (x + dx * u) / l.hx; az = (z + dz * u) / l.hx; } t1 = Math.min(t1, w); } }
      else { let miss = false; for (const [p, v, h, i] of [[x, dx, l.hx, 0], [z, dz, l.hz, 1]] as const) { if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) miss = true; continue; } const u = (-Math.sign(v) * h - p) / v, w = (Math.sign(v) * h - p) / v; if (u > t0) { t0 = u; ay = 0; ax = i ? 0 : -Math.sign(v); az = i ? -Math.sign(v) : 0; } t1 = Math.min(t1, w); } if (miss) continue; }
      if (t0 <= 0 || t0 >= t1 || t0 >= best) continue; best = t0; hit = true; n.set(ax * c - az * s, ay, ax * s + az * c);
    }
    return hit && best < max ? { d: best, normal: n } : null;
  }

  override update(dt: number, time: number, cam: THREE.Vector3) {
    super.update(dt, time, cam); this.clock.value = time % 3600; this.world.eye = 0.92;
    const mu = a.set(0, 1, 0).applyQuaternion(this.quat).dot(this.world.nearest.sunDir), day = (this.day = smoothstep(-0.12, 0.28, mu)), low = smoothstep(0.45, 0.05, mu) * day, P = this.pane.value;
    P.setRGB(0.03 + day * (2.1 + low * 1.1), 0.045 + day * (2.4 - low * 0.5), 0.1 + day * (2.9 - low * 1.6)); this.paneMat.color.copy(P); this.shaft.uDay.value.setRGB(1, 0.94 - 0.2 * low, 0.84 - 0.42 * low); this.shaft.uOn.value = 0.24 * day;
    this.glow.setRGB(0.3 + 0.12 * day, 0.29 + 0.125 * day, 0.285 + 0.135 * day);
    for (const f of this.turns) f(dt, time);
  }
  override dispose() { this.world.eye = null; this.world.self.uLampN.value = 0; this.s.dispose(); for (const b of this.bin) b.dispose(); super.dispose(); }
}
export { Mat, dim };
