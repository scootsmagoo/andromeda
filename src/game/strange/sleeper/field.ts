import * as THREE from 'three';
import { TAU, lerp, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { patchLit } from '../../../render/lit';
import { Block, finish, haloes, waterMat } from '../../../render/strange/sleeper-kit';
import type { Act, Sight } from '../../field';
import { under } from './gaze';
import { Stage, V, type Dream, type V3 } from './stage';

const WALL = -30, TOP = 3.25, HIGH = 2.62, BOAT = V(2.2, 0, WALL + 1.75);
/** The night over the field and the station: `d` a direction, one big low moon that somebody left on. */
export const NIGHT = /* glsl */ `
  float y = max(d.y, 0.0); vec3 M = normalize(vec3(0.34, 0.20, -0.92)); float m = dot(d, M); vec3 c = mix(vec3(0.085, 0.10, 0.23), vec3(0.012, 0.016, 0.055), smoothstep(0.0, 0.55, y)) + vec3(0.20, 0.13, 0.10) * exp(-y * 7.0) * (0.4 + 0.6 * smoothstep(-0.2, 1.0, m)); c += vec3(0.55, 0.40, 0.22) * pow(max(m, 0.0), 40.0) * 0.35 + vec3(0.8, 0.6, 0.35) * pow(max(m, 0.0), 400.0) * 0.3;`;
/** A field at night. Look up at the stars, and when you look down it is a sea. */
export class FieldStage extends Stage {
  readonly id = 'field'; override readonly sub = 'The field'; override tread: 'dry' | 'wet' = 'dry'; override coatAt: V3 | null = V(-14, 0, 22); override pace = 1.7;
  override glow: [number, number, number] = [0.05, 0.062, 0.12]; override eye = 1.0; override sun = { dir: V(0.34, 0.3, -0.92).normalize(), color: new THREE.Color(3.1, 2.5, 1.75) };
  private wheat!: THREE.InstancedMesh; private ground!: THREE.Mesh; private water!: THREE.Mesh; private boat = new THREE.Group(); private sea = false; private level = -1; private hidden = 0; private met = true; private turns = 0; private deck = 0.34; private halo!: ReturnType<typeof haloes>;
  private spots: V3[] = []; private told = false;
  start(at?: string) { return at === 'wall' ? { pos: V(0, TOP, WALL), face: V(0, 0, 1) } : { pos: V(0, this.land(0, 1.2), 1.2), face: V(0, 0, -1) }; }
  private land(x: number, z: number) { const k = smoothstep(4, 40, Math.hypot(x, z - 0) ) * smoothstep(3, 16, Math.abs(z - WALL)); return (0.45 * Math.sin(x * 0.06 + 1) + 0.4 * Math.sin(z * 0.075) + 0.2 * Math.sin(x * 0.15 + z * 0.11)) * k; }
  *build(): Generator<void> {
    const r = new Rng(0xf1e), g = new THREE.PlaneGeometry(900, 900, 120, 120).rotateX(-Math.PI / 2), P = g.attributes.position!, c = new Float32Array(P.count * 3), sk = new Float32Array(P.count * 2).fill(1);
    for (let i = 0; i < P.count; i++) { let x = P.getX(i), z = P.getZ(i); const s = Math.max(Math.abs(x), Math.abs(z)) / 450, k = s ** 1.6 / Math.max(s, 1e-6); x *= k; z *= k; P.setXYZ(i, x, this.land(x, z), z); const path = smoothstep(1.6, 0.7, Math.abs(x - 1.1 * smoothstep(0, WALL, z))) * smoothstep(WALL, WALL + 1, z) * smoothstep(6, 3, z); const f = lerp(0.8, 1.15, r.next()); c.set([lerp(0.2, 0.105, path) * f, lerp(0.15, 0.075, path) * f, lerp(0.075, 0.045, path) * f], i * 3); }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aSk', new THREE.BufferAttribute(sk, 2)); this.ground = this.add(g); this.ground.castShadow = false; yield;
    // Wheat: seven stalks to a tuft, each with an ear.
    const p: number[] = [], n: number[] = [], col: number[] = [], ix: number[] = []; for (let k = 0; k < 7; k++) { const a = r.next() * TAU, d = r.next() * 0.34, x = Math.cos(a) * d, z = Math.sin(a) * d, h = r.range(0.85, 1.15), t = r.next() * TAU, wx = Math.cos(t), wz = Math.sin(t), lx = r.range(-0.18, 0.18), lz = r.range(-0.18, 0.18), R = [[0, 0.012], [0.45, 0.01], [0.78, 0.008], [0.8, 0.026], [0.9, 0.03], [1.02, 0.004]] as const, o = p.length / 3; R.forEach(([y, w]) => { const b = y * y; for (const s of [-1, 1]) { p.push(x + lx * b + wx * w * s, y * h, z + lz * b + wz * w * s); n.push(-wz * 0.5, 0.75, wx * 0.5); const e = y > 0.78 ? 1.15 : 0.35 + 0.65 * y; col.push(0.52 * e, 0.37 * e, 0.15 * e); } }); for (let q = 0; q < R.length - 1; q++) ix.push(o + q * 2, o + q * 2 + 1, o + q * 2 + 2, o + q * 2 + 1, o + q * 2 + 3, o + q * 2 + 2); }
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); w.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); w.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); w.setIndex(ix); this.keep(w);
    const wm = this.keep(patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), this.k.world.self, { key: 'dream-wheat', uniforms: { uT: this.k.time }, vertPars: 'uniform float uT; varying float vH;', vertBegin: '{ vec3 at = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]); float g = sin(uT * 0.9 + at.x * 0.13 + at.z * 0.21) + 0.6 * sin(uT * 1.7 + at.x * 0.31 - at.z * 0.17), k = position.y * position.y; transformed.x += (0.10 * g + 0.03 * sin(uT * 3.1 + at.x * 2.0)) * k; transformed.z += 0.05 * g * k; vH = position.y; }', fragPars: 'varying float vH;', color: 'diffuseColor.rgb *= 0.25 + 0.85 * smoothstep(0.0, 0.9, vH);', thin: 'vec3(0.9, 0.62, 0.25) * smoothstep(0.3, 1.0, vH)' })), N = 11500, m = this.wheat = new THREE.InstancedMesh(w, wm, N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0); let i = 0;
    for (let t = 0; i < N && t < 90000; t++) { const a = r.next() * TAU, d = Math.sqrt(r.next()) * 64, x = Math.cos(a) * d, z = -10 + Math.sin(a) * d; if (Math.abs(x - 1.1 * smoothstep(0, WALL, z)) < 1.05 && z > WALL && z < 3.4) continue; if (Math.hypot(x, z - 1.4) < 1.7 || Math.abs(z - WALL) < 1.1 || (Math.abs(x - BOAT.x) < 3.1 && Math.abs(z - BOAT.z) < 1.3)) continue; const s = r.range(0.85, 1.25); M.compose(V(x, this.land(x, z) - 0.03, z), Q.setFromAxisAngle(Y, r.next() * TAU), V(s, s, s)); m.setMatrixAt(i++, M); if (i % 1500 === 0) yield; }
    m.count = i; m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); this.bin.push({ dispose: () => m.dispose() });
    // A dry stone wall, for ever in both directions.
    const S = new Block(), stone = (x: number, y: number, z: number, wd: number, h: number, dp: number, s: Rgb) => S.mat('rust', s).at(x, y, z, () => { const j = () => r.range(-0.035, 0.035); S.hexa([[-wd / 2 + j(), j(), dp / 2 + j()], [wd / 2 + j(), j(), dp / 2 + j()], [wd / 2 + j(), j(), -dp / 2 + j()], [-wd / 2 + j(), j(), -dp / 2 + j()], [-wd / 2 + j(), h + j(), dp / 2 + j()], [wd / 2 + j(), h + j(), dp / 2 + j()], [wd / 2 + j(), h + j(), -dp / 2 + j()], [-wd / 2 + j(), h + j(), -dp / 2 + j()]], 9); }, r.range(-0.03, 0.03));
    S.mat('rust', [0.05, 0.055, 0.065]).box(0, -1, WALL, 520, TOP + 0.85, 0.7, 30);
    for (let y = -0.2, row = 0; y < TOP - 0.2; row++) { const h = r.range(0.26, 0.42), H = Math.min(h, TOP - 0.2 - y); for (let x = -46 + r.next(); x < 46; ) { const l = r.range(0.4, 0.95), q = r.range(0.1, 0.17); stone(x + l / 2, y, WALL, l - 0.03, H - 0.02, 0.94 - y * 0.05, [q, q * 1.05, q * 1.18]); x += l; } y += H; if (row % 2 === 0) yield; }
    for (let x = -46; x < 46; ) { const l = r.range(0.7, 1.2), q = r.range(0.17, 0.24); stone(x + l / 2, TOP - 0.22, WALL, l - 0.03, 0.22, 1.12, [q, q * 1.04, q * 1.15]); x += l; }
    // The door they came by, standing in the wheat by itself; and on the wall, a turnstile and a lamp.
    const D = new Block(); D.mat('timber', [0.3, 0.07, 0.05]); for (const s of [-1, 1]) D.box(s * 0.62, 0, 3.2, 0.14, 2.5, 0.34); D.box(0, 2.4, 3.2, 1.38, 0.14, 0.34); D.mat('timber', [0.5, 0.12, 0.07]).box(0, 0.02, 3.2, 1.08, 2.38, 0.06); D.mat('brass', [0.7, 0.48, 0.18]).ball(0.42, 1.08, 3.14, 0.05, 8);
    const T = new Block(); T.mat('brass', [0.24, 0.2, 0.14]); T.rod([-1.5, TOP, WALL - 0.3], [-1.5, TOP + 2.5, WALL - 0.3], 0.05); T.rod([-1.5, TOP + 2.5, WALL - 0.3], [-1.0, TOP + 2.62, WALL - 0.3], 0.03); T.mat('lamp', [3.4, 2.1, 0.9]).ball(-0.95, TOP + 2.45, WALL - 0.3, 0.13, 12); T.mat('paint', [0.45, 0.09, 0.06]); for (const s of [-1, 1]) T.box(s * 0.75, TOP, WALL - 0.32, 0.16, 1.15, 0.28); T.mat('brass', [0.5, 0.4, 0.2]); T.rod([-0.75, TOP + 0.95, WALL - 0.32], [0.75, TOP + 0.95, WALL - 0.32], 0.03);
    const B = new Block(), RW = 26, prof = (s: number) => Math.sin(Math.acos(Math.min(1, Math.abs(s) ** 1.7))) ; B.mat('timber', [0.13, 0.25, 0.32]); const hull = (off: number) => (a: number, b: number): [number, number, number] => { const s = (a / RW) * 2 - 1, t = (b / 12) * Math.PI, wd = 0.78 * (0.2 + 0.8 * prof(s)) * (Math.abs(s) > 0.999 ? 0.05 : 1) - off, keel = 0.05 + 0.32 * Math.abs(s) ** 2.4 + off, gun = 0.62 + 0.24 * s * s; return [s * 2.35 * (1 - off * 0.02), gun - Math.sin(t) ** 0.7 * (gun - keel), Math.cos(t) * wd]; }; B.sheet(RW, 12, hull(0)); B.mat('timber', [0.34, 0.2, 0.1]).sheet(RW, 12, hull(0.045)); B.mat('timber', [0.4, 0.24, 0.12]); for (const s of [-1.1, 0.15, 1.3]) B.box(s, 0.42, 0, 0.26, 0.04, 1.36); B.box(0, 0.26, 0, 2.9, 0.03, 0.85, 1); B.rod([-1.4, 0.48, 0.3], [1.35, 0.52, -0.22], 0.025); B.mat('brass', [0.3, 0.25, 0.16]).rod([-2.15, 0.8, 0], [-2.15, 1.55, 0], 0.025); B.mat('lamp', [2.6, 1.5, 0.6]).ball(-2.15, 1.42, 0, 0.07, 8);
    const q = yield* finish([S, D, T, B], [B], [0, 1, -14], 26, 0.15, 10); this.add(q[0]!); this.add(q[1]!); this.add(q[2]!); this.group.add(this.boat); this.add(q[3]!, undefined, this.boat); this.boat.position.copy(BOAT); yield;
    const stars = 'vec3 q = d * 90.0, f = floor(q); float h = fract(sin(dot(f, vec3(12.7, 78.2, 37.7))) * 43758.5), s = step(0.972, h) * smoothstep(0.42, 0.05, length(q - f - 0.5)); c += vec3(0.8, 0.86, 1.0) * s * (0.5 + 0.5 * sin(uT * (0.4 + h * 2.0) + h * 90.0)) * 1.5 * smoothstep(0.02, 0.25, y);', moon = 'float e = smoothstep(0.9905, 0.9912, m); c = mix(c, vec3(1.9, 1.55, 1.05) * (0.75 + 0.35 * sin(d.x * 60.0) * sin(d.y * 71.0 + d.x * 30.0)), e);';
    const u = { uT: this.k.time, uDetail: { value: this.k.detail }, uEye: this.k.eye }; const wmat = this.keep(waterMat(`${NIGHT} ${stars} ${moon} return c;`, u, { deep: [0.006, 0.013, 0.035], chop: 0.55 })); const wg = this.keep(new THREE.PlaneGeometry(1600, 1600, 1, 1).rotateX(-Math.PI / 2)); this.water = new THREE.Mesh(wg, wmat); this.water.visible = false; this.water.renderOrder = -5; wmat.transparent = false; this.group.add(this.water);
    const sky = this.keep(new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}', fragmentShader: `uniform float uT; varying vec3 vD;\n#include <common>\n#include <logdepthbuf_pars_fragment>\nvoid main() {\n#include <logdepthbuf_fragment>\n vec3 d = normalize(vD); ${NIGHT} ${stars} ${moon} gl_FragColor = vec4(max(c, vec3(0.0)), 1.0); }` })); this.sky = new THREE.Mesh(this.keep(new THREE.SphereGeometry(9000, 40, 24)), sky); this.sky.renderOrder = -20; this.sky.frustumCulled = false; this.group.add(this.sky);
    this.halo = haloes(this.k.depth, 4); this.keep(this.halo); this.fx.add(this.halo.mesh);
    this.slabs.push({ x: 0, z: WALL, hx: 260, hz: 0.5, b: -2, t: TOP }, { x: -0.75, z: WALL - 0.32, hx: 0.08, hz: 0.14, b: TOP, t: TOP + 1.2, clear: true }, { x: 0.75, z: WALL - 0.32, hx: 0.08, hz: 0.14, b: TOP, t: TOP + 1.2, clear: true }, { x: 0, z: 3.2, hx: 0.7, hz: 0.18, b: -1, t: 2.5 }, { x: 0, z: WALL - 0.62, hx: 260, hz: 0.12, b: TOP, t: TOP + 1.3, clear: true });
    for (const d of [2.5, 6, 14, 40, 200]) for (let k = 0; k < 14; k++) this.spots.push(V(Math.cos((k / 14) * TAU) * d, 0, Math.sin((k / 14) * TAU) * d));
  }
  private sky!: THREE.Mesh;
  private aboard(p: V3) { const dx = Math.abs(p.x - BOAT.x), dz = Math.abs(p.z - BOAT.z); return dx < 2.0 && dz < 0.74; }
  override floor(p: V3) { const land = this.land(p.x, p.z), f = under(this.slabs, p, land); return this.aboard(p) && p.y > this.boat.position.y - 0.45 ? Math.max(f, this.boat.position.y + this.deck) : f; }
  override collide(p: V3, r: number) {
    super.collide(p, r); const l = Math.hypot(p.x, p.z + 12); if (l > 75) { p.x *= 75 / l; p.z = -12 + (p.z + 12) * (75 / l); }
    // Low enough to step into; and once afloat, nobody steps out of it into the deep.
    if (this.sea && this.level > 1 && p.y > this.boat.position.y - 0.3 && p.y < TOP - 0.2) { p.x = Math.max(BOAT.x - 1.9, Math.min(BOAT.x + 1.9, p.x)); p.z = Math.max(BOAT.z - 2, Math.min(BOAT.z + 0.62, p.z)); }
  }
  override blocked(p: V3) { return p.y < this.land(p.x, p.z) + 0.12 || super.blocked(p.clone().setY(Math.max(p.y, 0.2))); }
  override enter(d: Dream, at?: string) { this.flood(d, false, false); this.hidden = 0; this.met = true; d.c.done('at-field'); if (at !== 'again') this.turns = 0; }
  private flood(d: Dream, sea: boolean, up: boolean) {
    const f = d.c.feet, was = this.boat.position.y; this.sea = sea; this.level = sea ? (up ? HIGH + 0.1 : 0.42) : -1; this.wheat.visible = this.ground.visible = !sea; this.water.visible = sea; this.water.position.y = Math.max(this.level, 0); this.boat.position.y = sea ? this.level - 0.22 : 0; this.boat.rotation.x = sea ? 0 : 0.11; this.tread = sea ? 'wet' : 'dry';
    if (f && this.aboard(f) && Math.abs(f.y - was) < 1.2) { f.y += this.boat.position.y - was; }
  }
  override update(dt: number, d: Dream) {
    const f = d.c.feet!, g = d.gaze; this.sky.position.copy(g.eye); d.sound.air('wind', this.sea ? 0.015 : 0.04 + 0.018 * Math.sin(d.t * 0.7), 700 + 300 * Math.sin(d.t * 0.5)); d.sound.air('waves', this.sea ? 0.05 + 0.025 * Math.sin(d.t * 0.6) : 0, 380 + 160 * Math.sin(d.t * 0.6)); d.sound.hum('field', 0.014, [45, 52, 59.1, 64]);
    let any = false; const q = V(); for (const s of this.spots) { q.set(f.x + s.x, 0, f.z + s.z); if (g.framed(q, 0.8)) { any = true; break; } } if (!any && (g.framed(q.copy(this.boat.position), 2) || g.framed(q.set(f.x, 1, WALL), 0.6))) any = true;
    if (any) { this.met = this.met || this.hidden > 0; this.hidden = 0; } else this.hidden += dt;
    if (this.hidden > 0.45 && this.met) { this.met = false; this.turns++; const on = this.aboard(f) || f.y > TOP - 0.3; this.flood(d, !this.sea, on); d.sound.turned(0); }
    if (this.sea && this.level > 1) { const y = this.level - 0.22 + 0.03 * Math.sin(d.t * 0.9), dy = y - this.boat.position.y; this.boat.position.y = y; if (this.aboard(f) && d.c.walker?.grounded) f.y += dy; this.boat.rotation.x = 0.02 * Math.sin(d.t * 0.7); this.boat.rotation.z = 0.015 * Math.sin(d.t * 0.53); }
    this.halo.set([{ p: V(-0.95, TOP + 2.45, WALL - 0.3), s: 2.2, c: [1.1, 0.68, 0.28] }, { p: V(BOAT.x - 2.15, this.boat.position.y + 1.42, BOAT.z), s: 1.1, c: [0.8, 0.45, 0.18] }]); this.lamps = [{ p: V(-0.95, TOP + 2.3, WALL + 0.2), c: [9, 5.4, 2.3], r: 12 }, { p: V(BOAT.x - 2.0, this.boat.position.y + 1.42, BOAT.z), c: [3.5, 2, 0.8], r: 6 }];
    if (this.sea && !this.told) { this.told = true; d.c.say('The field has become a sea', 'You could not see it, so it changed.'); }
    if (f.y > TOP - 0.3 && d.coat.on && !d.coat.seen) d.coat.hide();
  }
  override acts(d: Dream, f: V3): Act[] { return [{ key: 'stile', pos: V(0, TOP, WALL), reach: f.y > TOP - 0.4 ? 3.2 : 0, label: 'Step through on to the platform', do: () => { d.sound.note(52, 0.08, 0.5, 0, 'triangle'); d.go('station'); } }, { key: 'reddoor', pos: V(0, 0, 3), reach: 1.6, label: 'Go back through the red door', do: () => d.go('school', 'end') }]; }
  override sights(): Sight[] { return [{ key: 'stile', pos: V(0, TOP + 2.2, WALL), label: 'Turnstile', job: true }]; }
  goal(d: Dream) {
    const t = 'The field', f = d.c.feet; if (f && f.y > TOP - 0.4) return { title: t, step: 'Go through the turnstile on top of the wall' };
    if (f && this.aboard(f)) return { title: t, step: this.sea && this.level > 1 ? 'The boat has risen. Step from it on to the wall' : 'Stay in the boat. Look straight up until you can see no ground at all, then look down again' };
    return { title: t, step: this.sea ? 'The field has become a shallow sea. Get into the boat by the wall' : 'The wall is too high to climb. Get into the boat lying beside it' };
  }
}
