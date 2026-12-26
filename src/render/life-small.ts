import * as THREE from 'three';
import { TAU, smoothstep, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import type { Life } from './life';
import { Species, awake, vp, vx, vy, vz, type Coat, type Hours, type Swarm } from './life-core';
import { tangents, type Cell } from './life-mesh';
import { FX_DEPTH, SKIN_BEGIN } from './life-skin';

// The very small. Placed once per patch of ground, then moved entirely by their shaders.

abstract class Motes extends Species {
  protected list: { key: string; d: number; at: THREE.Vector3; up: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; ge: number; gn: number; count: number; seed: number; off: number[] }[] = [];
  protected swarm!: Swarm;
  private stale = true;
  private anchorAt = -1;
  protected abstract readonly count: [number, number];
  protected abstract readonly often: number;
  protected high: [number, number] = [0, 0];
  protected readonly exact: boolean = false;
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(this.often)) return;
    const { life } = this, R = life.R, q = life.site(c.dir);
    if ((life.sea && q.h < 0.8) || q.slope > 0.8 || q.urban > 0.3 || (life.lush && q.green < 0.12)) return;
    const [e, n] = tangents(c.dir), r = this.size * 0.4;
    const a = life.height(vp.copy(c.dir).multiplyScalar(R).addScaledVector(e, r).normalize()), b = life.height(vp.copy(c.dir).multiplyScalar(R).addScaledVector(n, r).normalize());
    const it = { key: c.key, d: 0, at: c.dir.clone().multiplyScalar(R + q.h), up: c.dir, e, n, ge: (a - q.h) / r, gn: (b - q.h) / r, count: rng.int(...this.count), seed: rng.seed(), off: [] as number[] };
    // Those the height of a grass seed need better than an average slope.
    if (this.exact) { const h = this.size * 0.5, g = new Rng(it.seed); for (let k = 0; k < it.count; k++) { const x = g.range(-h, h), z = g.range(-h, h); g.next(); g.next(); g.next(); g.next(); g.next(); it.off.push(life.height(vp.copy(it.at).addScaledVector(e, x).addScaledVector(n, z).normalize()) - q.h - x * it.ge - z * it.gn); } }
    this.list.push(it);
    this.stale = true;
  }
  protected drop(key: string) {
    const n = this.list.length;
    this.list = this.list.filter((p) => p.key !== key);
    if (n !== this.list.length) this.stale = true;
  }
  update(_dt: number, _time: number, f: THREE.Vector3) {
    const on = awake(this.hours, this.life.mu);
    this.swarm.mesh.visible = on > 0.03 && this.list.length > 0;
    this.closest = this.list.length ? 0 : 1e9;
    if (!this.stale && this.anchorAt === this.life.anchors) return;
    this.stale = false; this.anchorAt = this.life.anchors;
    for (const c of this.list) c.d = c.at.distanceTo(f);
    this.list.sort((a, b) => a.d - b.d);
    let i = 0;
    for (const c of this.list) {
      const rng = new Rng(c.seed), h = this.size * 0.5;
      vx.copy(c.e); vy.copy(c.up); vz.crossVectors(vx, vy);
      for (let k = 0; k < c.count && i < this.swarm.max; k++, i++) {
        const x = rng.range(-h, h), z = rng.range(-h, h);
        vp.copy(c.at).addScaledVector(c.e, x).addScaledVector(c.n, z).addScaledVector(c.up, x * c.ge + z * c.gn + rng.range(...this.high) + (c.off[k] ?? 0));
        this.life.place(this.swarm, i, 1);
        this.swarm.pose.setXYZW(i, rng.next(), rng.next(), rng.next(), rng.next());
      }
    }
    const v = this.swarm.mesh.visible;
    this.life.flush(this.swarm, i);
    this.swarm.mesh.visible = v && i > 0;
  }
  each(cb: (p: THREE.Vector3) => void) {
    if (this.swarm.mesh.visible) for (const c of this.list) cb(c.at);
  }
}

const FLUTTER_VERT = /* glsl */ `
  attribute vec4 aPose; varying vec3 vOP, vON; varying vec4 vX; uniform float uSpan, uTime;
  vec3 way(float t, vec4 s) { t = t * (0.5 + 0.3 * s.x) + s.y * 90.0; return vec3(sin(t * 0.7) * 2.2 + sin(t * 1.9 + s.z * 6.0) * 0.8, 0.9 + 0.5 * sin(t * 0.9 + s.w * 9.0) + 0.16 * sin(t * 6.0) + s.z * 0.6, cos(t * 0.6 + s.x * 5.0) * 2.2 + cos(t * 2.3) * 0.7); }
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = vec3(0.0, 1.0, 0.0); vX = aPose;
    vec3 a = way(uTime, aPose), f = way(uTime + 0.1, aPose) - a; f.y *= 0.4; f = normalize(f); vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), v = cross(f, r);
    float b = 0.25 + 1.05 * sin(uTime * (17.0 + 6.0 * aPose.x) + aPose.y * 60.0) * smoothstep(-0.8, -0.2, sin(uTime * 1.3 + aPose.z * 40.0)), s = sign(p.x), w = abs(p.x);
    p.x = s * w * cos(b); p.y += w * sin(b); n = vec3(-s * sin(b), cos(b), 0.0);
    p *= uSpan * (0.7 + 0.6 * aPose.w); p = a + r * p.x + v * p.y + f * p.z; n = r * n.x + v * n.y + f * n.z;
  }`;
const FLUTTER_COLOR = /* glsl */ `
  {
    ${SKIN_BEGIN}
    float w = abs(vOP.x), e = length(vec2(w, vOP.z * 0.8)), body = smoothstep(0.05, 0.03, w);
    vec3 c = mix(uGlowC, uCC, step(0.55, vX.x) * 0.75); c = mix(c, uCB * 0.25, smoothstep(0.55, 0.78, e + 0.1 * sin(vOP.z * 24.0)));
    c = mix(c, uCC, smoothstep(0.09, 0.05, length(vec2(w - 0.52, vOP.z - 0.3))));
    diffuseColor.rgb = mix(c * 0.6, vec3(0.02), body);
  }`;

/** Butterflies, near enough. */
export class Flutters extends Motes {
  readonly size = 15;
  readonly range = 44;
  protected readonly count: [number, number] = [1, 4];
  protected readonly often = 0.75;
  constructor(life: Life, coat: Coat, span: number, note: string, salt: number, hours: Hours = 'day') {
    super(life, 'flutter', note, hours, salt);
    const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [];
    // Fore and hind wing each side, a sliver of a body.
    for (const s of [-1, 1]) {
      const o = pos.length / 3;
      pos.push(0, 0, 0.12, s * 0.45, 0, 0.62, s * 0.85, 0, 0.5, s * 0.72, 0, 0.12, s * 0.42, 0, -0.02, 0, 0, -0.08, s * 0.62, 0, -0.22, s * 0.5, 0, -0.55, s * 0.2, 0, -0.5);
      idx.push(o, o + 1, o + 4, o + 1, o + 2, o + 3, o + 1, o + 3, o + 4, o, o + 4, o + 5, o + 4, o + 6, o + 5, o + 6, o + 7, o + 5, o + 7, o + 8, o + 5);
    }
    const o = pos.length / 3;
    pos.push(0, 0.04, 0.28, 0.035, 0, 0, -0.035, 0, 0, 0, 0.0, -0.4);
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    this.swarm = life.swarm(g, life.skin('flutter', FLUTTER_VERT, FLUTTER_COLOR, coat, 2, new THREE.Vector4(), { uSpan: { value: span } }, { pars: 'float skSun;', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(0.0, -dot(normal, uSunV)) * 0.2;', side: THREE.DoubleSide }), 70, null, false);
  }
}

const HOP_VERT = /* glsl */ `
  attribute vec4 aPose; varying vec3 vOP, vON; varying vec4 vX; uniform float uSpan, uTime;
  vec2 spot(float n, vec4 s) { return vec2(sin(n * 12.9898 + s.x * 78.2), sin(n * 39.425 + s.y * 51.7)) * 0.7; }
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = aPose;
    float T = 5.0 + 6.0 * aPose.z, t = uTime / T + aPose.w * 9.0, k = floor(t), h = clamp((fract(t) - 0.88) / 0.12, 0.0, 1.0);
    vec2 a = spot(k, aPose), b = spot(k + 1.0, aPose), d = normalize(b - a), q = mix(a, b, h);
    float y = 4.0 * h * (1.0 - h) * 0.55;
    p *= uSpan * (0.7 + 0.6 * aPose.x); vec3 f = normalize(vec3(d.x, (0.5 - h) * step(0.001, h) * 1.4, d.y)), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), v = cross(f, r);
    p = vec3(q.x, y + 0.015, q.y) + r * p.x + v * p.y + f * p.z; n = r * n.x + v * n.y + f * n.z;
  }`;

/** Ground insects that would rather be somewhere else, one jump at a time. */
export class Hoppers extends Motes {
  readonly size = 5;
  readonly range = 13;
  protected readonly count: [number, number] = [2, 6];
  protected readonly often = 0.8;
  protected override readonly exact = true;
  constructor(life: Life, coat: Coat, span: number, note: string, salt: number) {
    super(life, 'hopper', note, 'any', salt);
    const g = new THREE.BufferGeometry(), pos: number[] = [], nrm: number[] = [], idx: number[] = [];
    const ring = [[-0.62, 0.03, 0.12], [-0.3, 0.12, 0.12], [0.1, 0.15, 0.14], [0.38, 0.14, 0.17], [0.56, 0.05, 0.16]] as const;
    ring.forEach(([z, r, y]) => { for (let j = 0; j < 7; j++) { const a = (j / 7) * TAU; pos.push(Math.cos(a) * r, y + Math.sin(a) * r, z); nrm.push(Math.cos(a), Math.sin(a), z * 0.6); } });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { const a = i * 7 + j, b = i * 7 + ((j + 1) % 7); idx.push(a, b, a + 7, b, b + 7, a + 7); }
    const leg = (x: number, z: number, kx: number, ky: number, kz: number, fx: number, fz: number) => {
      const o = pos.length / 3;
      for (const [a, b, c] of [[x, 0.12, z], [x, 0.17, z], [kx, ky, kz], [kx, ky + 0.045, kz], [fx, 0, fz]] as const) { pos.push(a, b, c); nrm.push(Math.sign(x), 0.4, 0); }
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o, o + 2, o + 1, o + 1, o + 2, o + 3, o + 2, o + 4, o + 3);
    };
    for (const s of [-1, 1]) { leg(s * 0.1, 0.0, s * 0.24, 0.42, -0.35, s * 0.26, -0.62); leg(s * 0.1, 0.18, s * 0.3, 0.2, 0.2, s * 0.36, 0.14); leg(s * 0.1, 0.34, s * 0.27, 0.2, 0.42, s * 0.3, 0.52); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    this.swarm = life.swarm(g, life.skin('hopper', HOP_VERT, `{ ${SKIN_BEGIN} vec3 c = mix(uCA, uCB, smoothstep(0.1, 0.5, sin(vOP.z * 22.0))); diffuseColor.rgb = mix(c, uGlowC * 0.5, step(0.6, vX.y) * 0.4) * (0.6 + sk1.r); }`, coat, 3, new THREE.Vector4(), { uSpan: { value: span } }, {}), 70, null, false);
  }
}

const FLY_VERT = /* glsl */ `
  attribute vec4 aPose; uniform float uTime, uOn; varying vec3 vP; varying vec3 vS;
  void main() {
    float t = uTime * (0.25 + 0.2 * aPose.x) + aPose.y * 90.0;
    vec3 p = vec3(sin(t) * 1.6 + sin(t * 2.7) * 0.5, sin(t * 1.3 + aPose.z * 6.0) * 0.4, cos(t * 0.8) * 1.6 + sin(t * 2.1) * 0.5);
    vec4 q = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    // Never thinner than a pixel, only dimmer.
    float want = 0.1, least = -q.z * 0.0032, r = max(want, least), blink = smoothstep(0.1, 0.75, sin(uTime * (0.9 + aPose.w * 0.8) + aPose.x * 60.0));
    q.xy += position.xy * r; vP = q.xyz; vS = vec3(position.xy, uOn * blink * min(1.0, want * want / (least * least) * 1.6)); gl_Position = projectionMatrix * q;
  }`;
const FLY_FRAG = /* glsl */ `
  varying vec3 vP; varying vec3 vS; uniform vec3 uTint;
  ${FX_DEPTH}
  void main() { float r = length(vS.xy); if (r > 1.0) discard; float a = (exp(-r * r * 5.0) * 0.4 + exp(-r * r * 60.0) * 2.6) * (1.0 - r) * vS.z * clearOf(-vP.z, 0.15) * smoothstep(0.4, 1.2, -vP.z); gl_FragColor = vec4(uTint * a, 0.0); }`;

/** Lights that go on and off by themselves. */
export class Fireflies extends Motes {
  readonly size = 26;
  readonly range = 105;
  protected readonly count: [number, number] = [14, 34];
  protected readonly often = 0.9;
  private on = { value: 0 };
  constructor(life: Life, tint: Rgb, note: string, salt: number) {
    super(life, 'firefly', note, 'night', salt);
    this.high = [0.5, 2.8];
    const m = new THREE.ShaderMaterial({
      vertexShader: FLY_VERT, fragmentShader: FLY_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { ...life.world.pipe.depthUniforms, uTime: life.time, uOn: this.on, uTint: { value: new THREE.Color(...tint).multiplyScalar(3.2) } },
    });
    life.trash.push(m);
    this.swarm = life.swarm(new THREE.PlaneGeometry(2, 2), m, 900, null, true);
  }
  override update(dt: number, time: number, f: THREE.Vector3) {
    super.update(dt, time, f);
    this.on.value = smoothstep(0, 1, awake('night', this.life.mu));
  }
}
