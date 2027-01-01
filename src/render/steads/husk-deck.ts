import * as THREE from 'three';
import { TAU, clamp, damp, mixRgb, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { spare, spent } from '../../core/spare';
import { DUCT, LAP, walkable, type HLink, type HRoom, type HuskPlan } from '../../universe/husk';
import { Plan, roofAt, shell, within, type Area, type Coat, type Solid } from '../inside-two-deck';
import { LAMPS, makeLit, type LitUniforms } from '../lit';
import { RoomDeck } from '../roomdeck';
import { K, Kit, Signs, hullMaterial, hullUniforms, livery, type HullUniforms } from '../stationkit';
import { thingMat } from '../things';
import type { World } from '../world';
import { DARK, RUST, SKINS, cyl, drawThing, litterAt, live, type Skin } from './husk-props';

/**
 * The inside of an abandoned base. Each breaker has its own mesh with its own lamps baked in, turned up and down as one: what is off costs
 * nothing and what flickers costs one number. What moves, or shines by itself, goes through the ten lamps everybody shares.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a_ = V(), b_ = V(), q_ = new THREE.Quaternion();
interface Bulb { x: number; y: number; z: number; c: Rgb; p: number; k: number; sec: number; area: number }
export interface Lamp { x: number; y: number; z: number; /** Metres it reaches. */ r: number; c: Rgb; /** How bright, 0 for off. */ p: number }
export interface Door { l: HLink; /** 0 shut, 1 open. */ k: number; want: number; parts: { m: THREE.Object3D; ax: number; az: number; go: number; drop?: number }[]; solids: Solid[] }
export interface Outdoors { sun: THREE.Vector3; sunC: THREE.Color; air: THREE.Color; /** 0 no air to speak of, 1 plenty. */ thick: number; ground: Rgb; ball: { dir: THREE.Vector3; r: number; a: Rgb; b: Rgb; bands: number; ring: number } | null }

const SKY = /* glsl */ `varying vec3 vR; uniform vec3 uSun, uSunC, uAir, uGround, uBallA, uBallB; uniform vec4 uBall; uniform vec2 uBand; uniform float uThick, uT, uFake; uniform sampler2D uDetail;
  float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  vec3 stars(vec3 d, float n) { vec3 a = abs(d); float m = max(a.x, max(a.y, a.z)); vec3 f = a.x == m ? vec3(d.yz / m, sign(d.x)) : a.y == m ? vec3(d.xz / m, 2.0 + sign(d.y)) : vec3(d.xy / m, 5.0 + sign(d.z)); vec2 g = f.xy * n, c = floor(g), q = fract(g) - 0.5; float h = h3(vec3(c, f.z * 7.0)), e = h3(vec3(c.yx, f.z + 3.0)); q -= (vec2(h, e) - 0.5) * 0.7; float s = step(0.72, e) * smoothstep(0.09 + 0.07 * h, 0.0, length(q)) * (0.25 + 2.5 * pow(h, 6.0)); return mix(vec3(1.0, 0.75, 0.5), vec3(0.65, 0.8, 1.0), h3(vec3(e, h, 1.0))) * s; }
  void main() {
    #include <logdepthbuf_fragment>
    vec3 d = normalize(vR);
    if (uFake > 0.5) { // A back projection of a voyage. Every ninth day, the one like a teapot.
      vec2 p = d.xy / max(0.1, abs(d.z)); vec3 c = vec3(0.004, 0.006, 0.014); for (int i = 0; i < 3; i++) { float k = float(i), t = fract(uT * 0.012 + k / 3.0), s = mix(5.0, 0.7, t); c += stars(normalize(vec3(p * s, -1.0) + vec3(0.0, 0.0, k * 0.01)), 46.0) * smoothstep(0.0, 0.3, t) * (1.0 - t) * 2.2; }
      c += vec3(0.05, 0.03, 0.09) * texture2D(uDetail, p * 0.13 + 0.3).r; c *= 0.94 + 0.06 * step(0.5, fract(gl_FragCoord.y * 0.25)); gl_FragColor = vec4(c * uFake, 1.0); return; }
    float day = smoothstep(-0.12, 0.25, uSun.y), hz = pow(1.0 - clamp(d.y, 0.0, 1.0), 4.0); vec3 c = vec3(0.0);
    c += stars(d, 60.0) * (1.0 - uThick * day) * 1.3 + stars(d.yzx, 150.0) * 0.35 * (1.0 - uThick * day); float mw = pow(max(0.0, 1.0 - abs(dot(d, normalize(vec3(0.5, 0.35, -0.8)))) * 2.6), 2.0); c += vec3(0.05, 0.045, 0.06) * mw * texture2D(uDetail, d.xy * 0.9 + d.z).r * 1.4 * (1.0 - uThick * day);
    if (uBall.w < 0.9999) { float cs = dot(d, uBall.xyz), R = sqrt(1.0 - uBall.w * uBall.w); vec3 o = d - uBall.xyz * cs; float s = length(o) / R;
      if (uBand.y > 0.0) { vec3 ax = normalize(vec3(0.25, 1.0, 0.35)), u = normalize(cross(ax, uBall.xyz)), v = cross(uBall.xyz, u); vec2 q = vec2(dot(d, u), dot(d, v) * 3.4) / R; float g = length(q), in0 = smoothstep(1.35, 1.42, g) * smoothstep(2.25, 2.15, g); if (cs > 0.0 && (s > 1.0 || dot(d, v) < 0.0)) c = mix(c, uBallB * uSunC * 0.16 * (0.5 + texture2D(uDetail, vec2(g * 0.9, 0.3)).r), in0 * 0.8); }
      if (cs > 0.0 && s < 1.0) { vec3 n = normalize(o / R - uBall.xyz * sqrt(max(0.0, 1.0 - s * s))); vec3 ax = normalize(vec3(0.25, 1.0, 0.35)); float la = dot(n, ax), tx = texture2D(uDetail, vec2(la * uBand.x + texture2D(uDetail, n.xz * 0.6).g * 0.25, atan(n.z, n.x) * 0.1)).r; float cl = smoothstep(0.45, 0.62, texture2D(uDetail, n.xy * 0.7 + 0.2).r); vec3 al = mix(uBallA, uBallB, uBand.x > 1.0 ? tx : cl) * (0.75 + 0.5 * texture2D(uDetail, n.zy * 1.7).r); float l = max(0.0, dot(n, uSun)); vec3 b = al * uSunC * l * 0.32 + al * 0.004; b += uBallB * uSunC * 0.06 * pow(s, 9.0) * smoothstep(-0.2, 0.4, dot(n, uSun)); c = mix(c, b, smoothstep(1.0, 0.994, s)); } }
    float sd = dot(d, uSun); c += uSunC * (smoothstep(0.99985, 0.99995, sd) * 30.0 + 0.08 * pow(max(0.0, sd), 900.0));
    c = mix(c, uAir * uSunC * 0.3 * (0.35 + 0.65 * hz + 0.5 * pow(max(0.0, sd), 12.0)) * day, uThick * (0.55 + 0.45 * hz) * step(0.001, day));
    float az = atan(d.z, d.x), hill = 0.015 + 0.09 * (texture2D(uDetail, vec2(az * 0.35, 0.37)).r - 0.3) + 0.03 * texture2D(uDetail, vec2(az * 1.9, 0.71)).g;
    if (d.y < hill) { float t = 2.6 / max(0.02, hill - d.y); vec2 q = d.xz * t; float g = texture2D(uDetail, q / 19.0).r, f = texture2D(uDetail, q / 3.1).g; float n = clamp(uSun.y * 1.1 + 0.35 * (g - 0.5) * length(uSun.xz), 0.0, 1.0); vec3 s = uGround * (0.45 + 0.9 * g * (0.6 + 0.8 * f)) * (uSunC * 0.3 * n * day + 0.006); c = mix(s, mix(c, uAir * uSunC * 0.2 * day, 0.5), uThick * clamp(t / 260.0, 0.0, 0.85)); }
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
  }`;
const SKY_V = 'varying vec3 vR; uniform mat3 uInv;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vR = uInv * w.xyz; gl_Position = projectionMatrix * viewMatrix * w;\n#include <logdepthbuf_vertex>\n}';

class Aim extends THREE.Object3D {
  constructor(private deck: HuskDeck) { super(); }
  override updateMatrixWorld(force?: boolean) { super.updateMatrixWorld(force); this.deck.aim(this.matrixWorld); }
}

export class HuskDeck extends RoomDeck {
  readonly plan: Plan; /** What feet go by. */ readonly feet: Plan; readonly skin: Skin; readonly signs = new Signs(1024, 256);
  readonly door; readonly doors = new Map<string, Door>();
  /** How much light each breaker's rooms are to have, and have; and what colour, white unless something is wrong. */ readonly power: number[]; readonly level: number[]; readonly tint: THREE.Color[]; /** Shakes the light of a section, 0 to 1. */ readonly fuss: number[];
  /** Lamps of no breaker's: a spark, an eye, a hole in the roof. */ readonly extra: Lamp[] = [];
  readonly bulbs: Bulb[] = []; /** Fittings that have had enough. */ private dead: { x: number; z: number; area: number; sec: number }[] = []; /** What the whole place leans towards. */ readonly mood = new THREE.Color(1, 1, 1); readonly windows: { x: number; z: number; a: number; w: number }[] = [];
  gravity = 9.2; out: Outdoors | null = null; readonly deep: boolean;
  private us: HullUniforms[] = []; private lit: LitUniforms; private bin: { dispose(): void }[] = []; private work: Generator<void, void> | null; private built = false; private sky: Record<string, THREE.IUniform>; private pane: THREE.ShaderMaterial; private fake: THREE.ShaderMaterial; private fakeU: Record<string, THREE.IUniform>; private near: { b: Bulb; w: number }[] = []; private wait = 0; private holes: { lamp: Lamp; beam: THREE.Mesh | null }[] = []; private t = 0;
  /** Done with the walls up and before the light is worked out: whatever a tale wants added to a section for good. */ dress: ((k: Kit, sec: number, d: HuskDeck) => void) | null = null;

  constructor(world: World, readonly H: HuskPlan, o: { id: string; name: string }, skin: number, private lean = false) {
    super(world, { ...o, seed: H.seed }, 120); this.skin = SKINS[skin % SKINS.length]!; this.deep = H.rooms.some((r) => r.deep);
    this.door = { pos: V(H.door.x, 0, H.door.z), face: V(0, 0, -1) }; this.glow.setRGB(0.011, 0.0118, 0.0135);
    this.plan = walkable(H, (r, l) => this.coatOf(r, l)); this.feet = walkable(H, undefined, undefined, LAP); if (H.tale === 'garden') this.plan.areas[H.rooms.findIndex((r) => r.id === 'garden')]!.bare = { roof: true }; const n = H.secs.length; this.power = Array(n).fill(0); this.level = Array(n).fill(0); this.fuss = Array(n).fill(0); this.tint = H.secs.map(() => new THREE.Color(1, 1, 1));
    this.lit = makeLit(); this.lit.uSunE.value.setRGB(0, 0, 0); this.lit.uSkyAmb.value.setRGB(0, 0, 0); this.lit.uStarAmb.value.copy(this.glow);
    const D = world.tex.detail, u = this.sky = { uInv: { value: new THREE.Matrix3() }, uDetail: { value: D }, uSun: { value: V(0.3, 0.6, 0.2).normalize() }, uSunC: { value: new THREE.Color(8, 8, 8) }, uAir: { value: new THREE.Color(0.3, 0.5, 0.8) }, uThick: { value: 0 }, uGround: { value: new THREE.Color(0.2, 0.19, 0.18) }, uBall: { value: new THREE.Vector4(0, 1, 0, 1) }, uBallA: { value: new THREE.Color() }, uBallB: { value: new THREE.Color() }, uBand: { value: new THREE.Vector2() }, uT: { value: 0 }, uFake: { value: 0 } };
    const mk = (un: Record<string, THREE.IUniform>) => this.own(new THREE.ShaderMaterial({ uniforms: un, side: THREE.DoubleSide, vertexShader: SKY_V, fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SKY}` }));
    this.pane = mk(u); this.fakeU = { ...u, uFake: { value: 1 } }; this.fake = mk(this.fakeU);
    if (H.rooms.some((r) => r.hole || (r.win && r.r))) { const s = new THREE.Mesh(this.own(new THREE.SphereGeometry(300, 32, 20)), this.pane); s.position.set(H.rooms[0]!.x, 0, H.rooms[0]!.z - 20); s.frustumCulled = false; s.renderOrder = 5; this.group.add(s); }
    for (const l of H.links) if (l.gate !== 'none') this.hang(l);
    this.lamps(); this.group.add(new Aim(this)); this.work = this.build();
  }
  own<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  get ready() { return this.built; }
  room(id: string): HRoom { return this.H.rooms.find((r) => r.id === id)!; }
  /** Room or passage somebody is in, by number in `plan.areas`, and its breaker. */
  secAt(x: number, z: number): number { const i = this.plan.areaAt(x, z); return i < 0 ? 0 : (this.H.rooms[i]?.sec ?? this.H.links[i - this.H.rooms.length]!.sec); }
  roomAt(x: number, z: number): HRoom | null { for (const r of this.H.rooms) if (r.r ? Math.hypot(x - r.x, z - r.z) < r.r : Math.abs(x - r.x) < r.hx && Math.abs(z - r.z) < r.hz) return r; return null; }
  linkAt(x: number, z: number): HLink | null { for (const l of this.H.links) { const t = l.axis === 'x' ? x : z, c = l.axis === 'x' ? z : x; if (t > l.t0 - 0.1 && t < l.t1 + 0.1 && Math.abs(c - l.c) < l.hw + 0.1) return l; } return null; }
  /** Something that moves or comes and goes. */
  part(k: Kit, x = 0, y = 0, z = 0, a = 0): THREE.Mesh { const m = new THREE.Mesh(this.own(k.build()), thingMat(this.world, this.world.self).mat); m.position.set(x, y, z); m.rotation.y = a; m.castShadow = true; this.group.add(m); return m; }
  draw(fn: (k: Kit) => void, x = 0, y = 0, z = 0, a = 0) { const k = new Kit(); k.fine = 1.6; fn(k); return this.part(k, x, y, z, a); }
  floor(x: number, y: number, z: number) { return this.plan.floor(x, y, z); }
  ceiling(x: number, y: number, z: number) { return this.plan.ceiling(x, y, z); }
  private nav: Plan | null = null; private cells = new Map<number, boolean>(); private probe = new THREE.Vector3();
  /** Whether somebody could stand there, doors aside. Remembers. */
  free(x: number, z: number): boolean {
    const i = Math.round(x * 5), j = Math.round(z * 5), k = (i + 4000) * 8192 + j + 4000; let f = this.cells.get(k); if (f !== undefined) return f;
    this.nav ??= walkable(this.H, undefined, undefined, LAP); const p = this.probe.set(i / 5, 0, j / 5); this.nav.collide(p, 0.3); f = Math.hypot(p.x - i / 5, p.z - j / 5) < 0.12; this.cells.set(k, f); return f;
  }
  collide(p: THREE.Vector3, r: number) { this.feet.collide(p, r); }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number) { return this.plan.ray(from, dir, max); }

  private coatOf(r: HRoom | null, l: HLink | null): Coat {
    const S = this.skin, f = r?.fit, j = hash32(this.H.seed, r ? this.H.rooms.indexOf(r) : 99) % 3, wall = mixRgb(S.wall, [S.wall[0] * 0.8, S.wall[1] * 0.85, S.wall[2] * 0.95], j / 2), ribs = f === 'plant' || f === 'bay' || f === 'store' || l;
    if (this.H.tale === 'garden' && r?.id === 'garden') return { wall: [0.33, 0.34, 0.3], wk: K.metal, dado: [0.3, 0.2, 0.12], dk: K.metal, dh: 0.6, floor: [0.13, 0.1, 0.06], fk: K.metal, roof: S.roof };
    return { wall, wk: ribs ? K.metal : S.tile && (f === 'med' || f === 'wash' || f === 'mess' || f === 'lab') ? K.tile : K.wall, dado: f === 'med' ? mixRgb(S.dado, [0.5, 0.5, 0.5], 0.4) : S.dado, dk: K.metal, dh: l ? 0.75 : 1.1, trim: S.trim, floor: ribs || f === 'control' || f === 'radio' ? [S.floor[0] * 0.8, S.floor[1] * 0.8, S.floor[2] * 0.8] : S.floor, fk: ribs ? K.deck : f === 'bunks' || f === 'office' || f === 'hall' ? K.metal : K.tile, roof: S.roof, rk: ribs ? K.metal : K.wall };
  }
  private lamps() {
    const S = this.skin; for (const q of this.H.rooms) { const i = this.H.rooms.indexOf(q), nx = q.r ? 1 : Math.max(1, Math.round(q.hx / 3)), nz = q.r ? 1 : Math.max(1, Math.round(q.hz / 3)), P = (5.2 + Math.min(4, (q.hx * q.hz) / 12)) * (0.75 + 0.5 * ((hash32(this.H.seed, i, 5) % 100) / 100)), dead = hash32(this.H.seed, i, 9) % (nx * nz + 1); for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const x = q.x + (((a + 0.5) / nx) * 2 - 1) * q.hx, z = q.z + (((b + 0.5) / nz) * 2 - 1) * q.hz; if (nx * nz > 1 && a * nz + b === dead && q.fit !== 'green') { this.dead.push({ x, z, area: i, sec: q.sec }); continue; } if (q.hole && Math.hypot(x - q.hole.x, z - q.hole.z) < q.hole.r + 0.5) continue; this.bulbs.push({ x, y: Math.min(q.h + 0.1, roofAt(this.plan.areas[i]!, x, z) - 0.25), z, c: q.fit === 'green' ? [1, 0.72, 0.86] : q.deep ? [1, 0.84, 0.62] : S.warm, p: P, k: 2.2, sec: q.sec, area: i }); } }
    this.H.links.forEach((l, i) => { if (l.gate !== 'vent') this.bulbs.push({ x: l.x, y: 2.15, z: l.z, c: S.warm, p: 3, k: 1.6, sec: l.sec, area: this.H.rooms.length + i }); });
  }

  // ---- Doors

  private hang(l: HLink) {
    const S = this.skin, X = l.axis === 'x', a = X ? Math.PI / 2 : 0, d: Door = { l, k: 0, want: 0, parts: [], solids: [] }, put = (t: number, fn: (k: Kit) => void, side: number, go: number, drop?: number) => { const m = this.draw(fn, X ? t : l.c, 0, X ? l.c : t, a); d.parts.push({ m, ax: X ? 0 : side, az: X ? -side : 0, go, drop }); }, wall = (t: number, e = 0.09) => d.solids.push(this.plan.solid(this.feet.solid({ x: X ? t : l.c, z: X ? l.c : t, hx: X ? e : l.hw + 0.1, hz: X ? l.hw + 0.1 : e, b: 0, t: 2.5, on: () => d.k < 0.72 })));
    const leaf = (s: number) => (k: Kit) => { k.mat(S.dado, K.metal, 2 + s).box((s * l.hw) / 2, 0.02, 0, l.hw - 0.012, 2.34, 0.09, 0.02); k.mat(S.steel, K.metal, 1).box((s * l.hw) / 2, 0.16, 0, l.hw * 0.74, 0.7, 0.115, 0.03); k.mat([0.02, 0.022, 0.026], K.glass).box((s * l.hw) / 2, 1.35, 0, 0.34, 0.46, 0.1, 0.06); k.mat(S.trim, K.metal).box(s * 0.05, 1.02, 0, 0.06, 0.2, 0.14, 0.02); k.mat([0.5, 0.32, 0.03], K.hazard).box((s * l.hw) / 2, 0.03, 0, l.hw * 0.96, 0.1, 0.105); }, mid = (l.t0 + l.t1) / 2;
    if (l.gate === 'slide') { put(mid, leaf(-1), -1, l.hw); put(mid, leaf(1), 1, l.hw); wall(mid); }
    else if (l.gate === 'cycle') { for (const t of [l.t0 + 0.22, l.t1 - 0.22]) { put(t, leaf(-1), -1, l.hw); put(t, leaf(1), 1, l.hw); wall(t); } }
    else if (l.gate === 'vent') { for (const t of [l.t0 - 0.02, l.t1 + 0.02]) { put(t, (k) => { k.mat(S.steel, K.metal, 1).box(0, 0.02, 0, 1.2, 0.08, 0.05, 0.01); k.box(0, 1.2, 0, 1.2, 0.08, 0.05, 0.01); for (const s of [-1, 1]) k.box(s * 0.57, 0.02, 0, 0.08, 1.26, 0.05, 0.01); k.mat(DARK); for (let i = 0; i < 9; i++) k.at(0, 0.16 + i * 0.12, 0, () => k.box(0, 0, 0, 1.1, 0.07, 0.012), 0, 0.6); }, 0, 0, t < mid ? -1 : 1); wall(t, 0.06); } }
    else if (l.gate === 'weld') { put(mid, (k) => { k.mat(S.dado, K.metal, 4).box(0, 0.02, 0, 2.08, 2.33, 0.12, 0.02); k.mat(RUST, K.metal, 2); for (const y of [0.5, 1.15, 1.8]) k.at(0, y, -0.08, () => k.box(0, 0, 0, 2.05, 0.2, 0.05, 0.01), 0, 0, y === 1.15 ? 0.1 : -0.06); k.at(0, 1.15, 0.08, () => { k.box(0, -0.1, 0, 2.3, 0.2, 0.05, 0.01); }, 0, 0, 0.7); k.at(0, 1.15, 0.085, () => k.box(0, -0.1, 0, 2.3, 0.2, 0.05, 0.01), 0, 0, -0.7); k.mat([0.42, 0.4, 0.38], K.metal, 7); for (let i = 0; i < 42; i++) { const t = i / 42, y = 0.05 + t * 2.2; for (const s of [-1, 1]) for (const z of [-0.07, 0.07]) k.ball(s * 1.03, y, z, 0.028, 6); } }, 0, 0, 1); wall(mid, 0.12); }
    else if (l.gate === 'lock') { put(mid, (k) => { k.mat(S.steel, K.metal, 4).box(0, 0.02, 0, 2.08, 2.33, 0.14, 0.03); k.mat(S.dado, K.metal, 1); for (const s of [-1, 1]) k.box(s * 0.5, 0.2, 0, 0.8, 1.9, 0.18, 0.04); for (const z of [-1, 1]) k.at(0, 1.15, z * 0.14, () => { k.mat(S.trim, K.metal); k.at(0, 0, 0, () => k.lathe([[0.2, -0.02], [0.24, 0], [0.2, 0.02], [0.17, 0]], 24), 0, Math.PI / 2); for (let i = 0; i < 3; i++) k.at(0, 0, 0, () => k.box(0, -0.015, 0, 0.4, 0.03, 0.025), 0, 0, (i * Math.PI) / 3); }); }, 1, 2.05); wall(mid, 0.12); }
    this.doors.set(l.id, d);
  }

  // ---- Building

  private *build(): Generator<void, void> {
    for (let s = 0; s < this.H.secs.length; s++) yield* this.section(s); this.built = true;
  }
  private *section(s: number): Generator<void, void> {
    const { H, plan, skin: S } = this, k = new Kit(), r = new Rng(hash32(H.seed, 0xdeca, s)), signs = this.signs, nR = H.rooms.length, mine = (i: number) => (i < nR ? H.rooms[i]!.sec : H.links[i - nR]!.sec) === s;
    for (let i = 0; i < plan.areas.length; i++) if (mine(i)) { k.fine = 1.7; shell(k, plan, i); k.fine = 1; yield; if (i < nR) { this.fabric(k, H.rooms[i]!, plan.areas[i]!, r); yield; } else this.passage(k, H.links[i - nR]!, r); yield; }
    for (const p of H.things) { if (H.rooms.find((q) => q.id === p.room)!.sec !== s) continue; drawThing({ k, S, r, p, signs, bulb: () => undefined }); yield; }
    for (const b of this.bulbs) if (b.sec === s && b.area < nR) { const top = roofAt(plan.areas[b.area]!, b.x, b.z); k.mat(S.steel, K.metal); const along = H.rooms[b.area]!.along === 'x'; k.at(b.x, 0, b.z, () => { k.mat(S.steel).box(0, b.y + 0.05, 0, 1.3, 0.1, 0.3, 0.02); for (const q of [-1, 1]) k.rod([q * 0.5, b.y + 0.1, 0], [q * 0.5, top + 0.05, 0], 0.012, 5); live(k, b.c, 5).box(0, b.y + 0.03, 0, 1.2, 0.025, 0.2); }, along ? 0 : Math.PI / 2); }
    for (const b of this.dead) if (b.sec === s) { const top = roofAt(plan.areas[b.area]!, b.x, b.z); k.at(b.x + 0.4, top - 0.75, b.z, () => { k.mat(S.steel).box(0, 0, 0, 1.3, 0.1, 0.3, 0.02); k.mat([0.4, 0.4, 0.38], K.glass).box(0, -0.02, 0, 1.2, 0.025, 0.2); }, H.rooms[b.area]!.along === 'x' ? 0 : Math.PI / 2, 0, 0.5); k.mat(DARK).rod([b.x + 0.95, top - 0.45, b.z], [b.x + 0.95, top + 0.05, b.z], 0.01, 4); k.rod([b.x - 0.1, top - 1.1, b.z], [b.x - 0.45, top + 0.05, b.z + 0.1], 0.008, 4); }
    yield; this.dress?.(k, s, this); yield;
    const n = k.nv; for (let i = 0; i < n; i += 900) { k.bake((x, y, z, nx, ny, nz, o) => this.light(s, x, y, z, nx, ny, nz, o), i, Math.min(n, i + 900)); yield; }
    const u = hullUniforms(this.world.tex.detail, livery(null), signs.tex); u.uRoom!.value.set(4, 1, 6, 0); u.uMist!.value.set(0, 0, 0, 0); u.uDim!.value.setRGB(0, 0, 0); u.uBurn!.value = 0; this.us[s] = u; yield;
    const m = new THREE.Mesh(this.own(k.build()), this.own(hullMaterial(this.lit, u, 'rooms'))); m.receiveShadow = true; m.castShadow = true; this.group.add(m); yield;
  }
  private light(s: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Rgb) {
    const A = this.plan.areas; let r = 0.1, g0 = 0.1, b = 0.11; const h = 0.8 + 0.2 * ny; r *= h; g0 *= h; b *= h;
    for (const l of this.bulbs) {
      if (l.sec !== s) continue; const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 200) continue; const d = Math.sqrt(d2) + 1e-4, c = (nx * dx + ny * dy + nz * dz) / d, w = c > 0 ? 0.12 + 0.88 * c : 0.12 * (1 + c); let e = (l.p * w) / (1 + d2 / (l.k * l.k)); if (!within(A[l.area]!, x, z, 0.3)) e *= 0.1;
      r += l.c[0] * e; g0 += l.c[1] * e; b += l.c[2] * e;
    }
    // Corners are dark and nobody has dusted.
    { let e = 9; for (const o of A) { if (!within(o, x, z, 0.05)) continue; const d = o.r ? o.r - Math.hypot(x - o.x, z - o.z) : Math.min(o.hx - Math.abs(x - o.x), o.hz - Math.abs(z - o.z)); e = Math.min(e, Math.abs(ny) > 0.7 ? d : Math.min(y, Math.max(0, o.h - y))); } const g = (0.5 + 0.5 * Math.min(1, e / 0.9)) * (0.82 + 0.18 * Math.sin(x * 1.7 + z * 2.3) * Math.sin(z * 1.1 - y * 2.9)); r *= g; g0 *= g; b *= g; }
    let q = 1; if (ny > 0.9 && y < 0.1) for (const o of this.plan.near(x, z)) { if (o.on || o.t < 0.35 || o.b > 0.25) continue; const c = Math.cos(o.a ?? 0), n = Math.sin(o.a ?? 0), ux = x - o.x, uz = z - o.z, e = Math.max(Math.abs(ux * c - uz * n) - o.hx, Math.abs(ux * n + uz * c) - o.hz); q = Math.min(q, clamp(0.35 + e * 1.3, 0.3, 1)); }
    out[0] = r * q; out[1] = g0 * q; out[2] = b * q;
  }
  /** What a room has on its walls and roof before anybody moves in. */
  private fabric(k: Kit, q: HRoom, A: Area, r: Rng) {
    const S = this.skin, free = (x: number, z: number, e: number) => !this.plan.areas.some((o) => o !== A && within(o, x, z, e)), garden = this.H.tale === 'garden' && q.id === 'garden';
    // Skirting, and ribs that carry the roof.
    if (!q.r) { const X = q.along === 'x', run = X ? q.hx : q.hz, half = X ? q.hz : q.hx, n = Math.max(1, Math.round(run / 1.6)); for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1, u = t * (run - 0.06); for (const sg of [-1, 1]) { const x = X ? q.x + u : q.x + sg * (half - 0.05), z = X ? q.z + sg * (half - 0.05) : q.z + u; if (!free(x, z, 0.35)) continue; k.mat(S.steel, K.metal, 3).box(x, 0, z, X ? 0.12 : 0.1, q.h, X ? 0.1 : 0.12, 0.02); }
        if (q.roof === 'barrel') { const m = 9; k.mat(S.steel, K.metal, 3); for (let j = 0; j < m; j++) { const P = (v: number): [number, number, number] => { const f = -Math.cos(v * Math.PI), y = q.h + q.rise * Math.sqrt(Math.max(0, 1 - f * f)) - 0.05; return X ? [q.x + u, y, q.z + f * (half - 0.05)] : [q.x + f * (half - 0.05), y, q.z + u]; }; k.bar(P(j / m), P((j + 1) / m), 0.1, 0.1); } } else if (!q.hole) { k.mat(S.steel, K.metal, 3); if (X) k.box(q.x + u, q.h - 0.16, q.z, 0.12, 0.16, half * 2, 0.02); else k.box(q.x, q.h - 0.16, q.z + u, half * 2, 0.16, 0.12, 0.02); } } }
    // The wall under a barrel's end is straight between its corners and the barrel is not: something behind it, so that no stars get in.
    if (!q.r && q.roof === 'barrel') { const X = q.along === 'x', half = X ? q.hz : q.hx, run = (X ? q.hx : q.hz) + 0.015; k.mat(S.wall, K.metal, 2); for (const s of [-1, 1]) for (let i = 0; i < 24; i++) { const P = (j: number, up: boolean): [number, number, number] => { const f = -Math.cos((j / 24) * Math.PI), y = up ? q.h + q.rise * Math.sqrt(Math.max(0, 1 - f * f)) + 0.12 : q.h - 0.4; return X ? [q.x + s * run, y, q.z + f * (half + 0.1)] : [q.x + f * (half + 0.1), y, q.z + s * run]; }; const c = [P(i, false), P(i + 1, false), P(i + 1, true), P(i, true)] as const; if (X ? s > 0 : s < 0) k.quad(c[1], c[0], c[3], c[2]); else k.quad(c[0], c[1], c[2], c[3]); k.quad(...(X ? s > 0 : s < 0) ? [c[0], c[1], c[2], c[3]] as const : [c[1], c[0], c[3], c[2]] as const); } }
    // Rust that has run, and damp that has not dried.
    for (let i = 0, n = Math.round((q.hx + q.hz) * (1 + 3 * S.worn) * (this.lean ? 0.4 : 1)); i < n && !q.r; i++) { const s = r.int(0, 3), X = s % 2 === 0, u = r.range(-0.95, 0.95) * (X ? q.hx : q.hz), e = (X ? q.hz : q.hx) - 0.006, x = q.x + (X ? u : (s === 1 ? -1 : 1) * e), z = q.z + (X ? (s === 0 ? -1 : 1) * e : u), a = [0, Math.PI / 2, Math.PI, -Math.PI / 2][s]!; if (!free(x, z, 0.4)) continue; const y1 = r.range(0.7, q.h - 0.15), c = r.pick([[0.13, 0.06, 0.025], [0.07, 0.06, 0.045], [0.1, 0.09, 0.06]] as Rgb[]); k.at(x, 0, z, () => { for (let j = 0, m = r.int(2, 6); j < m; j++) { const o = r.range(-0.22, 0.22), w = r.range(0.006, 0.028), L = Math.min(y1 - 0.1, r.range(0.2, 1.4)), y = y1 - r.range(0, 0.06); k.mat(mixRgb(c, S.wall, r.range(0.1, 0.6)), K.metal, j).quad([o - w * 0.2, y - L, j * 0.0006], [o + w * 0.2, y - L, j * 0.0006], [o + w, y, j * 0.0006], [o - w, y, j * 0.0006]); } }, a); }
    // Pipes and a cable tray, along one wall, dipping for nobody.
    if (!garden && !q.r) { const sg = r.chance(0.5) ? 1 : -1, X = q.along === 'x', half = X ? q.hz : q.hx, run = X ? q.hx : q.hz; for (let i = 0; i < 3; i++) { const o = sg * (half - 0.14 - i * 0.13), y = q.h - 0.22 - (i % 2) * 0.05; k.mat(r.pick([S.trim, RUST, S.steel, S.dado]), K.metal, i); const P = (t: number): [number, number, number] => (X ? [q.x + t, y, q.z + o] : [q.x + o, y, q.z + t]); k.rod(P(-run), P(run), 0.035 + i * 0.012, 7); for (let j = -1; j <= 1; j++) { const [x, yy, z] = P(j * run * 0.6); k.ball(x, yy, z, 0.07, 8); } } }
    // What is screwed to a wall once and never looked at again: boxes, conduit, a grating, a stain where something hung.
    if (!q.r) for (let i = 0, n = Math.round((q.hx + q.hz) * (this.lean ? 0.7 : 1.5)); i < n; i++) { const s = r.int(0, 3), X = s % 2 === 0, u = r.range(-0.9, 0.9) * (X ? q.hx : q.hz), e = (X ? q.hz : q.hx) - 0.01, x = q.x + (X ? u : (s === 1 ? -1 : 1) * e), z = q.z + (X ? (s === 0 ? -1 : 1) * e : u); if (!free(x, z, 0.6)) continue; const what = r.int(0, 4), y = r.range(1.45, Math.max(1.5, q.h - 0.55)); k.at(x, 0, z, () => {
      if (what < 2) { const w = r.range(0.18, 0.42), h = r.range(0.22, 0.5); k.mat(r.pick([S.steel, S.trim, S.dado]), K.metal, i).box(0, y, 0.07, w, h, 0.14, 0.015); k.mat(DARK, K.metal).box(w * 0.3, y + h * 0.4, 0.145, 0.02, 0.06, 0.02); k.mat(S.steel, K.metal, i).rod([0, y + h, 0.05], [0, q.h, 0.05], 0.018, 5); if (what) k.rod([w * 0.3, 0, 0.04], [w * 0.3, y, 0.04], 0.014, 5); }
      else if (what === 2) { k.mat(DARK, K.metal).box(0, y, 0.01, 0.7, 0.34, 0.02); k.mat(S.steel, K.metal, 1); for (let j = 0; j < 6; j++) k.at(0, y + 0.03 + j * 0.055, 0.03, () => k.box(0, 0, 0, 0.7, 0.012, 0.05), 0, 0.5); }
      else if (what === 3) { k.mat(mixRgb(S.wall, [0.5, 0.48, 0.42], 0.35), K.wall).box(0, y, 0.004, r.range(0.4, 0.8), r.range(0.3, 0.6), 0.004); }
      else { const a = r.range(0.4, 1.1); k.mat(DARK); let p: [number, number, number] = [-a, y + 0.3, 0.04]; for (let j = 1; j <= 8; j++) { const t = j / 8, n2: [number, number, number] = [-a + 2 * a * t, y + 0.3 - Math.sin(t * Math.PI) * a * 0.5, 0.04]; k.rod(p, n2, 0.011, 5); p = n2; } }
    }, [0, Math.PI / 2, Math.PI, -Math.PI / 2][s]!); }
    const fs = Math.round(q.hx * q.hz * (q.bare ? 0.12 : 0.36) * (this.lean ? 0.5 : 1)); for (let i = 0; i < fs; i++) { const x = q.x + r.range(-0.9, 0.9) * (q.r ? q.r * 0.68 : q.hx), z = q.z + r.range(-0.9, 0.9) * (q.r ? q.r * 0.68 : q.hz); if (!this.plan.near(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < Math.hypot(o.hx, o.hz) + 0.2)) litterAt(k, r, x, z, S); }
    if (q.hole || (garden && q.r)) this.open(k, q, A, r);
    if (q.win && !garden) this.window(k, q, r);
  }
  /** A roof with something gone from it. */
  private open(k: Kit, q: HRoom, A: Area, r: Rng) {
    const S = this.skin;
    if (!q.hole) { // Glass, on ribs, and nothing else between the roses and the stars.
      const R = q.r!, Y = (d: number) => q.h + q.rise * Math.sqrt(Math.max(0, 1 - (d / R) ** 2)); k.mat([0.5, 0.5, 0.47], K.metal, 1); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; for (let j = 0; j < 8; j++) { const u = (j / 8) * R, v = ((j + 1) / 8) * R; k.bar([q.x + Math.cos(a) * u, Y(u), q.z + Math.sin(a) * u], [q.x + Math.cos(a) * v, Y(v), q.z + Math.sin(a) * v], 0.07, 0.09); } } for (const f of [0.3, 0.58, 0.82, 0.995]) for (let i = 0; i < 42; i++) { const a = (i / 42) * TAU, b = ((i + 1) / 42) * TAU, d = f * R; k.bar([q.x + Math.cos(a) * d, Y(d), q.z + Math.sin(a) * d], [q.x + Math.cos(b) * d, Y(d), q.z + Math.sin(b) * d], 0.05, 0.06); } this.holes.push({ lamp: this.lampAt(q.x, q.h + 1, q.z, 22), beam: null }); return;
    }
    const H = q.hole, n = 44, ring = Array.from({ length: n }, (_, i) => H.r * (0.8 + 0.25 * Math.sin(i * 1.7 + this.H.seed % 7) * Math.sin(i * 0.6) + r.range(-0.1, 0.12))), edge = (a: number) => { const c = Math.cos(a), s = Math.sin(a); if (q.r) { const ox = H.x - q.x, oz = H.z - q.z, B = ox * c + oz * s, C = ox * ox + oz * oz - q.r * q.r; return -B + Math.sqrt(Math.max(0, B * B - C)); } return Math.min(Math.abs(c) > 1e-6 ? (q.x + Math.sign(c) * q.hx - H.x) / c : 1e9, Math.abs(s) > 1e-6 ? (q.z + Math.sign(s) * q.hz - H.z) / s : 1e9); };
    const as = Array.from({ length: n }, (_, i) => (i / n) * TAU); if (!q.r) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const a = (Math.atan2(q.z + sz * q.hz - H.z, q.x + sx * q.hx - H.x) + TAU) % TAU; let b = 0; for (let i = 1; i < n; i++) if (Math.abs(as[i]! - a) < Math.abs(as[b]! - a)) b = i; as[b] = a; }
    k.mat(S.roof, K.wall); const m = 9, at = k.nv; for (let i = 0; i <= n; i++) { const a = as[i % n]!, e = edge(a), c = Math.cos(a), s = Math.sin(a); for (let j = 0; j <= m; j++) { const d = ring[i % n]! + (e - ring[i % n]!) * (1 - (1 - j / m) ** 2.2), x = H.x + c * d, z = H.z + s * d; k.vert(x, j === m ? q.h - 0.06 : roofAt(A, x, z), z, 0, -1, 0, x, z); } } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = at + i * (m + 1) + j; k.face(p, p + 1, p + m + 2); k.face(p, p + m + 2, p + m + 1); }
    // Plate peeled back, wires, and what came down.
    for (let i = 0; i < n; i += 2) { const a = as[i]!, c = Math.cos(a), s = Math.sin(a), d = ring[i]!, x = H.x + c * d, z = H.z + s * d, y = roofAt(A, x, z), L = r.range(0.25, 0.7), b = as[(i + 1) % n]!, w = r.range(0.16, 0.34); k.mat(i % 4 ? S.steel : S.roof, K.metal, i); const P = (t: number, o: number): [number, number, number] => [x - c * t * L * 0.55 - s * o, y - t * L, z - s * t * L * 0.55 + c * o]; k.quad(P(0, -w), P(0, w), P(1, w * 0.3), P(1, -w * 0.4)); k.quad(P(1, -w * 0.4), P(1, w * 0.3), P(0, w), P(0, -w)); if (i % 6 === 0) { k.mat(DARK); k.rod([x, y, z], [x - c * 0.3, y - r.range(0.6, 1.5), z - s * 0.3], 0.012, 5); } void b; }
    for (let i = 0; i < 14; i++) { const a = r.range(0, TAU), d = H.r * Math.sqrt(r.next()) * 1.1, x = H.x + Math.cos(a) * d, z = H.z + Math.sin(a) * d; if (Math.hypot(x - q.x, z - q.z) > Math.min(q.hx, q.hz) - 0.3) continue; k.mat(i % 3 ? mixRgb(S.roof, this.out?.ground ?? [0.2, 0.2, 0.2], 0.6) : S.steel, K.metal, i).at(x, 0.03, z, () => k.box(0, 0, 0, r.range(0.1, 0.5), r.range(0.03, 0.14), r.range(0.1, 0.4), 0.02), r.range(0, 6), r.range(-0.25, 0.25)); }
    const beam = new THREE.Mesh(this.own(new THREE.CylinderGeometry(H.r * 0.8, H.r * 1.05, 1, 32, 1, true).translate(0, 0.5, 0)), this.own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(0, 0, 0) } }, vertexShader: 'varying vec3 vN, vP; varying float vY;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vN = normalMatrix * normal; vY = position.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p;\n#include <logdepthbuf_vertex>\n}', fragmentShader: 'varying vec3 vN, vP; varying float vY; uniform vec3 uC;\n#include <common>\n#include <logdepthbuf_pars_fragment>\nvoid main() {\n#include <logdepthbuf_fragment>\nfloat f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(uC * f * f * (0.05 + 0.8 * smoothstep(0.0, 0.7, vY)) * smoothstep(1.0, 0.78, vY), 1.0); }' }))); beam.position.set(H.x, 0, H.z); beam.scale.y = q.h; this.group.add(beam); this.holes.push({ lamp: this.lampAt(H.x, q.h - 0.2, H.z, 15), beam });
  }
  lampAt(x: number, y: number, z: number, r: number, c: Rgb = [1, 1, 1], p = 0): Lamp { const l = { x, y, z, r, c, p }; this.extra.push(l); return l; }
  private window(k: Kit, q: HRoom, r: Rng) {
    const S = this.skin, w = q.deep ? 3.4 : Math.min(2.6, Math.min(q.hx, q.hz) * 1.1), h = q.deep ? 1.3 : 0.95, y = 1.05; let best: { x: number; z: number; a: number } | null = null, most = -1e9;
    for (let t = 0; t < 60; t++) { let x: number, z: number, a: number; if (q.r) { a = r.range(0, TAU); x = q.x + Math.sin(a) * (q.r - 0.14); z = q.z + Math.cos(a) * (q.r - 0.14); a += Math.PI; } else { const s = r.int(0, 3), X = s % 2 === 0, u = r.range(-1, 1) * Math.max(0, (X ? q.hx : q.hz) - w / 2 - 0.2), e = (X ? q.hz : q.hx) - 0.03; x = q.x + (X ? u : (s === 1 ? -1 : 1) * e); z = q.z + (X ? (s === 0 ? -1 : 1) * e : u); a = s === 0 ? 0 : s === 1 ? Math.PI / 2 : s === 2 ? Math.PI : -Math.PI / 2; }
      let c = 0; for (const o of this.H.links) if (Math.hypot(o.x - x, o.z - z) < w / 2 + 2) c -= 50; for (const o of this.H.things) { const d = Math.hypot(o.x - x, o.z - z); if (o.room === q.id && o.h > 1.1 && d < w / 2 + o.w / 2) c -= 12; } for (const o of this.H.rooms) if (o !== q) { const ox = x - Math.sin(a) * 3, oz = z - Math.cos(a) * 3; if (Math.abs(o.x - ox) < o.hx + 1 && Math.abs(o.z - oz) < o.hz + 1) c -= 20; } if (c > most) { most = c; best = { x, z, a }; } if (c === 0) break; }
    if (!best || most < -60) return; this.windows.push({ ...best, w });
    k.at(best.x, 0, best.z, () => { k.mat(S.steel, K.metal, 1); for (const s of [-1, 1]) { k.box((s * (w + 0.12)) / 2, y - 0.1, 0.05, 0.14, h + 0.2, 0.16, 0.03); k.box(0, s < 0 ? y - 0.12 : y + h, 0.05, w + 0.26, 0.13, 0.16, 0.03); } if (!q.deep) for (const s of [-1, 1]) k.box((s * w) / 6, y, 0.04, 0.05, h, 0.07); k.mat(S.trim); for (let i = 0; i < 8; i++) k.at(-w / 2 + (i * w) / 7, y - 0.055, 0.14, () => k.ball(0, 0, 0, 0.018, 6)); }, best.a);
    const m = new THREE.Mesh(this.own(new THREE.PlaneGeometry(w, h)), q.deep ? this.fake : this.pane); m.position.set(best.x + Math.sin(best.a) * 0.035, y + h / 2, best.z + Math.cos(best.a) * 0.035); m.rotation.y = best.a; this.group.add(m); if (q.deep) this.lampAt(best.x + Math.sin(best.a) * 0.6, 1.8, best.z + Math.cos(best.a) * 0.6, 6, [0.4, 0.55, 1], 0.5); else this.holes.push({ lamp: this.lampAt(best.x + Math.sin(best.a) * 0.7, 1.9, best.z + Math.cos(best.a) * 0.7, 7), beam: null });
  }
  private passage(k: Kit, l: HLink, r: Rng) {
    const S = this.skin, X = l.axis === 'x', a = X ? Math.PI / 2 : 0, mid = (l.t0 + l.t1) / 2, len = l.t1 - l.t0;
    k.at(X ? mid : l.c, 0, X ? l.c : mid, () => {
      if (l.gate === 'vent') { const w = DUCT, h = 1.3; for (const s of [-1, 1]) { k.mat([0.3, 0.3, 0.3], K.metal, 2); k.sheet([s * w, 0, (-s * len) / 2 - s * 0.02], [0, 0, s * (len + 0.04)], [0, h, 0], 0.9); } k.at(0, h, 0, () => k.sheet([-w, 0, -len / 2 - 0.02], [2 * w, 0, 0], [0, 0, len + 0.04], 0.9)); for (let i = 0; i <= Math.ceil(len); i++) { const z = -len / 2 + (i / Math.ceil(len)) * len; k.mat(S.steel, K.metal); for (const s of [-1, 1]) k.box(s * (w - 0.02), 0, z, 0.05, h, 0.06); k.box(0, h - 0.05, z, 2 * w, 0.05, 0.06); } k.mat(S.wall, K.metal); for (const s of [-1, 1]) { k.box(0, h, s * (len / 2), 2 * w + 0.02, 0.72, 0.04); } return; }
      // Frame, panel, number.
      const frames = l.gate === 'cycle' ? [-len / 2 + 0.22, len / 2 - 0.22] : [0]; for (const z of frames) { k.mat(S.steel, K.metal, 2); for (const s of [-1, 1]) k.box(s * (HW - 0.05), 0, z, 0.12, 2.35, 0.26, 0.02); k.box(0, 2.22, z, 2 * HW, 0.13, 0.26, 0.02); k.mat([0.5, 0.32, 0.03], K.hazard).box(0, 0.002, z, 2 * HW, 0.012, 0.3); }
      for (const s of [-1, 1]) { const z = s * Math.min(0.42, len / 2 - 0.1); k.mat(DARK, K.metal).box(s * (HW - 0.03), 1.15, z, 0.07, 0.24, 0.16, 0.015); k.glow([1, 0.42, 0.06], 1.6).box(s * (HW - 0.07), 1.3, z, 0.02, 0.025, 0.05); live(k, [0.3, 1, 0.4], 5).box(s * (HW - 0.07), 1.22, z, 0.02, 0.025, 0.05); }
      live(k, S.warm, 4).box(0, 2.335, len > 2 ? len * 0.3 : 0.3, 0.9, 0.015, 0.14); k.mat(S.trim, K.metal, 1); k.rod([HW - 0.1, 2.1, -len / 2 - 0.1], [HW - 0.1, 2.1, len / 2 + 0.1], 0.04, 7); k.mat(RUST, K.metal, 1).rod([HW - 0.2, 2.18, -len / 2 - 0.1], [HW - 0.2, 2.18, len / 2 + 0.1], 0.03, 7); void r;
    }, a);
  }

  // ---- Every frame

  /** Who is lit by what. Called as the matrices settle, so that nothing lags a frame behind the camera. */
  aim(M: THREE.Matrix4) {
    const view = this.world.camera.matrixWorldInverse, put = (L: LitUniforms, i: number, x: number, y: number, z: number, r: number, c: Rgb, p: number) => { a_.set(x, y, z).applyMatrix4(M).applyMatrix4(view); L.uLamp.value[i]!.set(a_.x, a_.y, a_.z, r); L.uLampC.value[i]!.set(c[0] * p, c[1] * p, c[2] * p); };
    let n = 0, m = 0; const S = this.world.self; this.extraNear.length = 0; for (const e of this.extra) if (e.p > 0.002) this.extraNear.push(e); if (this.extraNear.length > LAMPS) this.extraNear.sort(this.closer);
    for (const e of this.extraNear) { if (n < LAMPS) put(this.lit, n++, e.x, e.y, e.z, e.r, e.c, e.p); if (m < 5) put(S, m++, e.x, e.y, e.z, e.r, e.c, e.p); }
    for (const q of this.near) { if (m >= LAMPS) break; const p = this.level[q.b.sec]! * q.b.p * 1.1; if (p > 0.01) put(S, m++, q.b.x, q.b.y, q.b.z, 9, this.shade(q.b), p); } this.lit.uLampN.value = n; S.uLampN.value = m;
  }
  private sh: Rgb = [1, 1, 1]; private shade(b: Bulb): Rgb { const t = this.tint[b.sec]!, M = this.mood, o = this.sh; o[0] = b.c[0] * t.r * M.r; o[1] = b.c[1] * t.g * M.g; o[2] = b.c[2] * t.b * M.b; return o; }
  private extraNear: Lamp[] = []; private eye = V(); private closer = (a: Lamp, b: Lamp) => (a.x - this.eye.x) ** 2 + (a.z - this.eye.z) ** 2 - (b.x - this.eye.x) ** 2 - (b.z - this.eye.z) ** 2;
  override update(dt: number, time: number, cam: THREE.Vector3) {
    if (this.work) { const have = spare(11), t = performance.now(); let d = false; do d = !!this.work.next().done; while (!d && performance.now() - t < Math.max(3, have)); spent(performance.now() - t); if (d) this.work = null; }
    super.update(dt, time, cam); this.world.eye = 0.92; this.t += dt; this.toLocal(cam, this.eye); this.sky.uT!.value = time % 3600; this.sky.uInv!.value.setFromMatrix4(m4_.makeRotationFromQuaternion(q_.copy(this.quat).invert()));
    for (let i = 0; i < this.power.length; i++) { this.level[i]! += (this.power[i]! - this.level[i]!) * damp(4, dt); const f = this.fuss[i]!, n = f > 0 ? 1 - f * (Math.sin(this.t * 23 + i) * Math.sin(this.t * 7.3 + i * 2) > 0.35 ? 0.85 : 0.1 * Math.sin(this.t * 61)) : 1, v = Math.max(0, this.level[i]! * n), u = this.us[i], c = this.tint[i]!, M = this.mood; if (u) { u.uDim!.value.setRGB(c.r * v * M.r, c.g * v * M.g, c.b * v * M.b); u.uBurn!.value = v; u.uTime!.value = time % 3600; } }
    if ((this.wait -= dt) < 0) { this.wait = 0.3; const A = this.plan.areaAt(this.eye.x, this.eye.z); this.near = this.bulbs.map((b) => ({ b, w: (b.area === A ? 4 : 1) / (1 + (b.x - this.eye.x) ** 2 + (b.z - this.eye.z) ** 2) })).sort((a, b) => b.w - a.w).slice(0, LAMPS); }
    for (const d of this.doors.values()) { if (d.k === d.want) continue; d.k = d.want > d.k ? Math.min(d.want, d.k + dt * 1.5) : Math.max(d.want, d.k - dt * 1.8); this.pose(d); }
    const O = this.out; if (O) { const s = this.sky; s.uSun!.value.copy(O.sun); s.uSunC!.value.copy(O.sunC); s.uAir!.value.copy(O.air); s.uThick!.value = O.thick; s.uGround!.value.setRGB(...O.ground); if (O.ball) { s.uBall!.value.set(O.ball.dir.x, O.ball.dir.y, O.ball.dir.z, Math.cos(O.ball.r)); s.uBallA!.value.setRGB(...O.ball.a); s.uBallB!.value.setRGB(...O.ball.b); s.uBand!.value.set(O.ball.bands, O.ball.ring); }
      const day = clamp(O.sun.y * 2.2 + 0.12, 0, 1), I = (O.sunC.r + O.sunC.g + O.sunC.b) / 3, n = 0.5 + (O.ball ? 0.35 : 0); for (const h of this.holes) { const p = n * 0.9 + day * Math.min(8, I * 0.8), c = h.lamp.c; c[0] = (n * 0.45 + day * O.sunC.r * 0.8) / (n + day * I * 0.8); c[1] = (n * 0.55 + day * O.sunC.g * 0.8) / (n + day * I * 0.8); c[2] = (n * 0.8 + day * O.sunC.b * 0.8) / (n + day * I * 0.8); h.lamp.p = p * (h.beam ? 1 : h.lamp.r > 20 ? 1.4 : 0.35); if (h.beam) { const q = 0.016 * p; (h.beam.material as THREE.ShaderMaterial).uniforms.uC!.value.setRGB(c[0] * q, c[1] * q, c[2] * q); } } }
  }
  /** Shows a door as far open as it is. */
  pose(d: Door) { const e = d.k * d.k * (3 - 2 * d.k), X = d.l.axis === 'x'; d.parts.forEach((p) => { const o = (p.m.userData.at ??= p.m.position.clone()) as THREE.Vector3; p.m.position.copy(o); if (p.drop) { const s = p.drop; p.m.rotation.order = 'YXZ'; p.m.rotation.x = s * e * 1.5; p.m.position.addScaledVector(b_.set(X ? 1 : 0, 0, X ? 0 : 1), s * e * 0.25); p.m.position.y = e * 0.08; } else { p.m.position.x += p.ax * p.go * e; p.m.position.z += p.az * p.go * e; } }); }
  /** Brightness of a fake sky, for the day it is switched off. */
  starlight(v: number) { this.fakeU.uFake!.value = v; }
  override dispose() { this.work = null; this.world.eye = null; this.world.self.uLampN.value = 0; for (const b of this.bin) b.dispose(); this.bin.length = 0; this.signs.dispose(); super.dispose(); }
}
const HW = 1.05, m4_ = new THREE.Matrix4(); void cyl;
