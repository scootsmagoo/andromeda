import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../core/math';
import { spend } from '../../core/spare';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { FIN, eyeAt, deepAt, finChord, finLead, flap, highAt, whaleForm, wideAt, type WhaleForm } from './whales-form';
import { BEND, NODES, ROWS, eyeMat, skinMat, veilMat } from './whales-skin';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c0 = V(), t0 = V(), t1 = V(), t2 = V(), t3 = V(), SKY = V(0, 1, 0);
/** Places remembered behind the nose: a good length of it, and some over. */
const PAST = 56, STEP = 1000 / 46;

/** How it looks and what it is doing with its face. All 0 to 1 unless it says so. */
export interface Mood { jaw: number; glow: number; pulse: number; /** How far down the body the pulse has got, whale units. */ front: number; gold: number; scar: number; hue: number; garden: number; drain: number; puff: number; blink: number; wide: number; fade: number; /** Fins held in to the sides. */ tuck: number }
/**
 * One whale. The nose is flown, and the rest of it follows down the same road, as a long body does: so it bends where it has turned, and a roll
 * runs down it from head to tail. System space, metres.
 */
export class Whale {
  readonly pos = V(); readonly dir = V(0, 0, -1); readonly up = V(0, 1, 0); speed = 100;
  /** Where the nose wants to point, and how fast. */ readonly want = V(0, 0, -1); pace = 100; /** Radians a second it is rolling, on top of leaning into turns. */ spin = 0;
  readonly mood: Mood = { jaw: 0, glow: 0.5, pulse: 0, front: 0, gold: 0, scar: 0, hue: 0.2, garden: 1, drain: 0, puff: 0, blink: 0, wide: 0.4, fade: 1, tuck: 0 };
  readonly at: V3[] = Array.from({ length: NODES }, () => V()); readonly right: V3[] = Array.from({ length: NODES }, () => V(1, 0, 0)); readonly ups: V3[] = Array.from({ length: NODES }, () => V(0, 1, 0));
  readonly gaze: readonly [V3, V3] = [V(1, 0, 0), V(-1, 0, 0)]; /** Looks at this, if anything. */ look: V3 | null = null;
  readonly long: number; readonly size: number; flap = 0; stroke = 0; private turning = V(); private hist: V3[] = Array.from({ length: PAST }, () => V()); private lean: V3[] = Array.from({ length: PAST }, () => V(0, 1, 0)); private top = 0;
  /** How hard it swims, eased. */ private work = 0.6; private wink = 3; readonly rip = new THREE.Vector4(0, 0, 0, 1); private pulsing = -1; /** Not drawn, nor bumped into. */ hidden = false; /** Radius of a turn, in lengths. */ agile = 0.85; /** How soon it gets up to speed. */ quick = 1;
  readonly vel = V();
  constructor(/** Metres, nose to tail. */ long: number, readonly fat = 1, readonly eye = 1) { this.long = long; this.size = long / 1000; }
  /** Puts it somewhere, lying straight. */
  put(pos: V3, dir: V3, up = SKY) { this.pos.copy(pos); this.dir.copy(dir).normalize(); this.want.copy(this.dir); this.up.copy(up).addScaledVector(this.dir, -up.dot(this.dir)); if (this.up.lengthSq() < 1e-6) this.up.set(1, 0, 0); this.up.normalize(); this.turning.set(0, 0, 0); this.top = 0; const s = STEP * this.size; for (let i = 0; i < PAST; i++) { this.hist[i]!.copy(pos).addScaledVector(this.dir, -s * (i + 0.001)); this.lean[i]!.copy(this.up); } this.settle(0); }
  /** A wave of light, nose to tail. */
  sing() { this.pulsing = 0; }
  touch(p: V3) { this.unplace(p, a); this.rip.set(a.x, a.y, a.z, 0); }
  /** All of it moved along at once, by so much. */
  shift(v: V3) { this.pos.add(v); for (const p of this.hist) p.add(v); for (const p of this.at) p.add(v); }
  /** Steers at a point. */
  toward(p: V3) { this.want.copy(p).sub(this.pos); if (this.want.lengthSq() < 1) this.want.copy(this.dir); else this.want.normalize(); }
  step(dt: number, time: number) {
    const m = this.mood; this.speed += clamp(this.pace - this.speed, -(this.long * 0.07 + 8) * this.quick * dt, (this.long * 0.1 + 12) * this.quick * dt);
    // It turns like something with weight: it leans, begins, and cannot stop at once.
    a.crossVectors(this.dir, this.want); const s = a.length(), ang = Math.atan2(s, this.dir.dot(this.want)); if (s > 1e-5) a.multiplyScalar(1 / s); else a.copy(this.up);
    const most = (this.speed + 12) / (this.long * this.agile); a.multiplyScalar(clamp(ang * 1.6 * most, 0, most)); this.turning.lerp(a, damp(1.4 * Math.min(2, 260 / this.long + 0.35), dt)); const w = this.turning.length();
    if (w > 1e-6) { b.copy(this.turning).divideScalar(w); this.dir.applyAxisAngle(b, w * dt).normalize(); this.up.applyAxisAngle(b, w * dt); }
    // Up is up, leaning into the turn; unless it is rolling for the fun of it.
    if (this.spin) { this.up.applyAxisAngle(this.dir, this.spin * dt); this.roll(this.spin * dt * 0.82); } else { c0.crossVectors(this.turning, this.dir).multiplyScalar(1.1 / Math.max(most, 0.02)).add(SKY); c0.addScaledVector(this.dir, -c0.dot(this.dir)); if (c0.lengthSq() > 1e-4) this.up.lerp(c0.normalize(), damp(0.7 * Math.min(2, 400 / this.long), dt)); }
    this.up.addScaledVector(this.dir, -this.up.dot(this.dir)); if (this.up.lengthSq() < 1e-6) this.up.crossVectors(this.dir, b.set(1, 0, 0)); this.up.normalize();
    this.vel.copy(this.dir).multiplyScalar(this.speed); this.pos.addScaledVector(this.vel, dt); const sl = STEP * this.size;
    // A quick little one goes several steps in one frame, and its past must not be stretched by it.
    for (let i = 0; i < PAST; i++) { const near = this.hist[this.top]!, l = near.distanceTo(this.pos); if (l < sl) break; this.top = (this.top + PAST - 1) % PAST; this.hist[this.top]!.copy(near).lerp(this.pos, sl / l); this.lean[this.top]!.copy(this.up); }
    const eager = clamp(this.speed / (this.long * 0.22), 0.35, 1.9); this.work += (eager - this.work) * damp(0.6, dt); this.stroke += dt * (0.42 + 0.75 * this.work) * Math.min(2.6, Math.sqrt(620 / this.long)); this.flap = this.stroke * 0.5 - 1;
    if (this.pulsing >= 0) { this.pulsing += dt * 620; m.front = this.pulsing; m.pulse = smoothstep(0, 60, this.pulsing) * smoothstep(1500, 900, this.pulsing); if (this.pulsing > 1500) this.pulsing = -1; } else m.pulse = 0;
    if (this.rip.w < 1) this.rip.w = Math.min(1, this.rip.w + dt * 0.8);
    this.wink -= dt; if (this.wink < -0.5) this.wink = 2.5 + 6 * Math.random(); m.blink = this.wink < 0 ? Math.sin((clamp(-this.wink, 0, 0.5) / 0.5) * Math.PI) : 0; this.settle(time); this.see(dt);
  }
  /** Most of a roll goes through all of it at once. Left to run down from the head, a slow one would be wrung out like a cloth. */
  private roll(by: number) { for (let i = 0; i < PAST; i++) { const k = (this.top + i) % PAST, q = (this.top + Math.min(PAST - 1, i + 1)) % PAST; b.copy(this.hist[k]!).sub(this.hist[q]!); if (b.lengthSq() > 1e-6) c0.copy(b).normalize(); else if (!i) c0.copy(this.dir); this.lean[k]!.applyAxisAngle(c0, by); } }
  private settle(time: number) {
    const sl = STEP * this.size, first = this.hist[this.top]!, d0 = Math.min(1, first.distanceTo(this.pos) / sl), N = NODES - 1;
    for (let i = 0; i < NODES; i++) {
      const u = i / N, s = u * 46 - d0; if (s <= 0) { const f = d0 > 1e-4 ? (u * 46) / d0 : 0; this.at[i]!.lerpVectors(this.pos, first, f); this.ups[i]!.lerpVectors(this.up, this.lean[this.top]!, f); }
      else { const k = Math.min(PAST - 2, Math.floor(s)), f = Math.min(1, s - k), p = (this.top + k) % PAST, q = (p + 1) % PAST; this.at[i]!.lerpVectors(this.hist[p]!, this.hist[q]!, f); this.ups[i]!.lerpVectors(this.lean[p]!, this.lean[q]!, f); }
    }
    for (let i = 0; i < NODES; i++) { t0.copy(this.at[Math.min(N, i + 1)]!).sub(this.at[Math.max(0, i - 1)]!); if (t0.lengthSq() < 1e-6) t0.copy(this.dir).negate(); t0.normalize(); const u = this.ups[i]!; u.addScaledVector(t0, -u.dot(t0)); if (u.lengthSq() < 1e-6) u.set(0.01, 1, 0); u.normalize(); }
    // The stroke runs down it and grows, as a wave does coming in.
    const amp = this.long * (0.5 + 0.5 * Math.min(1.5, this.work)); for (let i = 0; i < NODES; i++) { const u = i / N, k = (0.006 + 0.064 * u * Math.sqrt(u)) * amp * Math.sin(this.stroke - u * 4.6); this.at[i]!.addScaledVector(this.ups[i]!, k); }
    for (let i = 0; i < NODES; i++) { t0.copy(this.at[Math.min(N, i + 1)]!).sub(this.at[Math.max(0, i - 1)]!); if (t0.lengthSq() < 1e-6) t0.set(0, 0, 1); t0.normalize(); const u = this.ups[i]!, r = this.right[i]!; r.crossVectors(u, t0); if (r.lengthSq() < 1e-6) r.set(1, 0, 0); r.normalize(); u.crossVectors(t0, r); }
    void time;
  }
  private see(dt: number) {
    if (this.look) this.unplace(this.look, b); for (const s of [1, -1]) { const g = this.gaze[s > 0 ? 0 : 1]!; if (this.look) { eyeAt(s, this.eye); a.copy(b).sub(this.eyes[s > 0 ? 0 : 1]!).normalize(); } if (!this.look || a.x * s < 0.12) a.set(s, 0.02, -0.4); const w = Math.max(0.5 - a.x * s, 0); a.x += w * s; g.lerp(a.normalize(), damp(4, dt)); if (g.lengthSq() < 1e-4) g.set(s, 0, 0); g.normalize(); }
  }
  private readonly eyes: readonly [V3, V3] = [eyeAt(1), eyeAt(-1)];
  /** A place on the straight body (whale units), and where that is. */
  place(p: V3, out: V3): V3 { const k = clamp(p.z / 1000, 0, 1) * (NODES - 1), i = Math.min(NODES - 2, Math.floor(k)), f = k - i, w = this.size * this.fat; t0.lerpVectors(this.right[i]!, this.right[i + 1]!, f).normalize(); t1.lerpVectors(this.ups[i]!, this.ups[i + 1]!, f).normalize(); const x = p.x, y = p.y, z = p.z; out.lerpVectors(this.at[i]!, this.at[i + 1]!, f); return out.addScaledVector(t0, x * w).addScaledVector(t1, y * w).addScaledVector(t2.crossVectors(t0, t1), (z - clamp(z, 0, 1000)) * this.size); }
  /** And back: about where on the straight body a place is. */
  unplace(p: V3, out: V3): V3 {
    let n = 0, bd = Infinity; for (let i = 0; i < NODES; i += 3) { const d = this.at[i]!.distanceToSquared(p); if (d < bd) { bd = d; n = i; } } for (let i = Math.max(0, n - 2); i <= Math.min(NODES - 1, n + 2); i++) { const d = this.at[i]!.distanceToSquared(p); if (d < bd) { bd = d; n = i; } }
    const i = clamp(n, 1, NODES - 2), ax = t2.copy(this.at[i + 1]!).sub(this.at[i - 1]!), l = ax.length() || 1; ax.divideScalar(l); const q = t0.copy(p).sub(this.at[n]!), w = this.size * this.fat; let z = (n / (NODES - 1)) * 1000 + q.dot(ax) / this.size; if (n > 0 && n < NODES - 1) z = clamp(z, 0, 1000); return out.set(q.dot(this.right[n]!) / w, q.dot(this.ups[n]!) / w, z);
  }
  /** A point out on a great fin: `f` of its span, `k` of its width. */
  tip(side: number, f: number, k: number, out: V3) { finLead(f, out); out.z += finChord(f) * k; out.y += flap(f, this.flap) * (1 - 0.6 * this.mood.tuck); out.z += this.mood.tuck * 260 * f; out.x *= side * (1 - 0.45 * this.mood.tuck * f); return this.place(out, out); }
  /** Metres from a point to its skin, near enough, fins and all. */
  gap(p: V3, fins = true): number {
    const far = p.distanceTo(this.at[NODES >> 1]!) - this.long * 0.78; if (far > 300 || this.hidden) return this.hidden ? 1e9 : far;
    const q = this.unplace(p, t3), z = clamp(q.z, 0, 1000), u = z / 1000, w = wideAt(u) + 3, up = q.y > 0, h = up ? highAt(u) + 3 : deepAt(u) * (1 + 0.42 * this.mood.puff * smoothstep(20, 170, z) * smoothstep(480, 250, z)) + 3, r = Math.hypot(q.x / w, q.y / h), round = r < 1e-3 ? -Math.min(w, h) : Math.hypot(q.x, q.y) * (1 - 1 / r), end = Math.max(-q.z, q.z - 1000, 0); let g = end > 0 ? Math.hypot(Math.max(round, 0), end) : round;
    if (fins) {
      const ax = Math.abs(q.x), f = clamp((ax - FIN.x) / (FIN.span * 0.95), 0, 1), z0 = FIN.z + FIN.back * f ** 1.7 + this.mood.tuck * 260 * f, z1 = z0 + finChord(f), dx = Math.max(ax - FIN.x - FIN.span * 0.95, 0), dz = Math.max(z0 - q.z, q.z - z1, 0), dy = Math.max(Math.abs(q.y - FIN.y - flap(f, this.flap)) - 7, 0); if (ax > FIN.x) g = Math.min(g, Math.hypot(dx, dy, dz));
      const e = clamp(ax / 262, 0, 1), y0 = 962 + 128 * e ** 1.5, y1 = y0 + 84 * (1 - e) ** 0.55 + 8; g = Math.min(g, Math.hypot(Math.max(ax - 262, 0), Math.max(y0 - q.z, q.z - y1, 0), Math.max(Math.abs(q.y) - 7, 0)));
    }
    return g * this.size;
  }
  /** Under one of its great fins, and near it. */
  under(p: V3) { const q = this.unplace(p, t3), ax = Math.abs(q.x), f = (ax - FIN.x) / (FIN.span * 0.95); if (f < 0.02 || f > 0.8) return false; const z0 = FIN.z + FIN.back * f ** 1.7, y = FIN.y + flap(f, this.flap); return q.z > z0 - 60 && q.z < z0 + finChord(f) + 80 && q.y < y && q.y > y - 330; }
}

const share = (g: THREE.BufferGeometry, row: THREE.InstancedBufferAttribute) => { const o = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) { const q = g.attributes[k]!; o.setAttribute(k, new THREE.BufferAttribute(q.array, q.itemSize)); } o.setIndex(new THREE.BufferAttribute(g.index!.array, 1)); o.setAttribute('aRow', row); o.instanceCount = 0; return o; };
const forms: { hi: WhaleForm | null; lo: WhaleForm | null } = { hi: null, lo: null }; let making: Generator<void, void> | null = null;
/** Made once for all whales there will ever be, a little at a time. True when it is done. */
export function makeForms(): boolean {
  making ??= (function* () { forms.lo = yield* whaleForm(false); yield; forms.hi = yield* whaleForm(true); })();
  return !!forms.hi || spend(5, () => !!making!.next().done);
}
/** Draws every whale there is: a fine one or two near by, and the rest plainer. */
export class Pod {
  readonly whales: Whale[] = []; private data: Float32Array; private tex: THREE.DataTexture; private bin: { dispose(): void }[] = []; private meshes: { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; row: THREE.InstancedBufferAttribute; lo: boolean }[] = []; private order: { w: Whale; i: number; d: number }[] = []; readonly spine: { value: THREE.DataTexture }; private fish: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material> | null = null; private clock = { value: 0 }; /** Where the camera was when it was all written down. It may have moved by the time it is drawn. */ private ref = V(); private solid: Floating; private thin: Floating;
  constructor(private world: World, readonly most: number, private fine: number) {
    this.solid = new Floating(world, this.ref); this.thin = new Floating(world, this.ref); world.scene.add(this.solid); world.fx.add(this.thin);
    this.data = new Float32Array(NODES * ROWS * most * 4); this.tex = new THREE.DataTexture(this.data, NODES, ROWS * most, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.spine = { value: this.tex };
    const u = { uSpine: this.spine, uDetail: { value: world.tex.detail } }, skin = skinMat(world.lit, u), eye = eyeMat(world.lit, u), veil = veilMat(world.lit, u, world.pipe.depthUniforms); this.bin.push(this.tex, skin, eye, veil);
    for (const lo of [false, true]) { const f = lo ? forms.lo! : forms.hi!; for (const [g, m, fx] of [[f.body, skin, 0], [f.eyes, eye, 0], [f.veil, veil, 1]] as const) { const row = new THREE.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage), geo = share(g, row), mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = fx ? 1 : 0; (fx ? this.thin : this.solid).add(mesh); this.bin.push(geo); this.meshes.push({ mesh, row, lo }); } }
  }
  add(w: Whale) { this.whales.push(w); this.order.push({ w, i: this.order.length, d: 0 }); return w; }
  /** Little lights that live round a whale and keep up with it: they show how big it is. */
  school(n: number) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.32, 0, -0.1, 0, 0.42, 0, -0.32, 0, -0.1, 0, -0.42, 0, 0, 0, 0.7, 0, 0.5, 1.15, 0, -0.5, 1.15], 3)); g.setIndex([0, 2, 1, 0, 3, 2, 0, 1, 4, 0, 4, 3, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1, 5, 5, 6, 7]);
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4); let s = 1; const r = () => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; }; for (let i = 0; i < n; i++) { const bunch = Math.floor(r() * 26), h = (k: number) => { const x = Math.sin(bunch * 12.9 + k * 78.2) * 43758.5; return x - Math.floor(x); }; A.set([Math.floor(h(1) * this.most), 160 + 760 * h(2) + 60 * (r() - 0.5), 1.25 + 1.1 * h(3) + 0.35 * r(), h(4) * 6.28 + (r() - 0.5) * 0.8], i * 4); B.set([r(), r(), 0.35 + h(5) * 0.5, r()], i * 4); }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uSpine: this.spine, uTime: this.clock, uSunV: this.world.lit.uSunV, uSunE: this.world.lit.uSunE, uRows: { value: this.most } }, vertexShader: /* glsl */ `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aA, aB; uniform float uTime; varying vec3 vC, vP; varying float vT; ${BEND}
      vec3 way(float t, float len) { float z = aA.y + 90.0 * sin(t * aB.z * 0.7 + aB.x * 6.28 * 0.2 + aA.x), an = aA.w + t * aB.z * 0.5, r = aA.z * 165.0 * (1.0 - 0.55 * smoothstep(300.0, 950.0, z)) + 26.0 * sin(t * 0.9 + aB.y * 6.28); return vec3(cos(an) * r, sin(an) * r, z); }
      void main() { int row = int(aA.x + 0.5); vec4 q = whale(row, 0); if (q.w < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec3 p, n, p1, n1; toSpine(row, way(uTime, 0.0), vec3(0.0, 1.0, 0.0), p, n); toSpine(row, way(uTime + 0.12, 0.0) + vec3(0.0, 0.0, -14.0), vec3(0.0, 1.0, 0.0), p1, n1);
        vec3 f = normalize(p1 - p + vec3(1e-5)), s = normalize(cross(f, n) + vec3(1e-5)), up = cross(s, f); float k = 1.5 + 2.4 * aB.w; vec3 l = position; l.x += 0.28 * sin(uTime * 9.0 + aB.x * 40.0 - l.z * 2.0) * (l.z + 0.6); vec3 w = p + (s * l.x + up * l.y - f * l.z) * k; vec4 v = modelViewMatrix * vec4(w, 1.0); vP = v.xyz; vT = position.z; vC = mix(vec3(0.15, 0.85, 0.95), vec3(1.0, 0.6, 0.25), step(0.7, aB.y)); gl_Position = projectionMatrix * v;
        #include <logdepthbuf_vertex>
      }`, fragmentShader: /* glsl */ `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vC, vP; varying float vT; uniform vec3 uSunV, uSunE; void main() {
        #include <logdepthbuf_fragment>
        vec3 n = normalize(cross(dFdx(vP), dFdy(vP)) + vec3(1e-9)); gl_FragColor = vec4(vec3(0.05, 0.1, 0.14) * uSunE * 0.318 * (0.15 + abs(dot(n, uSunV))) + vC * (0.5 + 2.6 * smoothstep(0.2, -0.9, vT)), 1.0); }` });
    this.fish = new THREE.Mesh(g, m); this.fish.frustumCulled = false; this.solid.add(this.fish); this.bin.push(g, m);
  }
  /** Sends everything to the card, from where the camera is now. */
  flush(cam: V3, time: number) {
    this.ref.copy(cam); this.clock.value = time % 4000; const D = this.data; for (const o of this.order) o.d = o.w.hidden ? Infinity : o.w.at[12]!.distanceTo(cam) / o.w.long;
    for (const { w, i } of this.order) {
      const base = i * ROWS * NODES * 4, m = w.mood; if (w.hidden) { D[base + 3 * NODES * 4 + 3] = 0; continue; }
      for (let k = 0; k < NODES; k++) { const p = w.at[k]!, r = w.right[k]!, u = w.ups[k]!, o = base + k * 4, o1 = o + NODES * 4, o2 = o1 + NODES * 4; D[o] = p.x - cam.x; D[o + 1] = p.y - cam.y; D[o + 2] = p.z - cam.z; D[o1] = r.x; D[o1 + 1] = r.y; D[o1 + 2] = r.z; D[o2] = u.x; D[o2 + 1] = u.y; D[o2 + 2] = u.z; }
      const q = base + 3 * NODES * 4, set = (k: number, x: number, y: number, z: number, v: number) => { D[q + k * 4] = x; D[q + k * 4 + 1] = y; D[q + k * 4 + 2] = z; D[q + k * 4 + 3] = v; };
      set(0, w.size, w.fat, w.long, m.fade); set(1, m.jaw * 0.72, time % 4000, w.flap % 6.2831853, m.puff); set(2, m.glow, m.pulse, m.front, m.gold); set(3, m.scar, m.hue, m.garden, w.eye); set(4, m.blink, m.wide, m.drain, 0); set(5, w.gaze[0].x, w.gaze[0].y, w.gaze[0].z, 0); set(6, w.gaze[1].x, w.gaze[1].y, w.gaze[1].z, 0); set(7, w.rip.x, w.rip.y, w.rip.z, w.rip.w); set(8, 1 - 0.6 * m.tuck, m.tuck, 0, 0);
    }
    this.tex.needsUpdate = true; this.order.sort((p, q) => p.d - q.d); let nh = 0, nl = 0;
    // Far to near for the thin parts, which are laid one over another.
    for (const { row, lo, mesh } of this.meshes) { const A = row.array as Float32Array; let n = 0; for (let k = this.order.length - 1; k >= 0; k--) { const o = this.order[k]!; if (o.w.hidden || o.w.mood.fade <= 0.01) continue; const hi = k < this.fine && o.d < 3.2; if (hi === lo) continue; A[n++] = o.i; } mesh.geometry.instanceCount = n; mesh.visible = n > 0; row.needsUpdate = true; if (lo) nl = n; else nh = n; }
    void nh; void nl;
  }
  dispose() { this.solid.removeFromParent(); this.thin.removeFromParent(); for (const q of this.bin) q.dispose(); this.whales.length = 0; this.order.length = 0; }
}
