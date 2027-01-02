import * as THREE from 'three';
import { clamp } from '../../core/math';
import type { Block, CityLayout } from '../../universe/citylayout';
import { faceDir } from '../../universe/cubesphere';
import { isPrime, knotOf } from '../../universe/capital';
import type { Faction } from '../../universe/civ';
import type { PlanetBody } from '../planet';
import { LIT_PARS } from '../shaders/common';
import type { World } from '../world';

/**
 * What a city world has in the air that is seen from further off than a car is drawn: lanes of traffic as rivers
 * of light, lamps on the heads of towers, searchlights. Three draw calls, all moved by the card.
 */

const AVENUE = 8, BOULEVARD = 32, CELLS = 40;
/** Where the real air cars fly (render/citytraffic.ts), so that a river turns into cars as one comes near. */
const LEVELS = { avenue: [36, 64], boulevard: [44, 78, 130, 215], mile: [290, 360, 450] } as const;
/** A tower's head: place in planet axes, height, and dice. */
interface Head { x: number; y: number; z: number; t: number; h: number }

const VERT = (pars: string, body: string) => `#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform float uTime, uNight, uPx; uniform vec3 uUp;\n${pars}\nvoid main() {\n${body}\n#include <logdepthbuf_vertex>\n}`;
const FRAG = (pars: string, body: string) => `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float uTime, uNight, uPx;\n${LIT_PARS}\n${pars}\nvoid main() {\n#include <logdepthbuf_fragment>\n${body}\n}`;
const QUAD = (y0: number) => [-1, y0, 0, 1, y0, 0, 1, 1, 0, -1, 1, 0];

/** Where a point is on the grid of any face of the cube, over the edge of it too, as `dirToFace` has it for its own. */
function beside(face: number, p: THREE.Vector3): { face: number; u: number; v: number } | null {
  const { x, y, z } = p, [m, a, b] = face === 0 ? [x, -z, y] : face === 1 ? [-x, z, y] : face === 2 ? [y, x, -z] : face === 3 ? [-y, x, z] : face === 4 ? [z, x, y] : [-z, -x, y]; if (m < p.length() * 0.3) return null; return { face, u: Math.atan(a / m) * (4 / Math.PI), v: Math.atan(b / m) * (4 / Math.PI) };
}
export class Skyline {
  readonly group = new THREE.Group();
  private u: Record<string, THREE.IUniform>;
  private mats: THREE.ShaderMaterial[] = [];
  private lanes: THREE.Mesh; private lamps: THREE.Mesh; private beams: THREE.Mesh;
  private heads = new Map<number, Head[]>();
  private dirty = false; private wait = 0;
  private at = new THREE.Vector3(1e12, 0, 0);
  private laying: Generator<void, void> | null = null;
  private ground = new Map<number, number>();
  private far: number; private near: number;

  constructor(private world: World, private body: PlanetBody, private L: CityLayout, f: Faction, cars: number) {
    const k = { low: 0.55, medium: 0.8, high: 1 }[world.quality] * world.lean;
    this.far = 34_000 * k; this.near = 15_000 * k;
    this.u = { ...body.lit, uTime: { value: 0 }, uNight: { value: 0 }, uPx: { value: 0.0015 }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uCars: { value: cars }, uFar: { value: this.far }, uTint: { value: new THREE.Color(...f.light) } };
    const mesh = (vert: string, frag: string) => {
      const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
      const q = new THREE.Mesh(new THREE.InstancedBufferGeometry(), m); q.frustumCulled = false; q.visible = false; q.renderOrder = 3; this.mats.push(m); this.group.add(q); return q;
    };
    // A strip along the lane, as wide as two rows of cars or as a pixel, whichever is more. Left and right of it go opposite ways.
    this.lanes = mesh(VERT(`attribute vec3 aA, aB; attribute vec2 aC; uniform float uCars, uFar; varying vec4 vQ; varying vec3 vW, vP;`, `
      vec3 a = (modelViewMatrix * vec4(aA, 1.0)).xyz, b = (modelViewMatrix * vec4(aB, 1.0)).xyz, D = b - a;
      float s = position.y * 0.5 + 0.5; if (a.z > -2.0 && b.z < -2.0) { float c = (a.z + 2.0) / (a.z - b.z); s = max(s, c); } if (b.z > -2.0 && a.z < -2.0) { float c = (a.z + 2.0) / (a.z - b.z); s = min(s, c); }
      vec3 p = a + D * s, d = D / max(length(D), 1e-3), S = cross(d, p); float l = length(S), r = length(p), w = max(8.0, r * uPx * 1.25); S = l > 1e-3 ? S / l : vec3(1.0, 0.0, 0.0);
      vec3 up = normalize((modelViewMatrix * vec4(uUp, 0.0)).xyz); float hand = dot(S, cross(d, up)) < 0.0 ? -1.0 : 1.0;
      vQ = vec4(s * ${CELLS}.0, position.x, hand, aC.x); vP = p;
      // How strong it is, how much one sees of its lamps from ahead, and how broad a pixel is beside it.
      vW = vec3((aC.y > 1.5 ? smoothstep(60.0, 500.0, r) : smoothstep(uCars * 0.55, uCars * 1.05, r)) * (1.0 - smoothstep(uFar * 0.72, uFar, r)) * exp(-r / 24000.0) * sqrt(8.0 / w) * aC.y, dot(d, p / max(r, 1.0)), 0.0);
      vec4 v = vec4(p + S * position.x * w, 1.0); gl_Position = projectionMatrix * v;`),
    FRAG(`varying vec4 vQ; varying vec3 vW, vP; uniform vec3 uTint; float h(float n) { return fract(sin(mod(n, 2048.0) * 12.9898) * 43758.5453); }`, `
      if (vW.x < 0.002) discard; float way = (vQ.y > 0.0 ? 1.0 : -1.0) * vQ.z, x = vQ.x + vQ.w - way * uTime * 1.15, id = floor(x), f = x - id, w = max(fwidth(vQ.x), 1e-4), n = h(id + way * 311.0);
      float sg = max(0.055, w * 0.75), e = (f - 0.3 - 0.4 * n) / sg, dot_ = n > 0.3 ? exp(-e * e) * min(1.0, 0.075 / sg + 0.25) : 0.0, c = mix(dot_, 0.2, smoothstep(0.35, 1.1, w));
      float y = abs(vQ.y) - 0.45, across = exp(-y * y * 14.0), ahead = smoothstep(-0.35, 0.35, -way * vW.y);
      vec3 up = normalize(vP - uPC), E = sunAt(vP), lamp = mix(vec3(0.85, 0.1, 0.035), mix(vec3(1.35, 1.2, 0.95), uTint, 0.08), ahead);
      gl_FragColor = vec4((lamp * mix(0.0, 1.5, uNight) + E * 0.018 * (1.0 - uNight)) * c * across * vW.x, 0.0);`));
    // Red for most, white for the tallest; they blink each in its own time and are never less than a pixel.
    this.lamps = mesh(VERT(`attribute vec4 aA; attribute float aB; varying vec2 vQ; varying vec3 vC;`, `
      vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); float r = length(v.xyz), on = pow(0.5 + 0.5 * sin(uTime * (1.4 + aA.w) + aA.w * 40.0), 6.0), tall = smoothstep(900.0, 1500.0, aB), w = max(4.0 + 3.0 * tall, r * uPx * 1.3);
      vC = mix(vec3(1.0, 0.06, 0.03), vec3(1.0, 0.95, 0.9), tall * step(0.5, aA.w)) * (0.18 + on) * mix(0.2, 1.5, uNight) * exp(-r / 45000.0); vQ = position.xy; v.xy += position.xy * w * (1.0 + 0.5 * uNight); gl_Position = projectionMatrix * v;`),
    FRAG('varying vec2 vQ; varying vec3 vC;', 'float r = length(vQ); if (r > 1.0) discard; gl_FragColor = vec4(vC * (smoothstep(0.4, 0.15, r) * 1.4 + 0.3 * pow(1.0 - r, 2.5)), 0.0);'));
    this.beams = mesh(VERT(`attribute vec4 aA; attribute vec3 aB; varying vec2 vQ; varying float vK;`, `
      float t = uTime * (0.05 + 0.05 * aA.w) + aA.w * 60.0, tilt = 0.28 + 0.2 * sin(t), az = aA.w * 50.0 + t * 0.7; vec3 e = normalize(cross(uUp, vec3(0.31, 0.2, 0.93))), n = cross(uUp, e), d = uUp * cos(tilt) + (e * cos(az) + n * sin(az)) * sin(tilt);
      vec3 a = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, b = (modelViewMatrix * vec4(aA.xyz + d * aB.x, 1.0)).xyz; float s = position.y; vec3 p = mix(a, b, s);
      vec3 S = cross(b - a, p); float l = length(S); S = l > 1e-3 ? S / l : vec3(1.0, 0.0, 0.0); vQ = vec2(position.x, s); vK = smoothstep(150.0, 900.0, length(a)) * exp(-length(a) / 16000.0) * aB.z;
      vec4 v = vec4(p + S * position.x * max(mix(3.0, aB.y, s), length(p) * uPx), 1.0); gl_Position = projectionMatrix * v;`),
    FRAG('varying vec2 vQ; varying float vK; uniform vec3 uTint;', 'float k = exp(-vQ.x * vQ.x * 5.0) * pow(max(1.0 - vQ.y, 0.0), 1.6) * (0.07 + 0.3 * exp(-vQ.y * 10.0)) * vK * uNight; gl_FragColor = vec4(mix(vec3(0.85, 0.9, 1.0), uTint, 0.1) * k, 0.0);'));
  }

  /** The heads of a tile of giants, as they are built: render/city.ts. Without any the tile is forgotten. */
  note(key: number, o?: Block) {
    if (!o) { if (this.heads.delete(key)) this.dirty = true; return; }
    let top = o.vols[0]; for (const v of o.vols) if (!v.wreck && v.t > (top?.t ?? 0)) top = v;
    if (!top || top.t < 420) return;
    const r = this.L.R + o.ground, a = this.heads.get(key) ?? [], { eu, ev, dir } = o, t = top.t + 3;
    a.push({ x: dir[0] * (r + t) + eu[0] * top.x + ev[0] * top.z, y: dir[1] * (r + t) + eu[1] * top.x + ev[1] * top.z, z: dir[2] * (r + t) + eu[2] * top.x + ev[2] * top.z, t, h: ((o.key >>> 0) % 997) / 997 });
    this.heads.set(key, a); this.dirty = true;
  }

  private fit(m: THREE.Mesh, at: THREE.Vector3, y0: number, n: number, attrs: Record<string, [number, number[]]>) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(QUAD(y0), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    for (const [k, [size, a]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), size));
    m.geometry.dispose(); m.geometry = g; m.position.copy(at); m.visible = n > 0;
  }

  /** Every head has a lamp; the tallest of each cluster, if it is near, a searchlight or two. */
  private crown(f: THREE.Vector3) {
    const a: number[] = [], b: number[] = [], s: number[] = [], w: number[] = [], best: (Head & { d: number })[] = [];
    for (const l of this.heads.values()) {
      let top = l[0]!; for (const h of l) { a.push(h.x - f.x, h.y - f.y, h.z - f.z, h.h); b.push(h.t); if (h.t > top.t) top = h; }
      const d = Math.hypot(top.x - f.x, top.y - f.y, top.z - f.z); if (d < this.far) best.push({ ...top, d });
    }
    best.sort((p, q) => p.d - q.d); const n = { low: 8, medium: 16, high: 24 }[this.world.quality];
    for (const h of best.slice(0, n)) for (let i = 0; i < 2; i++) { s.push(h.x - f.x, h.y - f.y, h.z - f.z, (h.h + i * 0.47) % 1); w.push(2600 + h.t, 90 + 60 * h.h, 1); }
    this.fit(this.lamps, f, -1, b.length, { aA: [4, a], aB: [1, b] }); this.fit(this.beams, f, 0, w.length / 3, { aA: [4, s], aB: [3, w] });
  }

  private high(face: number, x: number, y: number, d: readonly number[]) {
    const k = (face * 16384 + x * 2) * 16384 + y * 2; let h = this.ground.get(k);
    if (h === undefined) { if (this.ground.size > 20_000) this.ground.clear(); this.ground.set(k, (h = this.body.heightAt(new THREE.Vector3(d[0], d[1], d[2])))); }
    return h;
  }
  /** The lanes around here, a piece between two avenues at a time. */
  private *lay(f: THREE.Vector3): Generator<void, void> {
    const { L } = this, N = L.N, R = L.R, block = (R * Math.PI * 0.5) / N, K = isPrime(L) ? knotOf(L) : null, m = this.far / block; let c: { face: number; u: number; v: number }, gx = 0, gy = 0;
    const A: number[] = [], B: number[] = [], C: number[] = []; let n = 0;
    const node = (x: number, y: number) => { const d = faceDir(c.face, (x * 2) / N - 1, (y * 2) / N - 1, [0, 0, 0]); return { d, r: R + this.high(c.face, x, y, d) }; };
    const line = function* (this: Skyline, across: boolean, at: number, reach: number, levels: readonly number[], k: number, from = 0): Generator<void, void> {
      const mid = across ? gx : gy, off = Math.abs(at - (across ? gy : gx)) * block; if (off > reach) return;
      const span = Math.sqrt(reach * reach - off * off) / block, i0 = Math.max(from, Math.floor((mid - span) / AVENUE)), i1 = Math.min(N / AVENUE, Math.ceil((mid + span) / AVENUE));
      let p = i1 > i0 ? node(across ? i0 * AVENUE : at, across ? at : i0 * AVENUE) : null;
      for (let i = i0; i < i1 && p; i++) {
        const q = node(across ? (i + 1) * AVENUE : at, across ? at : (i + 1) * AVENUE);
        for (let v = 0; v < levels.length; v++) {
          const a = p.r + levels[v]! + (across ? 7 : 0), b = q.r + levels[v]! + (across ? 7 : 0);
          A.push(p.d[0] * a - f.x, p.d[1] * a - f.y, p.d[2] * a - f.z); B.push(q.d[0] * b - f.x, q.d[1] * b - f.y, q.d[2] * b - f.z); C.push(((i * CELLS + v * 577 + at * 31) % 2048 + 2048) % 2048, k);
        }
        p = q; if ((++n & 31) === 0) yield;
      }
    };
    // Where two faces of the cube meet they go on over the seam: whatever is in reach on the next face is laid from there.
    for (let face = 0; face < 6; face++) {
      const p = beside(face, f); if (!p) continue; c = p; gx = ((p.u + 1) * N) / 2; gy = ((p.v + 1) * N) / 2; if (gx < -m || gy < -m || gx > N + m || gy > N + m) continue;
      for (const across of [false, true]) { const o = across ? gy : gx; for (let i = Math.max(0, Math.ceil((o - m) / AVENUE)) * AVENUE; i <= Math.min(N, o + m); i += AVENUE) { const wide = i % BOULEVARD === 0; yield* line.call(this, across, i, wide ? this.far : this.near, wide ? LEVELS.boulevard : LEVELS.avenue, wide ? 1 : 0.7); } }
      // Over the Straight Mile it runs high, and thicker than anywhere.
      if (K && K.face === c.face) yield* line.call(this, false, K.cx + 0.5, this.far, LEVELS.mile, 1.7, Math.ceil((K.cy + 1) / AVENUE));
    }
    this.fit(this.lanes, f, -1, C.length / 2, { aA: [3, A], aB: [3, B], aC: [2, C] });
  }

  /** `f` is where the player is in planet axes, `alt` over the ground, `sun` the sine of how high the sun is. */
  update(dt: number, time: number, f: THREE.Vector3, alt: number, sun: number) {
    const u = this.u, cam = this.world.camera; (u.uUp!.value as THREE.Vector3).copy(f).normalize();
    u.uTime!.value = time % 3600; u.uNight!.value = clamp((0.1 - sun) / 0.16, 0, 1);
    u.uPx!.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, this.world.renderer.domElement.height || 800);
    this.wait -= dt;
    if (this.dirty && this.wait <= 0) { this.dirty = false; this.wait = 1.2; this.crown(f.clone()); }
    if (!this.laying && alt < this.far && this.at.distanceToSquared(f) > 1400 * 1400) { this.at.copy(f); this.laying = this.lay(f.clone()); }
    if (this.laying) { const t = performance.now(); while (performance.now() - t < 1.2) if (this.laying.next().done) { this.laying = null; break; } }
  }
  dispose() { for (const m of [this.lanes, this.lamps, this.beams]) m.geometry.dispose(); for (const m of this.mats) m.dispose(); this.group.removeFromParent(); this.heads.clear(); this.ground.clear(); }
}
