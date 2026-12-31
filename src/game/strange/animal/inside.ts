import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { hulkMat } from '../../../render/hulkkit';
import { LAMPS, makeLit, patchLit } from '../../../render/lit';
import { Beast, bodyForm } from '../../../render/strange/animal-body';
import { Air, O, Organ, belong, organMat, wallMesh } from '../../../render/strange/animal-flesh';
import { HEARTED, drawEye, drawHeart, drawLungs, drawMind, drawMouth, drawNerve, drawRibs, drawSea, heartShape, type Tree } from '../../../render/strange/animal-parts';
import { Memory, Motes, Outdoors, Spray } from '../../../render/strange/animal-shows';
import { PINS, drawAnchor, drawLink, drawTown, drawWorks, frame, slice, type Light, type TownPlan, type Yard } from '../../../render/strange/animal-town';
import type { Act, Sight } from '../../field';
import type { Quarry } from '../../munitions';
import { RealmBase, type StrangeCtx } from '../kit';
import { Folk } from './folk';
import { BITERS, Pests } from './pests';
import { BAY, Blocks, END, FOOT, FRONT, HEART, RIB0, type Tick, angle, heave, midX, midY, off, partAt, spot, tide, wall, wet, wide, wind } from './plan';
import { Voice } from './voice';
import { PAPERS, speak } from './words';
import { type Finale, runFinale, FINALE } from './finale';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a0 = V(), b0 = V(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
/** Veins: which places they join, where one gets in, and what has to have been seen first. */
const VEINS: readonly { id: string; name: string; s: number; a: number; need: string | null }[] = [{ id: 'mouth', name: 'The mouth, and your ship', s: 96, a: FOOT + 0.24, need: null }, { id: 'town', name: 'Low Tide', s: 324, a: FOOT - 0.32, need: 'town' }, { id: 'heart', name: 'The heart', s: 958, a: FOOT - 0.12, need: 'tam' }, { id: 'eye', name: 'The window', s: 1240, a: FOOT + 0.3, need: 'mind' }];
const RIB = { s: RIB0 + BAY * 5, a: FOOT + TAU / 40 }, TOUCH = { s: 1187, a: FOOT };
const now = () => performance.now();

/** Inside it. */
export class Gut extends RealmBase {
  readonly door = { pos: spot(-14, FOOT, 0, V()), face: V(0, 0, 1), reach: 4.5, label: 'Go back to your ship' };
  override eye = 0.9; override sun = { dir: V(0, 1, 0), color: new THREE.Color(1, 1, 1) };
  private air: Air; private solid = new Blocks(); private time = { value: 0 }; private work: Generator<void>; private built = false; private organ: THREE.MeshStandardMaterial; private made: THREE.MeshStandardMaterial;
  readonly tick: Tick = { breath: 0.2, beat: 0, vital: 1 }; private voice: Voice; private parts: { mesh: THREE.Mesh; from: number; to: number; cut?: number }[] = [];
  private water!: THREE.Mesh; private seaU = { uR: { value: 55 } }; private out!: Outdoors; private motes!: Motes; private spray!: Spray; private memory!: Memory; calf!: Beast; private calfLit = makeLit(); private lights: Light[] = [];
  private folk!: Folk; private pests!: Pests; private town!: TownPlan; private woods!: { geo: THREE.BufferGeometry; ranges: { from: number; to: number }[] }; private anchor!: THREE.Group; private links!: THREE.InstancedMesh; private beams!: THREE.Mesh;
  /** Where the feet were last, and which way up the player is, which follows the ground at its own pace. */
  private s = 0; private phi = FOOT; private lastBeat = 0; private remember = -1; private show: Finale | null = null; private falling = -1; private quake = 14; private dim = 0; private intro = 0; private tideNow = tide(0); private lastSing = 25; private flush: { i: number; t: number }[] = []; private shy = 0; private camAt = V(); joy = 0; flash = 0;
  constructor(readonly c: StrangeCtx) {
    super(c.world, c.def.name); this.gravity = 9; const w = c.world; this.air = new Air(w.tex.detail); this.voice = new Voice(c); this.keep(this.air);
    this.organ = this.keep(organMat(w.self, this.air, this.time)); this.made = this.keep(belong(hulkMat(w.self, w.tex.detail, this.time, { line: -99, under: [0.3, 0.1, 0.08], grown: 0, turf: [0.2, 0.2, 0.1], crust: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], silt: [0.2, 0.15, 0.1], worn: 0.75 }), this.air));
    this.intro = c.has('been') ? 0 : 7; this.work = this.build(); const g = this.group, was = g.updateMatrixWorld.bind(g); g.updateMatrixWorld = (force?: boolean) => { was(force); this.aim(); };
  }
  override get ready() { return this.built; }

  // ---- Making it

  private add(g: THREE.BufferGeometry, m: THREE.Material, from: number, to: number, o: { cast?: boolean; cut?: number } = {}) { const q = new THREE.Mesh(this.keep(g), m); q.receiveShadow = true; q.castShadow = !!o.cast; q.frustumCulled = false; this.group.add(q); this.parts.push({ mesh: q, from, to, cut: o.cut }); return q; }
  private *build(): Generator<void> {
    const w = this.world, S = this.solid, organ = this.organ;
    for (const [a, b, st, n] of [[-72, 150, 2.2, 176], [146, 358, 2.6, 140], [354, 664, 2, 150], [656, 912, 2.3, 180], [906, 1118, 2.2, 190], [1114, 1262, 1.9, 150], [1256, 1330, 2.2, 120]] as const) { this.add(yield* wallMesh(a, b, st, n), organ, a, b); yield; }
    this.add(drawNerve().build(), organ, -80, 1240); yield; this.add(drawMouth(S).build(), organ, -80, 150, { cast: true }); yield; this.add((yield* drawRibs(S)).build(), organ, 400, 625, { cast: true }); yield;
    const L = yield* drawLungs(S, BITERS); const lg = L.g.build(); this.add(lg, organ, 660, 910, { cast: true }); this.add(L.hair.build(), organ, 660, 910); this.woods = { geo: lg, ranges: this.crowns(L.trees, lg) }; yield;
    this.add(drawHeart(S).build(), organ, 905, 1120, { cast: true }); yield; this.add((yield* drawMind(S)).build(), organ, 1115, 1262, { cast: true }); this.add(drawEye().build(), organ, 1250, 1400); yield;
    const extra = new Organ(); for (const v of VEINS) this.valve(extra, v.s, v.a); this.lamp(extra); this.add(extra.build(), organ, -80, 1400); yield;
    const T = this.town = yield* drawTown(S); T.yards.forEach((y: Yard, i) => { this.add(y.build(), this.made, 120, 370, { cast: true, cut: i }); }); this.lights.push(...T.lights); yield;
    const W = yield* drawWorks(S); this.add(W.yard.build(), this.made, 330, 1120, { cast: true }); this.lights.push(...W.lights); yield;
    this.moor(); this.hang(); yield;
    const sm = this.keep(belong(patchLit(new THREE.MeshStandardMaterial({ color: 0x0a2a30, roughness: 0.09, side: THREE.DoubleSide }), w.self, { key: 'gut-sea', uniforms: { ...this.seaU, uTime: this.time, uDetail: { value: w.tex.detail } }, vertPars: 'uniform float uR, uTime; varying vec3 vW;', vertBegin: 'vW = position; { float s0 = position.z, wv = 0.16 * sin(s0 * 0.35 - uTime * 1.1) + 0.1 * sin(atan(position.y, position.x) * 14.0 + uTime * 0.8 + s0 * 0.2); transformed.xy = position.xy * (uR + wv) + midOf(s0); }', fragPars: 'varying vec3 vW; uniform sampler2D uDetail; uniform float uTime; vec3 sG = vec3(0.0); vec2 sN = vec2(0.0);', color: '{ float an = atan(vW.y, vW.x) / 6.28318; vec4 d0 = texture2D(uDetail, vec2(vW.z / 19.0 + uTime * 0.012, an * 18.0)), d1 = texture2D(uDetail, vec2(vW.z / 6.3 - uTime * 0.03, an * 54.0 + uTime * 0.011)); sN = (d0.gb - 0.5) * 0.7 + (d1.gb - 0.5) * 0.6; float spark = smoothstep(0.68, 0.78, d0.r * 0.55 + d1.r * 0.5); sG = vec3(0.05, 0.4, 0.5) * spark * (0.35 + 0.3 * sin(uTime * 0.7 + vW.z * 0.1)); diffuseColor.rgb *= 0.7 + 0.7 * d0.r; }', normal: 'normal = normalize(normal + vec3(sN * 0.55, 0.0));', emissive: 'totalEmissiveRadiance += sG;' }), this.air, { still: true }));
    this.water = this.add(drawSea(-70, 132), sm, -80, 150); yield;
    const inst = this.keep(organMat(w.self, this.air, this.time, { inst: true })); this.pests = new Pests(this.c, { voice: this.voice, solid: S, tick: () => this.tick, pulled: (i) => this.freed(i), friend: () => this.c.has('over'), beaten: () => { this.c.armed.kit.heal(); this.fell(); } }, this.group, inst);
    this.folk = new Folk(w, w.self, this.group, T, W.tam, w.quality === 'low' ? 16 : 26); yield;
    this.out = new Outdoors(this); this.motes = new Motes(w, this.fx); this.spray = new Spray(w, this.fx, V(midX(1330), midY(1330), 1331)); const form = yield* bodyForm(); this.memory = new Memory(w, this.fx, form.body, TOUCH.s); yield;
    this.calf = new Beast(w, this.calfLit, form, 0.036, 1.22); this.calf.group.visible = false; this.group.add(this.calf.group); this.calf.group.traverse((o) => { o.onBeforeRender = () => this.shineCalf(); });
    for (let i = 0; i < 5; i++) if (this.c.has(`bite${i}`)) this.paintTree(i, 1); this.glassy(); if (this.c.has('draw') && this.c.has('out')) this.falling = 99; this.place(); this.built = true;
  }
  /** Which corners belong to the bags of the five sick trees, by nearness, since the wood is one mesh. */
  private crowns(trees: Tree[], g: THREE.BufferGeometry) { const o = g.attributes.aO!, p = g.attributes.position!, out = BITERS.map((): number[] => []); for (let i = 0; i < p.count; i++) if (o.getX(i) === O.sac && g.attributes.color!.getX(i) < 0.4) { let b = 0, bd = 1e9; BITERS.forEach((q, k) => { const d = Math.hypot(p.getX(i) - midX(q.s) - Math.cos(q.a) * (wide(q.s) - 16), p.getY(i) - midY(q.s) - Math.sin(q.a) * (wide(q.s) - 16), p.getZ(i) - q.s); if (d < bd) { bd = d; b = k; } }); out[b]!.push(i); } void trees; return out.map((l) => ({ from: l[0] ?? 0, to: (l[l.length - 1] ?? -1) + 1 })); }
  private paintTree(i: number, k: number) { const { geo, ranges } = this.woods, r = ranges[i]!, C = geo.attributes.color as THREE.BufferAttribute, A = geo.attributes.aO as THREE.BufferAttribute; for (let v = r.from; v < r.to; v++) { if (A.getX(v) !== O.sac) continue; C.setXYZ(v, lerp(0.36, 1, k), lerp(0.33, 0.55, k), lerp(0.27, 0.5, k)); A.setW(v, 1.1 * k); } C.needsUpdate = A.needsUpdate = true; }
  /** The mouth of a vein: a ring of muscle with a skin across it. */
  private valve(g: Organ, s: number, a: number) { const M = frame(s, a), p = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M); for (let r = 0; r < 3; r++) { const l: V3[] = []; for (let i = 0; i <= 28; i++) { const t = (i / 28) * TAU, R = 1.75 - r * 0.42; l.push(p(Math.cos(t) * R, 0.35 - r * 0.12 + 0.07 * Math.sin(t * 5 + r), Math.sin(t) * R)); } g.as('sac', [0.75 - r * 0.12, 0.2, 0.24], 0.25, r * 0.3).tube(l, () => 0.36 - r * 0.05, 8); } g.as('nerve', [1, 0.25, 0.2], 0.55, 0.3).ball(p(0, -0.1, 0), 0.9, 0, 14, 6, (d) => (Math.abs(d.y) > 0.3 ? 0.35 : 1)); this.lights.push({ p: p(0, 1.6, 0), c: [3, 0.7, 0.5], r: 8, s, flick: 0.3 }); }
  /** What one lays a hand on, in the lantern room: the end of the nerve, come down to about the height of a chest. */
  private lamp(g: Organ) { const top = V(midX(1187), midY(1187), 1187), at = spot(TOUCH.s, TOUCH.a, 1.35, V()), pts = new THREE.CubicBezierCurve3(top, top.clone().add(V(0, -14, 3)), at.clone().add(V(2, 13, -2)), at, ).getPoints(24); g.as('nerve', [0.75, 0.6, 1], 1.1, 0.1).tube(pts, (k) => 0.42 - 0.26 * Math.sin(k * Math.PI) + 0.12 * k, 8); g.as('nerve', [1, 0.74, 0.4], 3, 0.6).ball(at, 0.52, 0, 20, 14); for (let i = 0; i < 9; i++) { const t = (i / 9) * TAU, e = spot(TOUCH.s + Math.cos(t) * 2.6, TOUCH.a + (Math.sin(t) * 2.6) / 45, -0.2, V()); g.as('nerve', [0.6, 0.5, 1], 0.7, i * 0.11).tube(new THREE.CubicBezierCurve3(at, at.clone().lerp(e, 0.4).add(V(0, 0.8, 0)), e.clone().add(V(0, 0.9, 0)), e).getPoints(9), (k) => 0.11 - 0.05 * Math.sin(k * 3.1), 6); } this.solid.add({ s: TOUCH.s, a: TOUCH.a, w: 0.5, l: 0.5, lo: 0, hi: 1.9, yaw: 0, r: 0.5 }); this.lights.push({ p: at.clone().add(V(0, 1, 0)), c: [4, 2.6, 2.4], r: 14, s: TOUCH.s, flick: 0 }); }
  /** Where the ship is tied up: a ring of lamps on the tongue and a rope over the side. */
  private moor() { const y = new (this.town.yards[0]!.constructor as new () => Yard)(); y.on(frame(-14, FOOT), () => { y.mat('timber', [0.4, 0.28, 0.17]); for (let i = 0; i < 13; i++) y.box(0, 0.02, -3 + i * 0.52, 5, 0.16, 0.46, 9); for (const x of [-2.6, 2.6]) for (const z of [-3, 3.2]) { y.mat('rust', [0.34, 0.24, 0.17]).rod([x, -0.4, z], [x, 1.5, z], 0.13); y.mat('lamp', [0.5, 1.3, 1.5]).ball(x, 1.7, z, 0.2, 8); } y.mat('cloth', [0.4, 0.3, 0.18]); y.bar([-2.6, 1.2, -3], [-3.4, 0.2, -9], 0.07); y.bar([2.6, 1.2, -3], [3.4, 0.2, -9], 0.07); }); this.add(y.build(), this.made, -80, 60, { cast: true }); for (const x of [-2.6, 2.6]) this.lights.push({ p: spot(-11, FOOT + x / 55, 1.8, V()), c: [1.2, 3.2, 3.8], r: 9, s: -12, flick: 0 }); }
  /** The anchor, in the heart, and her chain down to the three pins. */
  private hang() {
    const c = HEARTED.at(), d = V(Math.cos(FOOT + 0.12) * 0.96, Math.sin(FOOT + 0.12) * 0.96, -0.25).normalize(), g = this.anchor = new THREE.Group(), mat = this.keep(belong(hulkMat(this.world.self, this.world.tex.detail, this.time, { line: -99, under: [0, 0, 0], grown: 0, turf: [0, 0, 0], crust: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], silt: [0, 0, 0], worn: 1 }), this.air, { still: true })), m = new THREE.Mesh(this.keep(drawAnchor()), mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); g.userData = { at: c.clone().addScaledVector(d, 27.5 * heartShape(d) + 7), d }; g.position.copy(g.userData.at as V3); g.quaternion.setFromUnitVectors(V(0, 1, 0), d); this.group.add(g);
    const inst = this.keep(belong(hulkMat(this.world.self, this.world.tex.detail, this.time, { line: -99, under: [0, 0, 0], grown: 0, turf: [0, 0, 0], crust: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], silt: [0, 0, 0], worn: 1 }, true), this.air, { inst: true })); this.links = new THREE.InstancedMesh(this.keep(drawLink()), inst, 120); this.links.frustumCulled = false; this.links.castShadow = true; this.group.add(this.links);
  }
  /** The skin over the windows, and the glass of the eye: things one sees only by what they catch. */
  private glassy() {
    const W = 200, H = 100, p: number[] = [], t: number[] = [], i: number[] = []; for (let j = 0; j <= H; j++) for (let k = 0; k <= W; k++) { const s = RIB0 + (j / H) * BAY * 10, a = (k / W) * TAU, r = wall(s, a) + 0.1; p.push(midX(s) + Math.cos(a) * r, midY(s) + Math.sin(a) * r, s); t.push(s, k / W); } for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) { const o = j * (W + 1) + k, q = o + W + 1; i.push(o, q, o + 1, o + 1, q, q + 1); }
    const at = p.length / 3, c = V(midX(1329), midY(1329), 1329.6), n = 48; for (let j = 0; j <= 12; j++) for (let k = 0; k <= n; k++) { const r = (j / 12) * 24.4, a = (k / n) * TAU; p.push(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, c.z + 9 * (1 - (r / 24.4) ** 2)); t.push(2000 + r, k / n); } for (let j = 0; j < 12; j++) for (let k = 0; k < n; k++) { const o = at + j * (n + 1) + k, q = o + n + 1; i.push(o, q, o + 1, o + 1, q, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(i);
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...this.world.pipe.depthUniforms, uDetail: { value: this.world.tex.detail }, uTime: this.time }, vertexShader: 'attribute vec2 aT; varying vec2 vT; varying float vZ; varying vec3 vP; void main() { vT = aT; vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; vZ = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `varying vec2 vT; varying float vZ; varying vec3 vP; uniform sampler2D uDetail, uDepth; uniform vec2 uRes; uniform float uLogFar, uTime; void main() { if (exp2(texture2D(uDepth, gl_FragCoord.xy / uRes).r * uLogFar) - 1.0 < vZ - 0.6) discard; vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); float e = 1.0 - abs(dot(n, normalize(vP))); vec3 c; if (vT.x > 1000.0) { float r = (vT.x - 2000.0) / 26.0; c = vec3(0.05, 0.16, 0.2) * (0.05 + 0.5 * r * r * r) + vec3(0.1, 0.2, 0.25) * e * e * 0.15; } else { vec4 d = texture2D(uDetail, vec2(vT.x / 26.0, vT.y * 11.0)), d1 = texture2D(uDetail, vec2(vT.x / 8.0, vT.y * 34.0)); float v = smoothstep(0.035, 0.0, abs(d.r - 0.5)) + 0.5 * smoothstep(0.04, 0.0, abs(d1.r - 0.5)); c = vec3(0.03, 0.1, 0.18) * (0.25 + 1.4 * e * e) + vec3(0.1, 0.3, 0.5) * v * 0.16 * (0.7 + 0.3 * sin(uTime + vT.x)); } gl_FragColor = vec4(c, 0.0); }` });
    const q = this.beams = new THREE.Mesh(this.keep(g), this.keep(m)); q.frustumCulled = false; this.fx.add(q);
  }
  /** Lit by the star outside, not by the nerve. */
  private shineCalf() { const L = this.calfLit, v = this.world.camera.matrixWorldInverse; L.uSunE.value.setRGB(7, 6.2, 5.2); L.uSunV.value.copy(this.out.u.uSunD!.value as V3).transformDirection(v); L.uStarAmb.value.setRGB(0.1, 0.13, 0.2); L.uTau.value.set(0, 0, 0); }

  // ---- Which way is down

  private upright(p: V3) { return this.walkerNear(p) ? this.phi : angle(p); }
  private walkerNear(p: V3) { return Math.abs(p.z - this.s) < 9 && this.c.walker && p.distanceToSquared(this.c.walker.pos) < 60; }
  override up(p: V3, out: V3) { const a = this.upright(p); return out.set(-Math.cos(a), -Math.sin(a), 0); }
  override height(p: V3) { return -off(p); }
  override setHeight(p: V3, h: number) { const a = angle(p), r = Math.max(0, -h); p.x = midX(p.z) + Math.cos(a) * r; p.y = midY(p.z) + Math.sin(a) * r; }
  private ground(p: V3) { return heave(p.z, this.tick) - wall(p.z, angle(p)); }
  override floor(p: V3) { const g = this.ground(p), t = this.solid.top(p.z, angle(p), off(p)); return t === null ? g : Math.max(g, t + heave(p.z, this.tick)); }
  override collide(p: V3, r: number) {
    if (p.z < FRONT) p.z = FRONT; if (p.z > END - r) p.z = END - r; const a = angle(p), rho = off(p), q = this.solid.push(p.z, a, rho, r, 1.7); if (q) { p.x -= Math.sin(a) * q.x; p.y += Math.cos(a) * q.x; p.z += q.z; }
    if (Math.abs(p.z - HEART) < 40) { const c = HEARTED.at(), d = a0.copy(p).sub(c), l = d.length(); if (l > 0.1 && l < 34) { d.divideScalar(l); const R = HEARTED.r * heartShape(d) * 1.04 + r; if (l < R) p.addScaledVector(d, R - l); } }
  }
  override blocked(p: V3) { return this.height(p) < this.ground(p) + 0.22 || p.z > 1328 || this.solid.in(p.z, angle(p), off(p), 0.08) || this.inHeart(p); }
  private inHeart(p: V3) { if (Math.abs(p.z - HEART) > 36) return false; const d = a0.copy(p).sub(HEARTED.at()), l = d.length(); return l < 0.1 || l < HEARTED.r * heartShape(d.divideScalar(l)); }
  stops(p: V3) { return this.height(p) < this.ground(p) || p.z > 1329 || p.z < -60 || this.solid.in(p.z, angle(p), off(p)) || this.inHeart(p); }
  get sea() { return wet(this.s) ? this.tideNow : -Infinity; }
  get step() { const p = partAt(this.s).id; return p === 'town' && Math.abs(wrap(angle(this.c.walker?.pos ?? a0) - FOOT)) * 38 < 2.4 ? 'rock' as const : 'soft' as const; }
  get sub() { return partAt(this.s).name; }
  get held() { return this.intro > 0 || this.gaze > 0.02 || !!this.show || this.remember >= 0; }
  fell() { const p = spot(332, FOOT + 0.12, 0.1, V()); this.c.put(p, V(0, 0, -1), true); this.c.say('You were knocked out', 'Somebody carried you back to the town.'); return true; }

  // ---- Everything it does

  override update(dt: number, c: StrangeCtx) {
    if (!this.built) { const t = now(); while (now() - t < 6) if (this.work.next().done) break; return; }
    const w = c.walker, T = this.tick, f = c.feet; this.time.value = c.time % 3600; if (dt > 0.2) dt = 0.2; const drew = c.has('over') && c.has('draw'), eased = c.has('over') && c.has('ease');
    // Breath and beat. Not quite even, before.
    T.vital += ((drew ? 1.35 : eased ? 0.9 : 1) - T.vital) * damp(0.5, dt); T.breath += (dt / (drew ? 8 : 10)) * (c.has('lungs') ? 1 : 0.85 + 0.25 * Math.sin(T.breath * 31)); T.beat += dt / (this.show ? 0.95 : drew ? 1.15 : eased ? 1.9 : 1.55 + 0.25 * Math.sin(T.beat * 1.7));
    if (f && w) {
      this.s = f.z; const a = angle(f), rho = off(f), R = wide(f.z), k = w.grounded ? 14 : lerp(0.25, 5, smoothstep(R * 0.12, R * 0.5, rho)), turn = wrap(a - this.phi) * damp(k, dt); this.phi += clamp(turn, -3.2 * dt, 3.2 * dt) * (w.grounded ? 4 : 1);
      this.gravity = 9 * lerp(0.42, 1, smoothstep(R * 0.1, R * 0.75, rho)); this.move(dt, c, f);
    }
    const n = Math.floor(T.beat - Math.abs(this.s - HEART) * 0.0035 - 0.06); if (n !== this.lastBeat) { this.lastBeat = n; this.thump(c); }
    this.paint(dt, c); this.tideNow = tide(c.time); this.seaU.uR.value = -this.tideNow;
    this.voice.air(clamp(Math.abs(wind(this.s, T)) / 6 + 0.12, 0, 1), clamp(wind(this.s, T) / 10 + 0.4, 0, 1), c.has('out') || eased ? 0 : smoothstep(180, 20, Math.abs(this.s - HEART)));
    const cam = this.toLocal(c.cam, this.camAt); this.out.update(this, c.cam, c.time); this.motes.update(dt, c.time, cam, wind(cam.z, T) + 0.3, this.moteCol, partAt(cam.z).id === 'lungs' ? 0.075 : partAt(cam.z).id === 'mind' ? 0.05 : 0.036);
    this.folk.update(dt, c.time, T, f, cam); this.pests.update(dt, c.time, f, w?.speed ?? 0); this.story(dt, c); this.swing(dt, c); this.watch(dt, c);
    if (this.intro > 0) this.intro -= dt;
    // Only the part one is in, and its neighbours, since the ways between are narrow.
    const P = partAt(cam.z), inP = (q: { from: number; to: number }) => q.to > P.from - 40 && q.from < P.to + 40; for (const q of this.parts) { q.mesh.visible = inP(q); if (q.cut !== undefined) q.mesh.castShadow = [0, 1, 7].includes((slice(this.phi) - q.cut + 8) % 8); } this.water.visible = cam.z < 170; this.beams.visible = (cam.z > 180 && cam.z < 680) || cam.z > 1130; this.anchor.visible = this.links.visible = cam.z > 880 && cam.z < 1140; this.out.heaven.mesh.visible = cam.z < 680 || cam.z > 1100;
    for (const q of this.flush) { const was = q.t; q.t = Math.min(1, q.t + dt * 0.5); if (Math.floor(was * 12) !== Math.floor(q.t * 12) || q.t === 1) this.paintTree(q.i, smoothstep(0, 1, q.t)); } this.flush = this.flush.filter((q) => q.t < 1);
  }
  private moteCol = new THREE.Color();
  /** Air and water have their own ideas about where one ought to be. */
  private move(dt: number, c: StrangeCtx, f: V3) {
    const w = c.walker!, blow = wind(f.z, this.tick); if (Math.abs(blow) > 1.2 && !c.talk.isOpen) f.z += blow * dt * (w.grounded ? 0.16 : 0.8); if (w.swimming) f.z += Math.cos(c.time * 0.16) * 0.5 * dt;
    if (wet(f.z) && f.z < -24 && !this.held && w.speed > 1 && this.shy <= 0) { this.shy = 12; c.say('Nothing but teeth that way', 'Your ship is at the landing. The town is the other way.'); } this.shy -= dt;
  }
  /** Two knocks. Near the heart everybody leaves the floor. */
  private thump(c: StrangeCtx) { const near = smoothstep(560, 40, Math.abs(this.s - HEART)), w = c.walker; this.voice.beat(0.12 + 0.88 * near * near, this.show ? 1.2 : 1); const k = smoothstep(105, 25, Math.abs(this.s - HEART)); if (k > 0.1) { c.shake(0.16 * k); if (w?.grounded && !c.talk.isOpen && !this.held) w.push(this.up(w.pos, a0).multiplyScalar(k * (c.has('over') && c.has('draw') ? 4 : 2.6))); } }
  private sick = new THREE.Color(0.35, 0.4, 0.55); private gold = new THREE.Color(6.5, 4.2, 1.9);
  private paint(dt: number, c: StrangeCtx) {
    const T = this.tick, t = c.time, over = c.has('over'), drew = c.has('draw'), dip = this.dim; this.dim = Math.max(0, this.dim - dt * 0.35); this.flash = Math.max(0, this.flash - dt * 0.5);
    this.air.paint(T, t, (s, q) => {
      const h = Math.exp(-(((s - HEART) / 92) ** 2)), k = T.beat - Math.abs(s - HEART) * 0.0035, f = k - Math.floor(k), beat = Math.exp(-(((f - 0.1) / 0.07) ** 2)) + 0.6 * Math.exp(-(((f - 0.33) / 0.09) ** 2)) + 0.25 * Math.exp(-f * 4); q.l.multiplyScalar(lerp(1, 0.4 + 1.5 * beat, h)); q.h.multiplyScalar(lerp(1, 0.55 + 0.9 * beat, h)); q.l.multiplyScalar(1 + 0.07 * (beat - 0.4) * (1 - h));
      if (s > 146 && s < 357 && dip > 0) { const g = 1 - 0.8 * dip * (0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 7.3)); q.l.multiplyScalar(g); q.h.multiplyScalar(0.4 + 0.6 * g); }
      if (s > 640 && s < 915 && !c.has('lungs')) { q.l.lerp(this.sick, 0.32).multiplyScalar(0.8); q.h.multiplyScalar(0.8); }
      if (over && drew) { q.l.lerp(this.gold, 0.12); q.lume *= 1.5; } if (this.joy > 0) { const w = Math.sin(s * 0.03 - t * 3.4), g = this.joy * smoothstep(0.1, 1, w); q.l.lerp(this.gold, 0.55 * g); q.h.lerp(this.gold, 0.02 * g); }
      if (this.remember >= 0 && s > 1110 && s < 1265) q.l.multiplyScalar(0.35);
      if (this.show && s > 1262) q.l.multiplyScalar(0.45 + 2 * this.flash);
    });
    const u = this.air.u; u.uWind.value = wind(this.s, T); u.uHead.value.set(-Math.cos(this.phi), -Math.sin(this.phi), 0); this.sun.dir.copy(u.uHead.value).add(V(0, 0, 0.24)).normalize(); this.air.root.value.copy(c.world.camPos).sub(this.pos);
    const L = new THREE.Color(), H = new THREE.Color(); this.air.at(this.s, L, H); this.sun.color.copy(L); this.glow.copy(H).multiplyScalar(1.5).add(L.multiplyScalar(0.11)); this.moteCol.copy(H).multiplyScalar(1.6).add(L.multiplyScalar(1.2));
    // The lamps that matter from here.
    const lit = this.world.self, me = this.camAt, best = this.lights.filter((l) => Math.abs(l.p.z - me.z) < 60).map((l) => ({ l, d: l.p.distanceTo(me) - l.r })).sort((x, y) => x.d - y.d).slice(0, LAMPS); this.near = best.map((q) => q.l); best.forEach(({ l }, i) => { const town = l.s > 146 && l.s < 357, k = (1 - 0.12 * l.flick * (1 + Math.sin(t * 9 + l.flick * 50))) * (town ? 1 - 0.9 * dip : 1); lit.uLampC.value[i]!.set(l.c[0] * k, l.c[1] * k, l.c[2] * k); }); lit.uLampN.value = best.length;
  }

  private near: Light[] = [];
  /** Lamps are wanted as the camera sees them, so they are put there when the camera is where it will be. */
  private aim() { const view = this.world.camera.matrixWorldInverse, lit = this.world.self; this.near.forEach((l, i) => { b0.copy(l.p).add(this.pos).sub(this.world.camPos).applyMatrix4(view); lit.uLamp.value[i]!.set(b0.x, b0.y, b0.z, l.r); }); }

  // ---- What there is to do

  private went(k: string) { this.c.done(k); }
  private freed(i: number) { const c = this.c; if (c.has(`bite${i}`)) return; c.done(`bite${i}`); this.flush.push({ i, t: 0 }); this.voice.note([0, 7, 3, -2, 12][5 - this.ticks()] ?? 0); const n = this.ticks(); if (n) c.say('Tick off', `${n} left on the trees`); else { c.done('lungs'); this.tick.breath = Math.round(this.tick.breath) + 0.8; this.voice.call(0.8); c.shake(0.5); c.announce('It can breathe', 'The Works are further in, at the heart', 4); } }
  private ticks() { let n = 0; for (let i = 0; i < 5; i++) if (!this.c.has(`bite${i}`)) n++; return n; }
  private pins() { let n = 0; for (let i = 0; i < 3; i++) if (this.c.has(`pin${i}`)) n++; return n; }
  private get stage(): 'before' | 'choose' | 'done' { return this.c.has('out') ? 'done' : this.c.has('mind') ? 'choose' : 'before'; }
  /** Who is standing where, by how far things have got. */
  private place() {
    const F = this.folk, c = this.c; if (this.stage === 'choose') { F.station('quill', { s: HEART - 15, a: FOOT + 0.05, yaw: Math.PI }); F.station('ferro', { s: HEART - 15, a: FOOT - 0.06, yaw: Math.PI }); }
    if (this.stage === 'done' && !c.has('over')) { F.station('quill', { s: 1306, a: FOOT - 0.2, yaw: 0 }); F.station('ferro', { s: 1308, a: FOOT + 0.17, yaw: 0 }); F.station('tam', { s: 1304, a: FOOT + 0.36, yaw: 0 }); F.station('lil', { s: 1311, a: FOOT - 0.33, yaw: 0 }); F.station('pip', { s: 1311.5, a: FOOT - 0.4, yaw: 0 }); F.station('oona', { s: 1302, a: FOOT - 0.44, yaw: 0 }); }
    if (c.has('over')) { const T = this.town, h = T.hall, R = wide(h.s); F.station('quill', { s: h.s + Math.cos(h.yaw) * 5.6, a: h.a + (Math.sin(h.yaw) * 5.6) / R, yaw: h.yaw }); F.station('ferro', { ...T.clinic, yaw: Math.PI }); F.station('oona', { ...T.gate, yaw: Math.PI }); }
  }
  private story(dt: number, c: StrangeCtx) {
    const s = this.s; if (!c.feet) return; if (s > 172 && s < 350 && !c.has('town')) { c.done('town'); c.announce('Low Tide', 'A town of swallowed ships', 4); }
    // The ache: the lamps go, the floor bucks, and everybody looks at their feet.
    if (!c.has('over') && !this.show && this.remember < 0) { this.quake -= dt; if (this.quake < 0 && !c.talk.isOpen) { this.quake = 75 + 40 * Math.random(); this.dim = 1.25; c.shake(0.55); this.voice.call(0.7); if (s > 150 && s < 350) this.folk.scare(2.4); } }
    if ((this.lastSing -= dt) < 0 && !this.show && this.remember < 0) { const whole = c.has('over'); this.lastSing = 95; this.voice.sing(0.3, whole); if (whole) this.reply = 17; } if (this.reply > 0 && (this.reply -= dt) <= 0) this.voice.sing(0.4, true, true);
    if (this.remember >= 0) this.recall(dt, c); else this.memory.update(-1, c.time, this.world.renderer.domElement.height);
  }
  private reply = 0;
  private recall(dt: number, c: StrangeCtx) {
    const was = this.remember, t = (this.remember += dt), at = (x: number) => was < x && t >= x; this.memory.update(t, c.time, this.world.renderer.domElement.height);
    if (at(0.5)) { this.voice.sing(0.55, true); c.say('It remembers', 'Two of them, a big one and a small one.'); } if (at(12)) this.voice.sing(0.6, true, true); if (at(17)) { this.voice.call(1); c.shake(0.7); c.say('It remembers', 'Something caught in its heart, and it could not hold the long note.'); } if (at(22)) this.voice.sing(0.45, false); if (at(29)) { this.voice.sing(0.4, true, true); c.say('It remembers', 'The small one went looking for a sound it knew.'); } if (at(35)) this.voice.sing(0.4, false);
    if (t >= Memory.LASTS) { this.remember = -1; if (!c.has('mind')) { c.done('mind'); c.audio.discover(); this.place(); c.announce('It is calling its child', 'The anchor stops it. Go back to the heart and decide what to do', 6); } }
  }
  private choose(i: number) {
    const c = this.c, pick = (w: 'draw' | 'ease') => { c.talk.close(); c.done(w); this.pin(i); };
    c.talk.open({ name: 'The first pin', title: 'whatever you do to this one, you do to all three', line: 'Pull the pins, and the anchor comes out. The animal will be well and free, and it will move about as it likes. The town will be shaken, and will have to learn to live with that.\n\nLoosen the pins, and the anchor stays in but stops hurting so much. The town keeps still and keeps most of its light. The animal will be able to sing, quietly, and not to dive.', options: [{ label: 'Pull the pins', note: 'The doctor asks for this', pick: () => pick('draw') }, { label: 'Loosen the pins', note: 'The mayor asks for this', pick: () => pick('ease') }, { label: 'Not yet', pick: () => c.talk.close() }] });
  }
  private pin(i: number) {
    const c = this.c, draw = c.has('draw'); c.done(`pin${i}`); c.audio.grind(0.9, 1.2); c.shake(0.4); this.voice.call(0.6); this.pests.noise(); const n = 3 - this.pins();
    if (n) return c.say(draw ? 'Pin out' : 'Pin loosened', `${n} to go. ${n === 1 ? 'It is' : 'They are'} round the heart, at the end of ${n === 1 ? 'its chain' : 'their chains'}.`); c.done('out'); this.falling = 0; this.place(); c.announce(draw ? 'The anchor is coming out' : 'The weight is off', 'Go to the window and watch', 5);
  }
  /** The anchor and its chains: hanging where they always have, or on the way down, or gone. */
  private swing(dt: number, c: StrangeCtx) {
    const g = this.anchor, u = g.userData as { at: V3; d: V3 }, drew = c.has('draw'), k = Math.exp(-((((this.tick.beat % 1) - 0.1) / 0.07) ** 2)); if (this.falling >= 0) this.falling += dt; const t = drew ? this.falling : -1;
    if (t > 40 && !this.anchorDown) this.anchorDown = true; g.position.copy(u.at).addScaledVector(u.d, 1.4 * k + (this.falling >= 0 && !drew ? 1.6 : 0)); g.quaternion.setFromUnitVectors(b0.set(0, 1, 0), u.d);
    if (t >= 0) { const p = smoothstep(0, 2.6, t), d = Math.max(0, t - 2.4), floor = off(u.at), R = wide(u.at.z) - 1.4, drop = Math.min(R - floor - 3, 13 * p + 4.6 * d * d); g.position.copy(u.at).addScaledVector(b0.set(u.d.x, u.d.y, 0).normalize(), drop); const lie = smoothstep(2.6, 4.6, t); q4.setFromAxisAngle(b0.set(0, 0, 1), 1.3 * lie); g.quaternion.premultiply(q4); if (t < 5.4 && t + dt >= 4.6 && !this.thud) { this.thud = true; c.shake(1.1); c.audio.boom(1.2, 0.8); this.flash = 1; this.dim = 1.3; this.folk.scare(3); } }
    // Chain: from her ring to each pin, in a sag, while there is a pin.
    const ring = b0.copy(V(0, 1.6, 0)).applyQuaternion(g.quaternion).add(g.position).clone(); let n = 0; PINS.forEach((p, i) => { const loose = t > 0.2; for (let j = 0; j < 38; j++) { if (loose && c.has(`pin${i}`) && t > 0.2) { m4.makeScale(0, 0, 0); } else { const f = (j + 0.5) / 38, foot = spot(p.s, p.a, 2.2, a0, this.tick), at = V().lerpVectors(foot, ring, f), up = V(midX(at.z) - at.x, midY(at.z) - at.y, 0).normalize(), sag = Math.sin(f * Math.PI) * -(c.has(`pin${i}`) ? 5 : 2.2), dir = V().subVectors(ring, foot), l = dir.length() / 38; at.addScaledVector(up, sag); dir.normalize().addScaledVector(up, (Math.cos(f * Math.PI) * sag * Math.PI) / (l * 38)).normalize(); q4.setFromUnitVectors(V(0, 1, 0), dir); if (j % 2) q4.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2)); m4.compose(at, q4, V(0.78, (l / 1.5) * 0.92, 0.78)); } this.links.setMatrixAt(n++, m4); } }); this.links.count = n; this.links.instanceMatrix.needsUpdate = true;
  }
  private anchorDown = false; private thud = false;
  /** The end of it: what it does, seen from behind its eye. And the small one, ever after, going by the windows. */
  private watch(dt: number, c: StrangeCtx) {
    const B = this.calf;
    if (!this.show && c.has('out') && !c.has('over') && this.s > 1284 && c.feet) { this.show = { t: 0, draw: c.has('draw') }; c.say('Watch', 'It is going to sing.'); }
    if (this.show) { const q = this.show; q.t += dt; runFinale(q, dt, c, { out: this.out, spray: this.spray, calf: B, voice: this.voice, glass: V(midX(1330), midY(1330), 1330), joy: (k) => (this.joy = k), flash: (k) => (this.flash = Math.max(this.flash, k)), scare: () => this.folk.scare(1.4) }); if (q.t >= FINALE) { this.show = null; this.spray.set(0, 0, 1); c.finish(); this.lastSing = 30; this.joy = 0; this.place(); } return; }
    const on = c.has('over') && ((this.s > 340 && this.s < 680) || this.s > 1240 || this.s < 150); B.group.visible = on; this.out.planet.set(1.4, -1.5, c.has('over') ? 3.4 : 6.5); if (!on) return;
    const far = this.s > 1240, z0 = far ? 1470 : 510, t = c.time; B.at.forEach((p, i) => { const u = i / (B.at.length - 1), l = t * 26 - u * B.long, f = l / 330; p.set(Math.sin(f) * (far ? 210 : 190), Math.cos(f * 0.5) * 70 - 30 + Math.sin(t * 1.5 - u * 9) * (2 + 26 * u * Math.sqrt(u)), z0 + Math.sin(f * 2) * (far ? 90 : 230)); if (!far) { const r = Math.hypot(p.x, p.y) || 1, k = Math.max(1, 125 / r); p.x *= k; p.y *= k; } }); B.flap = t * 1.5; B.settle(t, (u) => 0.4 * Math.sin(t * 0.4 - u * 3)); B.mood.glow = 1; B.mood.joy = 0.6; B.mood.wide = 0.8; B.mood.jaw = 0.15 + 0.1 * Math.sin(t * 0.7);
  }
  /** How far the view has gone over to what there is to see, 0 to 1. */
  private gaze = 0; private from = { at: V(), to: V() };
  camera(pos: V3, quat: THREE.Quaternion, dt: number) {
    if (!this.built) return null;
    if (this.intro > 0) { const t = 7 - this.intro, k = smoothstep(0, 5.6, t), at = spot(lerp(-52, -20, k), FOOT, lerp(40, 7, smoothstep(0, 5.8, t)), V()), to = spot(lerp(40, 60, k), FOOT, lerp(2, 5, k), V()); at.x += 12 * Math.sin(k * Math.PI); return this.view(pos, quat, at, to, 1 - smoothstep(5.2, 7, t), 74, 0.35 * (1 - k)); }
    // Its eye and its memory are both a good deal taller than anybody is.
    const S = this.show, on = !!S || (this.remember >= 0 && this.remember < Memory.LASTS - 2.5); this.gaze = clamp(this.gaze + (on ? dt / 2.6 : -dt / 1.8), 0, 1); if (this.gaze <= 0) return null; const F = this.from;
    if (S) { const t = S.t, c = V(midX(1330), midY(1330), 1330), near = smoothstep(30, 44, t) * smoothstep(66, 58, t), p = this.out.planet, y = 0.5 * Math.sin(t * 0.21); F.at.set(c.x + 3 * Math.sin(t * 0.17), c.y - 5 + 2 * Math.sin(t * 0.13) + 5 * near, c.z - lerp(33, 15, near)); F.to.set(c.x + clamp(p.x, -1.4, 1.4) * 9 + this.calf.at[0]!.x * 0.02, c.y - 9 + y - 5 * near, c.z + 60); return this.view(pos, quat, F.at, F.to, smoothstep(0, 1, this.gaze) * smoothstep(FINALE + 0.1, FINALE - 2.5, t), lerp(66, 84, near), 0.09 * Math.sin(t * 0.4) + 0.3 * near * Math.sin((t - 38) * 0.35)); }
    if (this.remember >= 0) { const t = this.remember; spot(TOUCH.s - 40 + 6 * Math.sin(t * 0.05), FOOT + 0.42 - t * 0.012, 13, F.at); F.to.set(midX(TOUCH.s), midY(TOUCH.s) + 1, TOUCH.s); }
    return this.view(pos, quat, F.at, F.to, smoothstep(0, 1, this.gaze), 64, 0);
  }
  /** Part of the way from the player's own view to one from `at` towards `to`, in the realm's axes. */
  private view(pos: V3, quat: THREE.Quaternion, at: V3, to: V3, k: number, fov: number, roll: number) { m4.lookAt(at, to, b0.set(Math.sin(roll), Math.cos(roll), 0)); q4.setFromRotationMatrix(m4); this.toWorld(at, a0); pos.lerp(a0, k); quat.slerp(q4, k); return lerp(64, fov, k); }

  acts(feet: V3): Act[] {
    if (!this.built) return []; const c = this.c, out: Act[] = [], s = feet.z, T = this.tick, on = (at: { s: number; a: number }, h = 0) => spot(at.s, at.a, h, V(), T), A = (key: string, pos: V3, reach: number, label: string, fn: () => void, o: { hold?: number; off?: string | null } = {}) => { if (pos.distanceTo(feet) < reach + 2) out.push({ key, pos, reach, label, do: fn, ...o }); };
    if (c.talk.isOpen || this.show || this.remember >= 0) return out;
    for (const b of this.folk.all) if (Math.abs(b.s - s) < 5) A(`who-${b.seed}`, b.at, 2.4, `Talk to ${b.name}`, () => speak({ c, folk: this.folk, ticks: () => this.ticks(), stage: () => this.stage, went: (k) => this.went(k), school: () => {} }, b));
    for (const v of VEINS) if (Math.abs(v.s - s) < 6 && (v.need === null || c.has(v.need) || true)) { const to = VEINS.filter((q) => q !== v && (q.need === null || c.has(q.need))); A(`vein-${v.id}`, on(v), 2.6, 'Step into the vein', () => this.ride(to), { off: to.length ? null : 'You do not know where it goes yet. Find another one further in' }); }
    A('rib', on(RIB, 0), 3.4, c.has('horn') ? 'Listen at the rib' : 'Read the writing on the rib', () => { if (!c.has('horn')) return c.read(...(PAPERS.rib as unknown as [string, string])); this.voice.sing(0.9, c.has('over')); this.lastSing = 60; if (!c.has('rib')) { c.done('rib'); c.say('Four notes, and it stops', 'There should be another one. It comes from further in.'); } else c.read(...(PAPERS.rib as unknown as [string, string])); }, { hold: c.has('horn') && !c.has('rib') ? 1 : undefined });
    BITERS.forEach((q, i) => { if (c.has(`bite${i}`) || Math.abs(q.s - s) > 8) return; const p = this.pests.biter(i); if (p) A(`bite${i}`, spot(p.s, p.a, 0.2, V(), T), 2.5, 'Pull the tick off', () => this.pests.pull(i), { hold: 1.4 }); });
    A('touch', on(TOUCH), 2.6, c.has('mind') ? 'Put your hand on the light again' : 'Put your hand on the light', () => { this.remember = 0; c.audio.confirm(); }, { hold: 0.8, off: c.has('tam') || c.has('mind') ? null : 'Speak to Tam Arrel at the heart first' });
    if (this.stage === 'choose') PINS.forEach((p, i) => { if (!c.has(`pin${i}`)) A(`pin${i}`, on(p), 2.7, !this.pins() ? 'Turn the first pin' : c.has('draw') ? 'Pull the pin' : 'Loosen the pin', () => (this.pins() || c.has('draw') || c.has('ease') ? this.pin(i) : this.choose(i)), { hold: this.pins() ? 1.6 : 0.4 }); });
    return out;
  }
  private ride(to: readonly (typeof VEINS)[number][]) { const c = this.c; c.talk.open({ name: 'The vein', title: 'wide enough, and going both ways', line: 'It is warm, and it pulls. Where to?', options: [...to.map((v) => ({ label: v.name, pick: () => { c.talk.close(); this.voice.squelch(1); this.voice.beat(1, 1); c.put(spot(v.s + (v.id === 'mouth' ? -4 : 4), v.a, 0.3, V(), this.tick), V(0, 0, v.id === 'mouth' ? -1 : 1), true); this.phi = v.a; c.audio.splash(0.6); } })), { label: 'Stay here', pick: () => c.talk.close() }] }); }
  sights(feet: V3): Sight[] {
    if (!this.built) return []; const c = this.c, out: Sight[] = [], s = feet.z, on = (at: { s: number; a: number }, h: number) => spot(at.s, at.a, h, V(), this.tick), S = (key: string, pos: V3, label: string, far: number, job = false, sub?: string) => { const d = pos.distanceTo(feet); if (d < far && d > 2.5) out.push({ key, pos, label, sub, job, edge: job }); }; if (this.show || this.remember >= 0 || this.held) return out;
    const j = this.job(); for (const b of this.folk.all) if (b.who && Math.abs(b.s - s) < 60) S(`n-${b.who}`, b.at.clone().add(this.up0(b.a, 2.3 * b.size)), b.name, b.sort === 'child' ? 9 : 40, j?.who === b.who); if (j?.at) S('job', on(j.at, 2.6), j.label ?? '', 1500, true);
    if (c.has('horn') && !c.has('lungs') && s > 640 && s < 915) BITERS.forEach((q, i) => { if (!c.has(`bite${i}`)) S(`t${i}`, on(q, 3.4), 'Tick', 150, true); }); if (this.stage === 'choose') PINS.forEach((p, i) => { if (!c.has(`pin${i}`)) S(`p${i}`, on(p, 3.2), 'Pin', 150, true); }); for (const v of VEINS) S(`v-${v.id}`, on(v, 1.6), 'Vein', 30); return out;
  }
  private up0(a: number, h: number) { return V(-Math.cos(a) * h, -Math.sin(a) * h, 0); }
  private job(): { title: string; step: string; who?: string; at?: { s: number; a: number }; label?: string } | null {
    const c = this.c, has = (w: string) => c.has(w), T = this.town;
    if (has('over')) return { title: 'The Long Animal is well', step: 'Look about as long as you like. Your ship is in the mouth. The veins are the quick way.' };
    if (has('out')) return { title: 'Go to the window', step: 'It is behind the eye, past the lantern room. It is going to do something.', at: { s: 1305, a: FOOT }, label: 'The window' };
    if (has('mind')) return { title: 'Decide about the anchor', step: this.pins() ? `${c.has('draw') ? 'Pull' : 'Loosen'} the pins round the heart: ${this.pins()} of 3 done.` : 'Hear the mayor and the doctor at the heart, then go to any of the three pins.', at: this.s > 1110 || this.s < 900 ? { s: HEART, a: FOOT } : undefined, label: 'The heart' };
    if (has('tam')) return { title: 'See what it remembers', step: 'Go on to the lantern room and put your hand on the big light.', at: TOUCH, label: 'Lantern room' };
    if (has('lungs')) return { title: 'Find Tam Arrel', step: 'Follow the cable to the Works at the heart. The white cells feel footsteps, so walk near them.', who: this.s > 930 ? 'tam' : undefined, at: this.s > 930 ? undefined : { s: 968, a: FOOT }, label: 'The Works' };
    if (has('horn') && !has('rib') && this.s < RIB.s + 40) return { title: 'Listen at the marked rib', step: 'Follow the cable from the far gate. It is half way along the gallery.', at: RIB, label: 'Marked rib' };
    if (has('horn')) return { title: 'Clear the ticks off the trees', step: `In the breathing wood, along the cable. ${5 - this.ticks()} of 5 done. Shoot them, or hold E to pull them off.`, at: this.s < 670 ? { s: 690, a: FOOT } : undefined, label: 'The breathing wood' };
    if (has('mayor')) return { title: 'Talk to Dr Ferro', step: 'At the far gate of the town, on the way to the cable.', who: this.s > 290 ? 'ferro' : undefined, at: this.s > 290 ? undefined : { s: T.clinic.s, a: T.clinic.a }, label: 'Dr Ferro' };
    if (has('town')) return { title: 'Talk to the mayor', step: 'Hesper Quill, at the town hall on the right hand side of the street.', who: 'quill' };
    return { title: 'Go in and find the town', step: 'Walk along the tongue towards the lights. The water on both sides is safe to swim.', at: { s: 175, a: FOOT }, label: 'Lights' };
  }
  goal() { if (!this.built) return null; if (this.show) return { title: 'Watch', step: 'Through the window.' }; if (this.remember >= 0) return { title: 'Watch', step: 'What it remembers.' }; return this.job(); }
  readonly quarry: Quarry = { line: (f, d, m) => (this.built ? this.pests.line(f, d, m) : null), near: (a, r, o) => { if (this.built) this.pests.near(a, r, o); }, noise: () => this.loud() };
  /** Guns. It feels that. */
  private loud() { if (!this.built) return; this.pests.noise(); if (this.s > 150 && this.s < 350 && !this.folk.scared) { this.dim = Math.max(this.dim, 0.7); this.c.shake(0.3); this.voice.call(0.4); this.c.shout(new Rng(Math.floor(this.time.value)).pick(['Hesper Quill', 'Oona Tallis', 'Somebody overhead']), 'Not in here! It feels that!'); this.folk.scare(4); } else if (this.s > 150 && this.s < 350) this.folk.scare(4); }
  override dispose() { this.voice.dispose(); this.motes?.dispose(); this.spray?.dispose(); this.memory?.dispose(); this.calf?.dispose(); this.pests?.dispose(); this.folk?.dispose(); this.links?.dispose(); this.out?.heaven.mesh.geometry.dispose(); super.dispose(); }
}
