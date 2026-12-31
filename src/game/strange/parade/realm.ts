import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { hash32, Rng } from '../../../core/rng';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { Legion } from '../../../render/legion';
import { LAMPS } from '../../../render/lit';
import { glowMat, halos, makeAir, officeMat, sees, still, type Lamp, type Works } from '../../../render/strange/office-kit';
import { mark, rays, strutt, type Mood } from '../../../render/strutt';
import { DOMINION } from '../../../universe/civ';
import type { Act, Sight } from '../../field';
import type { Blow, Quarry, Target } from '../../munitions';
import { Heaven, RealmBase, type StrangeCtx } from '../kit';
import { Ground } from '../office/ground';
import { crash, hush, ping, puff, roar, shore, thud, type Hum } from '../office/sound';
import { Stage } from '../office/stage';
import { Lectern } from './boss';
import { BEAMS, beams, COHORTS, fallenHead, fan, ground, INK, props, TIERS } from './build';
import { Him } from './him';
import { CRANK, DESK, DOOR, FAN_R, FANS, GLUE, HALF, HIM, LIFT, POSTS, SIDE, SOUTH, STAGE, STATUE, TALL, WALL } from './plan';
import { LOST, SCRIPTS, SPEECH, WHO, type Who } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
interface Say { label: string; note?: string; off?: string; pick(): void }
interface Body { who: Who; at: V3; turn: number; cast: number; cloth: Rgb; trim: Rgb; pose?: 'sit' }
type End = 'laughed' | 'beaten' | 'killed';
/** One look at it all, for so many seconds: from where, at what, and how wide. `to` is where it drifts to. */
interface Shot { t: number; from: V3; to?: V3; at: V3 | (() => V3); fov: number; go?(): void }

/** Where he speaks. Four thousand to listen, two thousand to cheer, and one to be told about it afterwards. */
export class Parade extends RealmBase {
  readonly door = { pos: DOOR.clone(), face: V(0, 0, -1), reach: 4, label: 'Go back to your ship' };
  override sun = { dir: V(-0.3, 0.85, 0.6).normalize(), color: new THREE.Color(2.1, 1.75, 1.5) }; override eye = 1; override gravity = 9.2;
  readonly air = makeAir(); readonly ground = new Ground(); private live: THREE.MeshStandardMaterial; private fixed: THREE.MeshStandardMaterial; private cloth: THREE.MeshStandardMaterial; private public_: THREE.MeshStandardMaterial;
  readonly lamps: Lamp[] = []; readonly blades: THREE.Group[] = []; private spin = [1, 1]; him!: Him; boss!: Lectern; legion!: Legion; private crowd: Crowd | null = null; private w: Walkers | null = null; private folk: Body[] = []; private talking: Who | null = null;
  private heaven: Heaven; private job: Generator<void> | null; private beamK = { value: 1 }; private lost = { value: 0 }; private hum: Hum | null = null; private bang = 0; private public2: THREE.InstancedMesh[] = [];
  private screen!: THREE.CanvasTexture; private pen!: CanvasRenderingContext2D; private drawn = 0; private mood: Mood = 'proud'; private front = false; private caption = '';
  private line = -1; private next = 2; private heard = 0; private show: { shots: Shot[]; i: number; t: number } | null = null; private homeward: { wait: Float32Array; way: Float32Array; pace: Float32Array } | null = null; private leaving = 0;
  private bigHead = new THREE.Group(); private chinFly: { p: V3; v: V3; spin: number } | null = null; private confetti!: THREE.ShaderMaterial; private drift = 0; private smokes: { m: THREE.Mesh; age: number; size: number }[] = []; private held_ = false; private downed: V3 | null = null; private blood!: THREE.Mesh; private shotAt = 0;
  constructor(readonly c: StrangeCtx) {
    super(c.world, c.def.name); sees(c.world.pipe.depthUniforms); this.glow.setRGB(0.27, 0.215, 0.215); this.air.uHaze.value.setRGB(0.035, 0.012, 0.016); this.air.uThick.value = 0.0009; this.air.uWake.value = 1;
    const wave = (k: string) => `if (abs(vK - 6.0) < 0.5) { float q = ${k}; transformed.z += q * (sin(uT * 1.7 + position.y * 0.42 + position.x * 0.3) + 0.5 * sin(uT * 2.9 + position.y * 0.9)); transformed.x += q * 0.4 * sin(uT * 1.1 + position.y * 0.35); }`, D = c.world.tex.detail, W = c.world.self;
    this.live = this.keep(officeMat(W, D, this.air, { key: 'pl' })); this.fixed = this.keep(officeMat(still(W), D, this.air, { key: 'pf', wave: wave('0.16 * smoothstep(8.0, 12.0, position.y)') })); this.cloth = this.keep(officeMat(W, D, this.air, { key: 'pc', wave: 'float cv = clamp(-position.y / 1.42, 0.0, 1.0); transformed.z += cv * cv * 0.13 * sin(uT * 9.0 + position.y * 7.0 + position.x * 5.0); transformed.x += cv * cv * 0.1 * sin(uT * 6.0 + position.y * 5.0);' }));
    this.public_ = this.keep(officeMat(still(W), D, this.air, { key: 'pp', pars: 'uniform float uWake;', wave: 'float sd = fract(dot(instanceMatrix[3].xz, vec2(12.9898, 7.233)) * 0.37), jp = uWake * abs(sin(uT * (4.4 + sd * 1.4) + sd * 40.0)); transformed.y += jp * 0.22; if (position.y > 1.42) transformed.x += uWake * 0.16 * (position.y - 1.42) * sin(uT * 5.0 + sd * 30.0); if (abs(position.x) > 0.3 && position.y > 1.5 && uWake < 0.5) transformed.y -= (0.5 - uWake) * 2.0 * (position.y - 1.4) * 1.3;' }));
    this.heaven = new Heaven(this, /* glsl */ `
      vec3 q = floor(d * 190.0), f = fract(d * 190.0) - 0.5; float h = fract(sin(dot(q, vec3(12.99, 78.23, 37.72))) * 43758.5453); vec3 c = vec3(0.0022, 0.002, 0.004) + vec3(0.9, 0.95, 1.1) * step(0.991, h) * smoothstep(0.32, 0.0, length(f)) * (0.3 + 3.0 * fract(h * 917.0));
      // Their world, all of it city, all of it lit: somebody has been told to leave the lights on.
      vec3 P = normalize(vec3(-0.62, 0.34, -0.72)); float R = 0.46, b = dot(d, P), s = sqrt(max(0.0, 1.0 - b * b)); if (b > 0.0 && s < R) { vec3 n = normalize((d - P * b) / R + -P * sqrt(max(0.0, 1.0 - s * s / (R * R)))); float day = smoothstep(-0.12, 0.5, dot(n, normalize(vec3(0.75, 0.55, 0.3)))), rim = pow(clamp(s / R, 0.0, 1.0), 9.0);
        vec2 g = vec2(atan(n.x, n.z), n.y) * vec2(22.0, 34.0); vec2 e = abs(fract(g) - 0.5); float ln = smoothstep(0.42, 0.5, max(e.x, e.y)) * (1.0 - smoothstep(0.04, 0.2, max(fwidth(g).x, fwidth(g).y))), sp = fract(sin(dot(floor(g * 5.0), vec2(41.3, 289.1))) * 9731.7); c = vec3(0.012, 0.006, 0.008) + vec3(0.17, 0.12, 0.115) * day * (0.9 + 0.1 * sp) * (1.0 - 0.35 * ln) + (1.0 - day) * (vec3(1.0, 0.32, 0.12) * (ln * 0.22 + step(0.8, sp) * 0.06)) * (1.0 - 0.7 * rim) + vec3(0.6, 0.16, 0.12) * rim * (0.14 + 0.5 * day); }
      float lo = smoothstep(0.16, -0.05, d.y); return c * (1.0 - 0.7 * lo) + vec3(0.05, 0.008, 0.01) * lo * smoothstep(-0.5, 0.0, d.y);`);
    this.job = this.build(); const lamp = new THREE.Object3D(); lamp.updateMatrixWorld = () => this.lampsUp(); this.group.add(lamp);
  }
  get d() { return this.c.audio.desk; }
  has(w: string) { return this.c.has(w); }
  get over(): End | null { return this.has('killed') ? 'killed' : this.has('beaten') ? 'beaten' : this.has('laughed') ? 'laughed' : null; }
  override get ready() { return !this.job; }
  get held() { return this.held_; }
  get sub() { return this.over ? 'Closed until further notice' : 'The Glorious Dominion'; }
  get step() { return 'rock' as const; }

  // ---- Building

  stage() { return new Stage(this.ground); }
  mesh(w: Works, o: { move?: boolean; parent?: THREE.Object3D; mat?: THREE.Material } = {}): THREE.Mesh {
    const own = w instanceof Stage ? w.lamps : []; if (!o.move) this.lamps.push(...own); const m = new THREE.Mesh(this.keep(w.make(o.move ? [] : own)), o.mat ?? (o.move ? this.live : this.fixed)); m.castShadow = true; m.receiveShadow = true; (o.parent ?? this.group).add(m); return m;
  }
  sign(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, o: { px?: number; k?: number; clear?: boolean } = {}): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
    const px = o.px ?? 100, e = document.createElement('canvas'); e.width = Math.round(w * px); e.height = Math.round(h * px); draw(e.getContext('2d')!, e.width, e.height); const t = this.keep(new THREE.CanvasTexture(e)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w, h)), this.keep(new THREE.MeshBasicMaterial({ map: t, transparent: !!o.clear, alphaTest: o.clear ? 0.02 : 0, side: THREE.DoubleSide }))); m.material.color.setScalar(o.k ?? 0.6); this.group.add(m); return m;
  }
  private *build(): Generator<void> {
    const over = this.over, s = this.stage(); yield* ground(s, !!over); props(s, DESK, GLUE, CRANK, LIFT); yield; this.mesh(s); yield;
    // Two electric fans, and what they have cost.
    FANS.forEach((p) => { const y = p.y + FAN_R + 0.8, a = this.stage(); a.ink('brass', [0.14, 0.14, 0.16]).at(p.x, p.y, p.z, () => a.lathe([[2.6, 0], [2.6, 0.4], [0.5, 0.8], [0.4, FAN_R]], 24)); this.ground.drum(p.x, p.y, p.z, 2.6, 3); a.at(p.x, y, p.z, () => { a.ink('brass', [0.55, 0.42, 0.2]); for (const [r, h] of [[FAN_R, -0.7], [FAN_R, 0.7], [FAN_R * 0.7, 1.1], [FAN_R * 0.4, 1.3], [FAN_R * 0.7, -1.1]] as const) a.lathe([[r + 0.09, h - 0.09], [r + 0.12, h], [r + 0.09, h + 0.09], [r - 0.02, h], [r + 0.09, h - 0.09]], 40); for (let k = 0; k < 28; k++) { const q = (k / 28) * 6.2832, c = Math.cos(q), z = Math.sin(q); for (const f of [1, -1]) { a.rod([c * FAN_R, 0.7 * f, z * FAN_R], [c * FAN_R * 0.4, 1.3 * f, z * FAN_R * 0.4], 0.035, 0.035, 4, false); if (f > 0) a.rod([c * FAN_R * 0.4, 1.3, z * FAN_R * 0.4], [0, 1.4, 0], 0.035, 0.035, 4, false); } a.rod([c * FAN_R, -0.7, z * FAN_R], [c * FAN_R, 0.7, z * FAN_R], 0.035, 0.035, 4, false); } }, 0, Math.PI / 2); this.mesh(a);
      const b = this.stage(), g = new THREE.Group(); b.ink('brass', [0.3, 0.012, 0.016]); for (let k = 0; k < 4; k++) b.at(0, 0, 0, () => b.sheet(4, 6, (u, v) => { const r = 0.5 + (v / 6) * (FAN_R - 1), w = (0.24 + 0.5 * Math.sin((v / 6) * 2.4)) * 1.5; return [(u / 4 - 0.5) * 2 * w, r, (u / 4 - 0.5) * 1.1]; }), 0, 0, (k * Math.PI) / 2); b.ink('brass', [0.55, 0.42, 0.2]).ball(0, 0, 0, 0.8, 16); this.mesh(b, { move: true, parent: g }); g.position.set(p.x, y, p.z); this.group.add(g); this.blades.push(g); }); yield;
    const hs = this.stage(); fallenHead(hs, TALL / 2.5); this.mesh(hs, { parent: this.bigHead }); this.group.add(this.bigHead); if (over) this.restHead(); else this.bigHead.position.copy(STATUE).setY(STATUE.y + 1.9 * (TALL / 2.5)); yield;
    this.legion = new Legion(this.world, this.group, over ? { cohorts: [], sentries: [], round: null } : { cohorts: COHORTS, sentries: [-9.5, 9.5].flatMap((x) => [0, 5, 11, 17].map((k) => ({ x: Math.sign(x) * (13 + (k % 2)), y: 0, z: -48 + k * 11, ry: x > 0 ? Math.PI / 2 : -Math.PI / 2 }))), round: null }, new THREE.Vector4(0.035, 0.012, 0.016, 0.0012), [1.5, 1.25, 1.2]); this.list = this.legion.list.map((q) => ({ ...q })); yield;
    if (!over) for (const flag of [false, true]) { // The public.
      const f = this.stage(); fan(f, flag); const spots: [number, number, number, number][] = []; for (let i = 0; i < TIERS.n; i++) for (const q of [-1, 1]) for (let z = TIERS.z0 + 1; z < TIERS.z1 - 1; z += 1.35) { const h = hash32(i, q + 5, Math.round(z * 20)); if (h % 100 < 88 && (h >> 8) % 3 === 0 === flag) spots.push([q * (TIERS.x + (i + 0.45) * TIERS.back), (i + 1) * TIERS.up, z + ((h >> 4) % 10) * 0.05, q]); }
      const m = this.keep(new THREE.InstancedMesh(this.keep(f.make()), this.public_, spots.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(); spots.forEach(([x, y, z, q], i) => { const h = hash32(i, 77); M.compose(this.v.set(x, y, z), Q.setFromAxisAngle(UP, -q * (1.9 + ((h >> 5) % 10) * 0.03)), V(1, 0.9 + (h % 20) * 0.01, 1)); m.setMatrixAt(i, M); const k = (h >> 9) % 5; C.setRGB(...(k < 2 ? [0.3, 0.02, 0.025] : k < 3 ? [0.05, 0.045, 0.05] : k < 4 ? [0.34, 0.3, 0.24] : [0.12, 0.1, 0.1]) as Rgb); m.setColorAt(i, C); }); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); this.public2.push(m); }
    yield;
    this.him = new Him(this, this.cloth); this.him.root.scale.setScalar(1.12); this.group.add(this.him.root); this.boss = new Lectern(this); this.boss.rest(); yield;
    const e = document.createElement('canvas'); e.width = 540; e.height = 390; this.pen = e.getContext('2d')!; this.screen = this.keep(new THREE.CanvasTexture(e)); this.screen.colorSpace = THREE.SRGBColorSpace; const sm = this.keep(new THREE.MeshBasicMaterial({ map: this.screen })); sm.color.setScalar(1.25); for (const q of [-1, 1]) { const m = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(35, 25.3)), sm); m.position.set(q * 37, 32.7, WALL.z + 2.7); this.group.add(m); } this.paint();
    if (!over) { const b = beams([...BEAMS, ...[-1, 1].flatMap((q) => [30, 44, 58].map((x) => ({ x: q * x, y: STAGE.y, z: -116, w: 1.6, tilt: 0.12 })))], 900, this.beamK, this.lost, this.air.uT); this.keep(b.geometry); this.keep(b.material as THREE.Material); this.fx.add(b); }
    const h = halos(this.lamps.filter((l) => !l.dark).map((l) => ({ x: l.x, y: l.y, z: l.z, size: 1.2 + l.r * 0.13, rgb: [l.rgb[0] * 0.02, l.rgb[1] * 0.02, l.rgb[2] * 0.02] as Rgb }))); this.keep(h.geometry); this.keep(h.material); this.fx.add(h); if (!over) this.fires(); this.paper(); yield;
    const pool = this.stage(); pool.ink('paper', [0.07, 0.001, 0.002]).sheet(30, 1, (i, j) => { const a = (i / 30) * 6.2832, q = j ? 0.01 : 0.95 + 0.16 * Math.sin(a * 3) + 0.1 * Math.sin(a * 5 + 1); return [Math.cos(a) * q, 0.012, Math.sin(a) * q]; }, () => false, true); this.blood = this.mesh(pool, { move: true }); this.blood.visible = false;
    if (over) { this.boss.root.visible = over === 'laughed'; this.him.root.visible = over !== 'killed'; this.him.bearing = 'sit'; this.him.wind = 0; this.him.root.position.set(-3, 0.5, -51.1); this.him.chin.visible = over !== 'laughed'; this.him.cap.visible = false; this.spin = [0, 0]; this.air.uWake.value = 0;
      const f = this.stage(); f.at(-1.9, 1, -50.6, () => { f.ink('brass', [0.5, 0.4, 0.2]).lathe([[0.1, 0], [0.1, 0.02], [0.015, 0.04], [0.015, 0.2]], 14); f.at(0, 0.32, 0, () => { f.lathe([[0.14, -0.02], [0.15, 0], [0.14, 0.02]], 18); f.ink('brass', [0.3, 0.012, 0.016]).ball(0, 0, 0, 0.04, 8); for (let i = 0; i < 3; i++) f.box(Math.cos(i * 2.1) * 0.06, -0.005, Math.sin(i * 2.1) * 0.06, 0.09, 0.01, 0.05); }, -1.2, 1.57); }); if (over !== 'killed') this.mesh(f); }
    this.folk = over ? [{ who: 'pim', at: V(5, 0, -40), turn: 0.3, cast: 3, cloth: [0.12, 0.1, 0.08], trim: [0.5, 0.36, 0.14] }, { who: 'dotty', at: V(-7.5, 0, -44), turn: 0.2, cast: 0, cloth: [0.1, 0.13, 0.2], trim: [0.5, 0.42, 0.3] }]
      : [{ who: 'dotty', at: POSTS.dotty.clone(), turn: -0.8, cast: 0, cloth: [0.3, 0.02, 0.025], trim: [0.02, 0.02, 0.022] }, { who: 'plumb', at: POSTS.plumb.clone(), turn: 1.57, cast: 6, cloth: [0.03, 0.03, 0.035], trim: [0.35, 0.02, 0.02] }, { who: 'pim', at: POSTS.pim.clone(), turn: 0.4, cast: 3, cloth: [0.12, 0.1, 0.08], trim: [0.5, 0.36, 0.14] }];
  }
  private list: { x: number; y: number; z: number; ry: number }[] = [];
  private restHead() { this.bigHead.position.set(56, 11.5, 34); this.bigHead.rotation.set(-0.5, -1.05, 1.25); this.ground.drum(56, 0, 34, 15, 20); }
  /** Fires in dishes, each other mast. */
  private fires() {
    const at: number[] = []; for (let i = 1; i < 9; i += 2) for (const q of [-1, 1]) at.push(q * 15, 3.2, -40 + i * 20.5, 2.6); for (const q of [-1, 1]) at.push(q * 24, 15.2, -52, 5); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = at.length / 4; g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); this.keep(g);
    const m = new THREE.Mesh(g, this.keep(glowMat({ uT: this.air.uT, uDet: { value: this.world.tex.detail } }, 'attribute vec4 aB; varying vec3 vQ;', 'vec4 v = modelViewMatrix * vec4(aB.xyz, 1.0); vec3 u = normalize(mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0)); v.xyz += u * position.y * aB.w * 1.7 + vec3(position.x * aB.w * 0.6, 0.0, 0.0); vQ = vec3(position.xy, aB.x * 0.37 + aB.z * 0.21); gl_Position = projectionMatrix * v;', 'varying vec3 vQ; uniform float uT; uniform sampler2D uDet;', 'float n = texture2D(uDet, vec2(vQ.x * 0.16 + vQ.z, vQ.y * 0.22 - uT * 0.55)).r, w = 1.0 - vQ.y, e = smoothstep(0.0, 0.45, w * (0.9 - abs(vQ.x) * (1.0 + vQ.y)) + (n - 0.55) * 1.1) * smoothstep(0.0, 0.08, vQ.y); gl_FragColor = vec4(mix(vec3(1.6, 0.25, 0.03), vec3(3.4, 1.9, 0.7), e * w) * e, 1.0);'))); m.frustumCulled = false; m.renderOrder = 5; this.fx.add(m);
    const s = this.stage(); for (let i = 0; i < at.length; i += 4) s.ink('brass', [0.2, 0.15, 0.08]).at(at[i]!, at[i + 1]! - 0.75, at[i + 2]!, () => s.lathe([[0.3, -1], [0.3, 0], [at[i + 3]! * 0.42, 0.75], [at[i + 3]! * 0.38, 0.75], [0.1, 0.2]], 18)); this.mesh(s);
  }
  /** Paper, coming down. Nobody has ever seen it stop. */
  private paper() {
    const n = this.over ? 260 : 1500, r = new Rng(0xc0f), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = r.next(); const g = this.keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.09, -0.05, 0, 0.09, -0.05, 0, 0.09, 0.05, 0, -0.09, 0.05, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.confetti = this.keep(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: this.air.uT, uDrift: { value: 0 }, uHaze: this.air.uHaze }, vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec4 aS; uniform float uT, uDrift; varying vec3 vC; void main() { float a = uT * (2.0 + aS.w * 4.0) + aS.x * 60.0, b = uT * (1.5 + aS.z * 3.0); vec3 p = position; p.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.yz; p.xz = mat2(cos(b), -sin(b), sin(b), cos(b)) * p.xz; vec3 o = vec3(mod(aS.x * 60.0 + 0.8 * sin(uT + aS.z * 20.0), 60.0) - 30.0, mod(aS.y * 26.0 - uT * (0.7 + aS.w * 0.6), 26.0), mod(aS.z * 210.0 + uDrift * (0.7 + 0.6 * aS.w), 210.0) - 60.0); vC = aS.w < 0.45 ? vec3(0.5, 0.02, 0.03) : aS.w < 0.85 ? vec3(0.62, 0.55, 0.42) : vec3(0.03); vC *= 0.35 + 0.65 * abs(cos(a)); gl_Position = projectionMatrix * modelViewMatrix * vec4(o + p, 1.0);\n#include <logdepthbuf_vertex>\n}`, fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 vC; void main() {\n#include <logdepthbuf_fragment>\n gl_FragColor = vec4(vC * 0.6, 1.0); }' })); const m = new THREE.Mesh(g, this.confetti); m.frustumCulled = false; this.group.add(m);
  }
  smoke(at: V3, size: number) { const g = this.keep(new THREE.PlaneGeometry(2, 2)), m = new THREE.Mesh(g, this.keep(glowMat({ uK: { value: 1 }, uDet: { value: this.world.tex.detail } }, 'varying vec2 vQ;', 'vQ = position.xy; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * v;', 'varying vec2 vQ; uniform float uK; uniform sampler2D uDet;', 'float r = length(vQ), n = texture2D(uDet, vQ * 0.3 + uK * 0.3).r, e = max(0.0, 1.0 - r - (1.0 - uK) * 0.4 + (n - 0.5) * 0.9 * (1.2 - uK)); e *= smoothstep(1.0, 0.7, r); gl_FragColor = vec4(mix(vec3(1.2, 0.3, 0.06), vec3(5.0, 3.0, 1.2), uK) * e * uK * uK, 1.0);'))); m.position.copy(at); m.frustumCulled = false; m.renderOrder = 7; this.fx.add(m); this.smokes.push({ m, age: 0, size }); }

  // ---- What is on the screens

  private paint() {
    const g = this.pen, w = 540, h = 390, o = this.over, t = this.c.time; g.save();
    if (o) { g.fillStyle = '#e9dfc8'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1416'; g.textAlign = 'center'; g.font = '700 58px "Barlow Semi Condensed", "Arial Narrow", sans-serif'; g.fillText('THAT IS ALL', w / 2, 185); g.font = '500 30px "Barlow Semi Condensed", "Arial Narrow", sans-serif'; g.fillText('Please go home. Take your litter.', w / 2, 240); }
    else { rays(g, w, h, 270, 190 + 8 * Math.sin(t), '#7d0d18', '#96141f'); const wind = clamp(this.him?.wind ?? 0.4, 0, 1), bob = Math.sin(t * 6) * (this.him?.talking > 0 ? 5 : 1.5); strutt(g, this.front ? 118 : 96, 34 + bob, 3.05, undefined, this.front ? 'front' : 'profile', this.mood, wind);
      g.fillStyle = 'rgba(12,8,10,0.86)'; g.fillRect(0, h - 74, w, 74); mark(g, 42, h - 37, 28, '#f1ece0', '#141216'); g.fillStyle = '#f1ece0'; g.textAlign = 'left'; const words = this.caption.split(' '), rows = ['']; g.font = '600 22px "Barlow Semi Condensed", "Arial Narrow", sans-serif'; for (const q of words) { const n = `${rows[rows.length - 1]} ${q}`; if (g.measureText(n).width > w - 110) rows.push(q); else rows[rows.length - 1] = n; } const show = rows.length > 2 ? rows.slice(Math.min(rows.length - 2, Math.floor(this.capAge / 3.2)), Math.min(rows.length - 2, Math.floor(this.capAge / 3.2)) + 2) : rows; show.forEach((q, i) => g.fillText(q.trim(), 84, h - 43 + i * 27)); }
    g.restore(); this.screen.needsUpdate = true;
  }
  private capAge = 0;
  private speak(mood: Mood, line: string, aloud = true) { this.mood = mood; this.front = !this.front; this.caption = line; this.capAge = 0; this.him.talking = 1.2 + line.length * 0.055; this.him.bearing = mood === 'lost' ? 'lost' : 'speak'; if (aloud) this.shout('strutt', line); for (let i = 0; i < Math.min(16, line.length / 7); i++) ping(this.d, 130 + Math.random() * 90, 0.03, 0.12, 'sawtooth', i * 0.2, 1); }
  shout(who: Who, line: string) { this.c.shout(WHO[who].name, line); }
  private cheer(k: number) { puff(this.d, 700, 0.6 * k, 2.4, 0, 'bandpass', 1200); puff(this.d, 1500, 0.3 * k, 2, 0.1, 'bandpass', 900); for (let i = 0; i < 6; i++) ping(this.d, 300 + Math.random() * 300, 0.02 * k, 0.8, 'sawtooth', Math.random() * 0.6, 1); }
  /** Two thousand people finding something funny. */
  private laugh(n: number) { for (let i = 0; i < n; i++) { const hz = 160 + Math.random() * 320, at = Math.random() * 2.4; for (let j = 0; j < 5; j++) ping(this.d, hz * (1 - j * 0.05), 0.035, 0.1, 'sawtooth', at + j * 0.17, 1); } if (n > 3) puff(this.d, 900, 0.6, 3, 0.2, 'bandpass', 1300); }

  // ---- Talking

  say(who: Who, line: string, options: Say[] = [], end: string | null = 'I should go') { const W = WHO[who]; this.talking = who; if (who === 'strutt') this.him.talking = 1 + line.length * 0.04; this.c.talk.open({ name: W.name, title: W.title, css: W.css, line, options: [...options, ...(end ? [{ label: end, pick: () => this.c.talk.close() }] : [])] }); }
  private shut() { this.c.talk.close(); }
  private get jobs() { return ['script', 'fans', 'chin'].filter((w) => this.has(w)).length; }
  private get inside() { return this.has('pass') || this.c.member(); }
  private chat(who: Who) {
    const o = this.over; if (o) return this.after(who, o);
    if (who === 'dotty') { if (this.has('pass')) return this.say('dotty', 'He looked at my row again today. That is four times this year. I have it all written down.', [{ label: 'What happens if he falls?', pick: () => this.say('dotty', 'Falls? Off what? He is only standing on a box. We all know it is a box. We just think it is a very good box.') }]);
      return this.say('dotty', 'First time? You will want to stand on the left. The right is for people he has already noticed. I am Dotty. I run the fan club. I have been here since the opening speech.', [{ label: 'When was the opening speech?', pick: () => this.say('dotty', 'It is this one. He has not finished it. Eleven years! People have been born during it. Straight, most of them.', [{ label: 'How do I get closer to him?', pick: () => this.pass() }]) }, { label: 'How do I get closer to him?', pick: () => this.pass() }]); }
    if (who === 'plumb') { if (this.inside) return this.say('plumb', this.has('let') ? 'Still on the list. In you go.' : this.c.member() && !this.has('pass') ? 'StrictlyFans member? Then you are paid up to look at him from behind. In you go. Do not touch the chins.' : 'Fan club lanyard. That is Dotty’s own lanyard. She must like you. In you go, and do not touch the chins.', [{ label: 'Chins?', pick: () => { this.c.done('let'); this.say('plumb', 'I did not say chins. I said nothing. I have been standing here for six years, saying nothing.'); } }, { label: 'Go in', pick: () => { this.c.done('let'); this.shut(); } }], null);
      return this.say('plumb', 'Stage door. Members only. That means people who pay for his page, or somebody from the fan club with a lanyard.', [{ label: 'Can I not just look?', pick: () => this.say('plumb', 'You are looking. Everybody is looking. That is the entire economy.') }]); }
    if (who === 'pim') { const n = this.jobs; if (n === 3) return this.say('pim', 'Script, fans, glue. That is all three. I have wanted to do this since the second hour. Shall I give him his cue?', [{ label: 'Give him his cue', pick: () => { this.shut(); this.laughs(); } }], 'Not yet');
      if (this.has('pim')) return this.say('pim', `${n ? `That is ${n} of three.` : 'Nothing done yet.'} ${[!this.has('script') && 'The words are on the desk.', !this.has('fans') && 'The box with the dial works the fans.', !this.has('chin') && 'The glue is by the chins.'].filter(Boolean).join(' ')} Then come and see me.`);
      return this.say('pim', 'You are not from here. You are slouching. It is lovely to see. I am Pim. I turn the pages, I run the fans, and I glue on the chin.', [{ label: 'It is not his chin?', pick: () => this.say('pim', 'It has never been his chin. He had a perfectly good small one. We get through two a week, with the heat. There are four thousand soldiers out there who shave their heads for that chin.', [{ label: 'What would they do if they saw?', pick: () => this.plot() }], null) }, { label: 'Could somebody stop him?', pick: () => this.plot() }]); }
    // Himself.
    this.shotAt = 0; const j = this.has('joined'); this.him.bearing = 'proud'; this.say('strutt', j ? 'You again! Straighter than last time. Have you come to stand beside me, or merely near me?' : 'Who let this up here? You are standing at an ANGLE. Speak! Quickly! There are four thousand people waiting for me to turn my head.', [
      ...(j ? [] : [{ label: 'Stand beside him and raise your chin', note: 'You join the Dominion’s good books, and he pays you 2,000 credits.', pick: () => this.join() }]),
      { label: 'Tell him he is ridiculous', note: 'This will start a fight.', pick: () => { this.shut(); this.fight(); } }], 'Back away');
  }
  private pass() { this.say('dotty', 'Closer? Well, you could pay for his page like everybody else. Or you could borrow my lanyard. It opens the stage door, round the right-hand side. I do not use it. I went in once. I saw something I did not care for.', [{ label: 'What did you see?', pick: () => { this.take(); this.say('dotty', 'A small table. With chins on it. Do not tell anybody. Take the lanyard, dear.'); } }, { label: 'Take the lanyard', pick: () => { this.take(); this.shut(); } }], null); }
  private take() { this.c.done('pass'); this.c.announce('Dotty’s lanyard', 'It opens the stage door, to the right of the steps', 5); }
  private plot() { this.c.done('pim'); this.say('pim', 'You could shoot him. Then he would be a statue for ever, and somebody else would buy the chin. But nobody has ever laughed at him. Not once. I do not think it would stop.', [{ label: 'What do we do?', pick: () => this.say('pim', 'He reads whatever is on the desk. The dial on that box turns up the fans. And the glue by the chins could be something other than glue. Do all three, tell me, and I will give him his cue.', [], 'Leave it to me') }], null); }
  private join() {
    this.c.done('joined'); this.c.deals.earn(2000); this.c.deals.regard(DOMINION, 25); this.cheer(1.4); this.c.shake(0.15);
    this.say('strutt', 'Up! Higher! There! Look at that! It is not a good chin, but it is TRYING! Pay this person. Not in front of everybody.', [{ label: 'Chins up', note: '+2,000 credits', pick: () => this.shut() }], null); this.c.audio.discover();
  }
  private after(who: Who, o: End) {
    if (who === 'pim') return this.say('pim', o === 'laughed' ? 'Eleven years of paper to sweep up. Best day of my life. Some of them are still laughing. There was a general who had to be carried out.' : o === 'beaten' ? 'Well, you beat him, and you let him sit down after. I would not have thought of that second part. Mind the lectern, it still twitches.' : 'So that is that. They have already started on a statue. I told them we have a head going spare.', [{ label: 'What will the Dominion do now?', pick: () => this.say('pim', 'Shrink. Half the fleet has gone home to see its mother. Give it time and you will be able to watch it on the war map.') }]);
    if (who === 'dotty') return this.say('dotty', o === 'laughed' ? 'I laughed first, you know. It just came out. I had been holding it since the second year.' : o === 'beaten' ? 'I asked him for his autograph and he asked me for a glass of water. He is quite ordinary close to. I felt such a fool, and then I felt a great deal better.' : 'I do not know what to do with my arms. I have had them up for eleven years.', [{ label: 'What will you do?', pick: () => this.say('dotty', 'The club has voted to become a soup kitchen. We already had the queue.') }]);
    this.say('strutt', o === 'laughed' ? 'You need not look at me. It is only a chin. This one, I mean. This small one. It is mine.' : 'Have you come to gloat? Everybody does it from the left. The left was always my worse side.', [{ label: 'What will you do now?', pick: () => this.say('strutt', 'I used to sell blinds. I was good at it. You would be surprised how many windows are not straight.') }, { label: 'Is the little fan helping?', pick: () => this.say('strutt', 'It is on low. I asked for low. It is really very nice, on low.') }]);
  }

  // ---- The three things

  private pages(i = 0) {
    this.talking = null; const S = SCRIPTS[i]!; this.c.talk.open({ name: 'The Paramount’s speech', title: 'What he will read out next', css: '#7be0a0', line: 'He reads whatever is on this desk, and has never once looked at it first. What should he say?', options: [...SCRIPTS.map((s) => ({ label: s.label, note: s.note, pick: () => { this.c.done('script'); for (const q of SCRIPTS) this.c.undo(`s-${q.id}`); this.c.done(`s-${s.id}`); this.shut(); puff(this.d, 4000, 0.2, 0.2); this.did('The speech is changed'); } })), { label: 'Leave it as it is', pick: () => this.shut() }] }); void S;
  }
  private did(what: string) { const n = this.jobs; this.c.audio.discover(); this.c.say(what, n === 3 ? 'That is all three. Tell Pim to give him his cue.' : `${n} of 3 done.`); }

  // ---- Endings

  private fight() {
    if (this.boss.state !== 'still' || this.over || this.show) return; if (!this.c.armed.kit.owned.length) { this.c.armed.kit.give('sidearm'); this.c.say('You picked up a pistol', 'Somebody in the front row dropped it. Press Q to draw it.'); }
    this.boss.start(); this.him.bearing = 'speak'; this.mood = 'cross'; this.shout('strutt', 'RIDICULOUS? Nobody move! A parade does NOT move! I shall do this one MYSELF!'); this.caption = 'NOBODY MOVE'; this.capAge = 0; if (this.c.feet && this.c.feet.y > 4) this.c.put(V(5, 0, 6), V(-0.1, 0.1, -1), true);
  }
  /** Down he comes. What happens next is up to whoever is still standing. */
  felled(at: V3, yaw: number) { const f = V(Math.sin(yaw), 0, Math.cos(yaw)); this.downed = at.clone().addScaledVector(f, 4.6).setY(0); this.him.bearing = 'sit'; this.him.wind = 0; this.him.root.position.copy(this.downed); this.him.root.rotation.y = yaw; this.him.cap.visible = false; this.mood = 'lost'; this.air.uWake.value = 0.1; this.c.announce('He is beaten', 'Go to him, and decide', 5); this.shout('strutt', 'Wait. Wait! I had a whole other page!'); }
  private mercy() { this.say('strutt', 'You may stop now. I am sitting down. I never sit down. They told me people would see it was a small chair.', [{ label: 'Let him go', note: 'He lives, and the Dominion begins to come apart.', pick: () => { this.shut(); this.end('beaten'); } }, { label: 'Kill him', note: 'The Dominion begins to come apart, and some will remember him kindly.', pick: () => { this.shut(); this.kill(); } }], 'Give me a moment'); }
  private kill() { if (!this.downed || this.over) return; this.him.bearing = 'dead'; this.blood.position.copy(this.downed).setY(0.02); this.blood.position.x -= 0.4; this.blood.scale.setScalar(0.2); this.blood.visible = true; thud(this.d, 1); this.end('killed'); }
  private end(e: End) {
    if (this.over) return; this.c.done(e); this.c.done('over'); this.c.deals.regard(DOMINION, e === 'killed' ? -40 : e === 'beaten' ? -15 : 5); this.c.audio.discover();
    this.c.announce(e === 'laughed' ? 'Nobody will ever take him seriously again' : e === 'beaten' ? 'You let the Paramount go' : 'The Paramount is dead', 'The Dominion will lose ground from now on', 7); this.dismiss(); this.mood = 'lost';
  }
  /** Four thousand people are told, by nobody, that they can go. */
  private dismiss() { const n = this.list.length; this.legion.stroll = new Float32Array(n); this.homeward = { wait: new Float32Array(n), way: new Float32Array(n), pace: new Float32Array(n) }; const r = new Rng(0x90e5); for (let i = 0; i < n; i++) { this.homeward.wait[i] = r.range(0, 16) * r.next(); this.homeward.way[i] = r.range(-0.5, 0.5); this.homeward.pace[i] = r.range(0.9, 2.1); } this.leaving = 0; }
  private go(dt: number) {
    const H = this.homeward; if (!H) return; const L = this.legion.list, S = this.legion.stroll!; this.leaving += dt;
    for (let i = 0; i < L.length; i++) { const p = L[i]!; if (p.y < -5) { S[i] = 0; continue; } if (H.wait[i]! > this.leaving) { S[i] = 0; continue; } const gate = p.z > SOUTH - 26, tx = gate ? 0 : p.x * 0.72 + H.way[i]! * 16, tz = gate ? SOUTH + 8 : SOUTH - 14, want = Math.atan2(-(tx - p.x), -(tz - p.z)) + Math.sin(this.leaving * 0.5 + i) * 0.35, turn = Math.atan2(Math.sin(want - p.ry), Math.cos(want - p.ry)); p.ry += turn * damp(1.6, dt); const v = (S[i] = H.pace[i]! * smoothstep(2.4, 0.4, Math.abs(turn))); p.x -= Math.sin(p.ry) * v * dt; p.z -= Math.cos(p.ry) * v * dt; if (p.z > SOUTH - 3) p.y = -60; }
  }
  /** The one that matters: he is allowed to finish. */
  private laughs() {
    const S = SCRIPTS.find((s) => this.has(`s-${s.id}`)) ?? SCRIPTS[0]!, h = () => this.him.at(V(), 1.75), f = HIM; this.c.dark(); this.held_ = true; this.him.wind = 0.4; this.boss.rest(); this.him.root.rotation.y = 0; const P = (x: number, y: number, z: number) => V(f.x + x, f.y + y, f.z + z);
    this.show = { i: -1, t: 0, shots: [
      { t: 4.5, from: V(0, 3, 40), to: V(0, 4, 22), at: V(0, 20, -90), fov: 58, go: () => { this.speak('proud', 'Citizens! Legions! Today I shall say the greatest thing that I have ever said!'); this.cheer(1.2); } },
      { t: 6, from: P(2.6, 1.5, 4.6), to: P(1.9, 1.6, 3.8), at: h, fov: 38, go: () => this.speak('proud', S.lines[0]!) },
      { t: 3.2, from: V(-29, 1.75, -2), to: V(-28, 1.75, -3), at: V(-34, 1.7, -30), fov: 34, go: () => { this.air.uWake.value = 0.5; } },
      { t: 6.5, from: P(-2.4, 1.7, 3.6), to: P(-1.7, 1.8, 3), at: h, fov: 36, go: () => this.speak('tender', S.lines[1]!) },
      { t: 4.6, from: P(5.5, 0.8, 7), to: P(6.5, 1.4, 8.5), at: () => P(0, 2, 0), fov: 50, go: () => { this.fansUp = true; puff(this.d, 420, 1, 4.4, 0, 'bandpass', 1100); this.c.shake(0.3); this.speak('cross', 'Who has... Pim! PIM! The FANS! I cannot see! Who turned off the PEOPLE?'); } },
      { t: 3.4, from: P(1.5, 1.5, 2.6), to: P(1.3, 1.5, 2.2), at: h, fov: 30, go: () => { this.fansUp = false; this.him.wind = 0.1; this.speak('cross', 'There! Now! As I was s...', false); this.shout('strutt', 'There! Now! As I was s...'); this.dropChin = 1.6; } },
      { t: 4.4, from: V(6.5, 9, -62), to: V(3.4, 1.5, -44), at: () => this.chinFly?.p.clone() ?? h(), fov: 40, go: () => { this.air.uWake.value = 0; } },
      { t: 4, from: V(0, 30, 44), to: V(0, 33, 52), at: V(0, 6, -60), fov: 60, go: () => { this.speak('lost', '...', false); } },
      { t: 3.2, from: V(9, 1.7, 135.9), to: V(9.3, 1.68, 135.6), at: V(11, 1.55, 134), fov: 32, go: () => { this.laugh(1); this.shout('dotty', 'Ha.'); } },
      { t: 5, from: V(-60, 9, 66), to: V(-50, 11, 50), at: V(-90, 5, 20), fov: 55, go: () => { this.laugh(16); this.air.uWake.value = 1.25; this.shout('dotty', 'Ha! Ha ha! Oh! Oh dear! It is so SMALL!'); } },
      { t: 5, from: P(1.4, 1.4, 2.7), to: P(1.1, 1.5, 2.3), at: h, fov: 34, go: () => { this.laugh(12); this.speak('lost', LOST[1]!); } },
      { t: 7, from: V(26, 26, 58), to: V(8, 40, 96), at: V(0, 34, -110), fov: 62, go: () => { this.laugh(16); this.dismiss(); this.headOff = 0.01; } },
    ] };
  }
  private fansUp = false; private dropChin = 0; private headOff = 0;
  private finished() { this.show = null; this.held_ = false; this.fansUp = false; this.lost.value = 1; this.him.chin.visible = false; this.him.root.position.copy(HIM); this.c.put(V(0, 0, -34), V(0, 0.25, -1), true); this.end('laughed'); }
  /** On to the next thing to look at. */
  private play(dt: number) {
    const S = this.show!; S.t += dt; if (S.i < 0 || S.t >= S.shots[S.i]!.t) { S.i++; S.t = 0; const n = S.shots[S.i]; if (!n) return this.finished(); n.go?.(); }
    if (S.i > 0 && this.c.input.pressed('Space')) { if (!this.homeward) this.headOff = 0.01; if (this.dropChin > 0 || !this.chinFly) this.chinFly = { p: V(1, 1, -48), v: V(), spin: 0 }; this.finished(); }
  }

  // ---- Every frame

  private v = V();
  override update(dt: number, c: StrangeCtx) {
    this.air.uT.value = c.time % 3600; if (this.job) { const t = performance.now(); while (this.job && performance.now() - t < 14) if (this.job.next().done) this.job = null; if (this.job) return; }
    const f = c.feet, over = this.over, B = this.boss, hm = this.him; this.heaven.follow(this, c.cam, c.time); if (!f || !c.walker) return; this.capAge += dt; this.shotAt = Math.max(0, this.shotAt - dt);
    if (!c.talk.isOpen) { this.talking = null; if (hm.bearing === 'proud') hm.bearing = 'speak'; }
    if (this.show) this.play(dt); B.update(dt, f);
    // Himself: at his place, or behind it wherever it has gone.
    if (B.on) { B.seat(hm.root.position); hm.root.rotation.y = B.facing; hm.root.visible = true; } else if (!over && B.state === 'still') { hm.root.position.copy(HIM); const look = this.talking === 'strutt' ? Math.atan2(f.x - HIM.x, f.z - HIM.z) : 0; hm.root.rotation.y += (look - hm.root.rotation.y) * damp(4, dt); }
    if (!over && !B.on && !this.show && !this.downed) { // On and on.
      const near = Math.abs(f.x) < 110 && f.y < 30; if ((this.next -= dt) < 0 && !c.talk.isOpen) { this.line = (this.line + 1) % SPEECH.length; const [m, l] = SPEECH[this.line]!; this.next = 6 + l.length * 0.07; this.speak(m, l, near && this.heard < SPEECH.length); this.heard++; this.claps = l.length * 0.055 + 1.4; }
      hm.wind += (0.4 + 0.2 * Math.sin(c.time * 0.4) - hm.wind) * damp(1, dt);
    }
    if (this.claps > 0 && (this.claps -= dt) <= 0) this.cheer(0.9);
    if (B.on) hm.wind = B.shielded ? 0.75 : 0.25; if (this.show) hm.wind += ((this.fansUp ? 1.4 : 0.15) - hm.wind) * damp(4, dt); hm.update(dt);
    this.blades.forEach((g, i) => { const want = over && !this.show ? 0 : B.state !== 'still' && B.fans[i]! <= 0 ? 0 : this.fansUp ? 26 : B.on ? 17 : 8; this.spin[i]! += (want - this.spin[i]!) * damp(want ? 2 : 0.7, dt); g.rotation.z += this.spin[i]! * dt; if (B.state !== 'still' && B.fans[i]! <= 0) g.rotation.x += (0.35 - g.rotation.x) * damp(3, dt); });
    this.drift += dt * (this.fansUp ? 22 : B.on && B.shielded ? 7 : 1.4); this.confetti.uniforms.uDrift!.value = this.drift % 2100;
    const cheer = over && !this.show ? 0 : B.on ? 0.45 : this.show ? this.air.uWake.value : hm.talking > 0 ? 0.35 : 1; if (!this.show) this.air.uWake.value += (cheer - this.air.uWake.value) * damp(2, dt); if (this.homeward) { this.lost.value += (1 - this.lost.value) * damp(0.5, dt); this.beamK.value += (0.25 - this.beamK.value) * damp(0.12, dt); }
    // The chin, on its way down.
    if (this.dropChin > 0 && (this.dropChin -= dt) <= 0) { hm.chin.visible = false; const s = this.chinMesh(); this.chinFly = { p: hm.at(V(), 1.72).add(V(0, 0, 0.3)), v: V(0.3, 1.6, 3.4), spin: 0 }; s.visible = true; ping(this.d, 520, 0.2, 0.2, 'sine'); }
    const C = this.chinFly; if (C && this.chinM) { C.v.y -= 9.2 * dt; C.p.addScaledVector(C.v, dt); const g = this.ground.floor(this.v.copy(C.p).setY(C.p.y + 0.4), 0) + 0.12; if (C.p.y < g && C.v.y < 0) { C.p.y = g; if (C.v.y < -0.8) ping(this.d, 300 + Math.random() * 200, 0.12, 0.12, 'sine'); C.v.y *= -0.55; const more = C.p.z < -49; C.v.z = more ? Math.max(C.v.z * 0.95, 3) : C.v.z * 0.6; C.v.x *= 0.7; } C.spin += C.v.length() * dt * 2; this.chinM.position.copy(C.p); this.chinM.rotation.set(C.spin, C.spin * 0.3, 0); }
    // And his head, all nine metres of it.
    if (this.headOff > 0) { this.headOff += dt; const t = this.headOff, k = TALL / 2.5; if (t < 2) this.bigHead.rotation.x = 0.3 * smoothstep(0, 2, t); else { const u = t - 2; this.bigHead.rotation.x = 0.3 + u * 0.9; this.bigHead.position.set(STATUE.x, Math.max(8, STATUE.y + 1.9 * k - 6 * u * u), STATUE.z + 6 + u * 5); if (this.bigHead.position.y <= 8) { this.headOff = 0; this.bigHead.visible = false; crash(this.d, 0.6); thud(this.d, 1.6); roar(this.d, 1.4); c.shake(1.2); this.smoke(V(0, 40, WALL.z - 4), 40); } } }
    if (this.blood.visible) this.blood.scale.setScalar(Math.min(1, this.blood.scale.x + dt * 0.12));
    this.smokes = this.smokes.filter((s) => { s.age += dt / 2.2; const u = (s.m.material as THREE.ShaderMaterial).uniforms.uK!; u.value = Math.max(0, 1 - s.age); s.m.scale.setScalar(s.size * (0.3 + 0.7 * Math.sqrt(Math.min(1, s.age * 2)))); if (s.age < 1) return true; this.fx.remove(s.m); return false; });
    this.go(dt); this.legion.update(c.time, this.toLocal(c.cam, this.v)); this.people(dt, f); if ((this.drawn -= dt) < 0) { this.drawn = over ? 9 : 0.09; if (Math.abs(f.z) < 200) this.paint(); }
    const D = this.d; if (D && !this.hum) this.hum = shore(D); this.hum?.level(over && !this.show ? 0.08 : 0.25 + 0.35 * this.air.uWake.value); if (!over && !this.show && (this.bang -= dt) < 0) { this.bang = B.on ? 0.42 : 0.62; ping(D, 52, 0.2, 0.3, 'sine', 0, 0.8); if (B.on) puff(D, 2200, 0.05, 0.05, 0.21); }
  }
  /** Seconds until they are allowed to clap. */ claps = 0;
  private chinM: THREE.Mesh | null = null;
  private chinMesh() { if (this.chinM) return this.chinM; const s = this.stage(); s.ink('plaster', [0.62, 0.37, 0.25]).ball(0, 0, 0, 0.13, 16, 0.85); s.ball(0, 0, -0.1, 0.11, 14, 0.9); s.ink('plaster', INK).box(0, -0.02, 0.128, 0.01, 0.05, 0.006); this.chinM = this.mesh(s, { move: true }); this.chinM.scale.setScalar(1.5); return this.chinM; }

  private people(dt: number, f: V3) {
    const n = this.folk.length; if (!this.crowd) { this.crowd = new Crowd(this.world, this.world.self, this.group, n, 6, 30); this.crowd.ambient.setRGB(0.24, 0.18, 0.165); const w = this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT), tumble: new Float32Array(n * 5), gaze: new Float32Array(n * 2) } as Walkers; this.folk.forEach((b, i) => { w.up.set([0, 1, 0], i * 3); w.dir.set([Math.sin(b.turn), 0, Math.cos(b.turn)], i * 3); w.seed[i] = hash32(0x9a7a, i, b.who.length); w.cast![i] = b.cast; w.uniform!.set(b.cloth, i * 3); w.trim!.set(b.trim, i * 3); }); }
    const w = this.w!; this.folk.forEach((b, i) => { const o = i * 3, near = b.at.distanceTo(f) < 7, want = near ? Math.atan2(f.x - b.at.x, f.z - b.at.z) : b.turn, k = damp(3, dt), x = w.dir[o]! + (Math.sin(want) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(want) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1; w.dir[o] = x / l; w.dir[o + 2] = z / l; w.pos.set([b.at.x, b.at.y, b.at.z], o); const A = w.act!, s = i * ACT; A.fill(0, s, s + ACT); if (this.talking === b.who) { const t = this.c.time; A[s] = 0.24 + 0.05 * Math.sin(t * 2.6); A[s + 1] = 1.12 + 0.07 * Math.sin(t * 3.7); A[s + 2] = -0.34; A[s + 3] = 0.8; A[s + 9] = 0.05; } });
    this.crowd.update(dt, this.c.time, w, this.toLocal(this.c.cam, this.v));
  }

  // ---- What can be done and what is written over it

  acts(f: V3): Act[] {
    if (this.job || this.held_ || this.boss.on) return []; const out: Act[] = [], o = this.over;
    for (const b of this.folk) if (b.at.distanceTo(f) < 3.6) out.push({ key: `talk-${b.who}`, pos: b.at, reach: 3.2, label: `Talk to ${WHO[b.who].name}`, do: () => this.chat(b.who) });
    const H = this.him.root.position; if (H.distanceTo(f) < 6 && this.him.root.visible && o !== 'killed') out.push({ key: 'talk-strutt', pos: H, reach: o || this.downed ? 3.2 : 4.6, label: 'Talk to the Paramount', do: () => (this.downed && !o ? this.mercy() : o ? this.after('strutt', o) : this.chat('strutt')) });
    if (!o && !this.downed) {
      if (f.x > 60 && Math.abs(f.z - SIDE.z) < 5) out.push({ key: 'stage-door', pos: SIDE, reach: 2.6, label: 'Go backstage', off: this.inside ? undefined : 'You need to be a StrictlyFans member, or have a lanyard from the fan club', do: () => { this.c.done('let'); this.c.put(V(56.5, 0.05, SIDE.z), V(-1, 0, 0), true); } });
      if (f.x < 60 && f.y < 3 && f.z < -83) { out.push({ key: 'out-door', pos: V(58.4, 0, SIDE.z), reach: 1.8, label: 'Go back outside', do: () => this.c.put(V(64.5, 0.05, SIDE.z), V(1, 0, 0.4), true) }, { key: 'lift', pos: LIFT, reach: 1.8, label: 'Take the lift up to the stage', do: () => this.c.put(V(9, STAGE.y + 0.05, -104), V(-0.4, 0, 1), true) }, { key: 'script', pos: DESK, reach: 2.4, label: this.has('script') ? 'Change his speech again' : 'Change his speech', do: () => this.pages() });
        if (!this.has('fans')) out.push({ key: 'fans', pos: CRANK, reach: 2.2, label: 'Set the stage fans to maximum', hold: 1.2, do: () => { this.c.done('fans'); ping(this.d, 440, 0.2, 0.3, 'square'); this.did('The fans are set to maximum'); } }); if (!this.has('chin')) out.push({ key: 'chin', pos: GLUE, reach: 2.4, label: 'Swap the chin glue for soap', hold: 1.2, do: () => { this.c.done('chin'); puff(this.d, 900, 0.2, 0.3); this.did('The chin glue is now soap'); } }); }
      if (f.y > STAGE.y - 1 && f.z < -98) out.push({ key: 'lift-down', pos: V(9, STAGE.y, -106), reach: 2, label: 'Take the lift backstage', off: this.inside ? undefined : 'You need to be a StrictlyFans member, or have a lanyard from the fan club', do: () => this.c.put(V(LIFT.x + 2.2, 0.05, LIFT.z), V(1, 0, 0), true) });
    }
    return out;
  }
  sights(f: V3): Sight[] {
    if (this.job || this.held_) return []; const out: Sight[] = [], o = this.over; if (this.boss.state === 'fight') { this.boss.marks.forEach((m, i) => { if (i === 2 ? !this.boss.shielded : !m.dead) out.push({ key: `foe-${i}`, pos: m.mid, label: i < 2 ? 'Fan' : 'The Paramount', sub: '', job: true, edge: true }); }); return out; }
    for (const b of this.folk) if (b.at.distanceTo(f) < 26) out.push({ key: `who-${b.who}`, pos: V(b.at.x, b.at.y + 2.05, b.at.z), label: WHO[b.who].name, sub: WHO[b.who].title, css: WHO[b.who].css });
    if (o !== 'killed' && !this.boss.on) out.push({ key: 'who-strutt', pos: this.him.at(V(), this.downed || o ? 1.5 : 2.3), label: WHO.strutt.name, sub: '', css: WHO.strutt.css, ...(this.downed && !o ? { job: true, edge: true } : {}) }); if (o || this.downed) return out;
    const to = (key: string, pos: V3, label: string) => { if (pos.distanceTo(f) > 3) out.push({ key, pos, label, sub: '', job: true, edge: true }); }, back = f.x < 60 && f.x > 7 && f.y < 6 && f.z < -83; if (this.has('pim') || back) { if (!back) to('job', SIDE.clone().setY(2), 'Stage door'); else { if (!this.has('script')) to('j1', DESK.clone().setY(1.6), 'His speech'); if (!this.has('fans')) to('j2', CRANK.clone().setY(1.8), 'Fan control'); if (!this.has('chin')) to('j3', GLUE.clone().setY(1.7), 'Chin glue'); if (this.jobs === 3) to('j4', POSTS.pim.clone().setY(2.2), 'Pim Oddy'); } } return out;
  }
  goal() {
    if (this.job) return null; const o = this.over; if (o) return { title: 'The Grand Parade', step: 'It is over. Have a look round, or go back to your ship' }; if (this.show) return null; if (this.boss.on) return this.boss.goal; if (this.downed) return { title: 'The Paramount', step: 'Go to him and decide what happens to him' };
    const n = this.jobs; if (this.has('pim')) return { title: 'Make them laugh at him', step: n === 3 ? 'Tell Pim to give him his cue' : `Backstage: ${[!this.has('script') && 'change his speech', !this.has('fans') && 'turn up the fans', !this.has('chin') && 'swap the chin glue'].filter(Boolean).join(', ')}` };
    return { title: 'The Grand Parade', step: 'Walk up the steps to the Paramount, or ask Dotty by the gate about the stage door' };
  }
  prompts(): [string, string][] { return this.show ? [['Space', 'Skip']] : []; }

  private soldiers = new Map<number, Target>();
  private soldier(i: number): Target { let t = this.soldiers.get(i); if (!t) this.soldiers.set(i, (t = { key: { i }, mid: V(), r: 0.6, dead: false, soul: true, blow: (b: Blow) => { if (t!.dead) return; t!.dead = true; this.legion.fell(i, b.dir, Math.min(7, 1 + b.punch * 0.3), b.how === 'blast' ? 4 : 0, false); this.provoke(); } })); this.legion.spot(i, t.mid); t.mid.y += 1; return t; }
  /** Somebody has started it. */
  private provoke() { if (!this.over && !this.downed && this.boss.state === 'still' && !this.show) this.fight(); }
  private me: Target = { key: this, mid: V(), r: 0.7, dead: false, soul: true, blow: () => { if (this.downed) this.kill(); else if (!this.over) this.provoke(); } };
  quarry: Quarry = {
    line: (from, dir, max) => {
      let best: ReturnType<Quarry['line']> = null; if (this.job || this.held_) return null; const ball = (t: Target, r: number) => { const d = this.v.copy(t.mid).sub(from).dot(dir); if (d > 0 && d < (best?.d ?? max) && this.v.copy(from).addScaledVector(dir, d).distanceTo(t.mid) < r) best = { d: Math.max(0.05, d - r * 0.5), head: false, t }; };
      for (const m of this.boss.marks) if (!m.dead) ball(m, m.r); if (!this.boss.on && this.over !== 'killed' && !this.over && this.him.root.visible) { this.him.at(this.me.mid, this.downed ? 0.6 : 1.2); ball(this.me, 0.7); }
      const h = this.legion.ray(from, dir, (best as { d: number } | null)?.d ?? max); if (h) best = { d: h.d, head: h.head, t: this.soldier(h.i) }; return best;
    },
    near: (at, r, out) => { if (this.job || this.held_) return; for (const m of this.boss.marks) if (!m.dead && m.mid.distanceTo(at) < r + m.r) out.push(m); if (this.downed && !this.over) { this.him.at(this.me.mid, 0.6); if (this.me.mid.distanceTo(at) < r + 0.7) out.push(this.me); } this.legion.within(at, r, (i) => out.push(this.soldier(i))); },
  };
  fell = () => { this.boss.rest(); this.him.bearing = 'speak'; this.c.put(V(0, 0.05, 124), V(0, 0.1, -1), true); this.c.say('You were knocked out', 'You woke up by the gate, and he has gone back to his speech.'); return true; };

  // ---- The ground

  override floor(p: V3) { return this.job ? 0 : this.ground.floor(p, 0); }
  override ceiling(p: V3) { return this.job ? Infinity : this.ground.ceiling(p); }
  override collide(p: V3, r: number) { if (this.job) return; this.ground.collide(p, r); this.legion.collide(p, r); p.x = clamp(p.x, -HALF + 2, HALF - 2); p.z = clamp(p.z, WALL.z + 2.4, SOUTH - 1.4); }
  override blocked(p: V3) { return this.ground.inside(p, 0.08) || p.y < this.floor(p) + 0.2; }
  stops(p: V3) { return this.ground.inside(p) || p.y < 0; }

  // ---- The view

  private camP = V(); private camL = V(); private m = new THREE.Matrix4(); private near = 0; private turned = new THREE.Quaternion(); private eyeAt = V(); private lens = 60;
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    const S = this.show, n = S?.shots[S.i]; if (S && n) { this.camP.lerpVectors(n.from, n.to ?? n.from, smoothstep(0, 1, S.t / n.t)); this.camL.copy(typeof n.at === 'function' ? n.at() : n.at); pos.copy(this.camP).add(this.pos); quat.setFromRotationMatrix(this.m.lookAt(this.camP, this.camL, UP)); return n.fov; }
    const open = this.c.talk.isOpen ? this.talking : null, f = this.c.feet; if (!this.near && !open) { this.lens = this.world.camera.fov; return null; } this.near = clamp(this.near + dt * (open ? 1.8 : -2.6), 0, 1); if (!this.near) return this.lens;
    if (open && f) { const b = this.folk.find((q) => q.who === open), who = b ? this.v.set(b.at.x, b.at.y + 1.62, b.at.z) : this.him.at(this.v, this.him.bearing === 'sit' ? 1.05 : 1.75), d = Math.max(0.8, Math.hypot(who.x - f.x, who.z - f.z)), x = (who.x - f.x) / d, z = (who.z - f.z) / d; const back = Math.min(d + 0.3, 2.1); this.camP.set(who.x - x * back - z * 0.5, Math.max(f.y + 1.6, who.y - 0.1), who.z - z * back + x * 0.5); this.camL.copy(who); this.camL.y -= back * 0.24; this.turned.setFromRotationMatrix(this.m.lookAt(this.camP, this.camL, UP)); this.eyeAt.copy(this.camP); }
    const k = smoothstep(0, 1, this.near); quat.slerp(this.turned, k); pos.lerp(this.camL.copy(this.eyeAt).add(this.pos), k); return lerp(this.lens, 46, k);
  }
  private pick: Lamp[] = []; private turn = 0; private lv = V(); private lp = V();
  private lampsUp() {
    const L = this.world.self, cam = this.world.camera; this.lv.copy(this.world.camPos).sub(this.pos); if (this.turn-- <= 0) { this.turn = 7; const p = this.show ? this.lv : this.lp.copy(this.c.feet ?? this.lv); this.pick = this.lamps.map((l) => ({ l, d: Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) - l.r })).sort((a, b) => a.d - b.d).slice(0, LAMPS - 1).map((q) => q.l); this.pick.unshift(HIS); }
    cam.updateMatrixWorld(); this.pick.forEach((l, i) => { const p = this.lp.set(l.x, l.y, l.z); if (l === HIS) this.him?.at(p, 2.6).add(V(1.2, 0, 2.6)); p.sub(this.lv).applyMatrix4(cam.matrixWorldInverse); L.uLamp.value[i]!.set(p.x, p.y, p.z, l.r); L.uLampC.value[i]!.set(l.rgb[0], l.rgb[1], l.rgb[2]); }); L.uLampN.value = this.pick.length;
  }
  override dispose() { this.job = null; hush(this.hum); this.crowd?.dispose(); this.legion?.dispose(); super.dispose(); }
}
/** A light that is always on him: he had it written in. */
const HIS: Lamp = { x: 0, y: 0, z: 0, r: 9, rgb: [9, 8, 7], dark: true };
