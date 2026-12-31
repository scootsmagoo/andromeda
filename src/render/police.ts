import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { Faction } from '../universe/civ';
import type { KitUniforms } from './citykit';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { FLASH, STYLES, policeShape, type ShapeKind } from './police-shapes';

/** Cars are half made of dents by the end. As `Dents` in citytraffic.ts, which these are put in the same way by. */
export interface Wear { front: number; rear: number; left: number; right: number; burnt: number }
/** 0 dark, 1 on the road, 2 flashing. */
export type Lamps = 0 | 1 | 2;
const ROOM: Record<ShapeKind, number> = { car: 14, drone: 4, ship: 2, barrier: 8, spikes: 2 };
const NONE: Wear = { front: 0, rear: 0, left: 0, right: 0, burnt: 0 };

/** Everything the police of one town drive, fly and put across the road: one material, and one draw for each sort of thing. */
export class PoliceFleet {
  readonly group = new THREE.Group();
  readonly flash: readonly [Rgb, Rgb];
  private mat: THREE.MeshStandardMaterial;
  private sets = new Map<ShapeKind, { mesh: THREE.InstancedMesh; dent: THREE.InstancedBufferAttribute; fx: THREE.InstancedBufferAttribute; n: number }>();
  private m = new THREE.Matrix4(); private one = new THREE.Vector3(1, 1, 1); private rel = new THREE.Vector3();

  constructor(body: PlanetBody, kit: KitUniforms, faction: Faction) {
    this.flash = FLASH[faction.style];
    const [a, b] = this.flash, style = STYLES.indexOf(faction.style);
    this.mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.4 }), body.lit, {
      key: 'police', uniforms: { uClock: kit.uClock, uDetail: kit.uDetail, uCLight: kit.uCLight, uHull: { value: new THREE.Color(...faction.hull) }, uTrim: { value: new THREE.Color(...faction.trim) }, uA: { value: new THREE.Color(...a) }, uB: { value: new THREE.Color(...b) }, uStyle: { value: style } },
      vertPars: /* glsl */ `
        attribute vec3 aCol, aBit; attribute vec4 aDent, aFx; uniform float uClock; varying vec3 vL, vCol; flat varying float vBit; flat varying vec4 vDent, vFx; varying float vFar;
        // Swings on its hinge, then is knocked in with the rest of the car.
        vec3 ajar(vec3 p, inout vec3 n) {
          if (abs(aBit.y) < 0.5 || aFx.w < 0.01) return p;
          float a = aBit.y * aFx.w * 1.15, c = cos(a), s = sin(a); vec2 h = vec2(aBit.y * 1.0, aBit.z), q = p.xz - h; mat2 R = mat2(c, s, -s, c);
          p.xz = h + R * q; n.xz = R * n.xz; return p;
        }
        vec3 crumple(vec3 p, inout vec3 n) {
          float f = aDent.x, b = aDent.y, l = aDent.z, r = aDent.w, s = aFx.z * 40.0;
          if (f + b + r + l < 0.01) return p;
          vec3 w = vec3(sin(p.y * 3.7 + p.z * 2.1 + s), sin(p.x * 3.1 + p.z * 2.9 + s * 1.7), sin(p.x * 3.9 + p.y * 3.3 + s * 2.3)), q = p;
          float kf = f * smoothstep(0.7, 2.5, p.z), kb = b * smoothstep(-0.9, -2.5, p.z), kr = r * smoothstep(0.25, 1.0, p.x) * (0.75 + 0.35 * w.y), kl = l * smoothstep(0.25, 1.0, -p.x) * (0.75 + 0.35 * w.y);
          q.z += -kf * (0.5 + 0.2 * w.x) + kb * (0.46 + 0.18 * w.x); q.x += -kr * 0.34 + kl * 0.34 + (kf + kb) * 0.13 * w.z; q.y += (kf + kb) * 0.13 * w.y - (kr + kl) * 0.05 * w.x;
          n = normalize(n + w * min(1.0, kf + kb + kr + kl) * 0.32); return q;
        }`,
      vertNormal: 'vec3 pq = ajar(position, objectNormal); pq = crumple(pq, objectNormal); vL = position; vCol = aCol; vBit = aBit.x; vDent = aDent; vFx = aFx;',
      vertBegin: 'transformed = pq; vFar = length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz);',
      fragPars: /* glsl */ `
        uniform float uClock, uStyle; uniform vec3 uCLight, uHull, uTrim, uA, uB; uniform sampler2D uDetail; varying vec3 vL, vCol; flat varying float vBit; flat varying vec4 vDent, vFx; varying float vFar; float pRough, pMetal; vec3 pGlow;
        float line1(float d, float w) { float f = fwidth(d) + 1e-4; return 1.0 - smoothstep(w, w + f, abs(d)); }
        float over1(float d) { float f = fwidth(d) + 1e-4; return smoothstep(-f, f, d); }
        /** What each house paints on its police. */
        vec3 livery(vec3 p, vec3 d, float night) {
          float x = abs(p.x);
          if (uStyle < 0.5) {
            // Cream over brown, with a brass line where they meet and the lamp of the Compact on the door.
            vec3 c = mix(vec3(0.075, 0.042, 0.026), vec3(0.62, 0.54, 0.4), over1(p.y - 0.96)); float g = line1(p.y - 0.955, 0.022), r = length(vec2(p.z - 0.2, p.y - 0.7));
            g = max(g, step(0.9, x) * (line1(r - 0.17, 0.014) + (1.0 - over1(r - 0.05)) + line1(p.z - 0.2, 0.012) * step(r, 0.17) + line1(p.y - 0.7, 0.012) * step(r, 0.17)));
            pMetal = min(1.0, g) * 0.9; return mix(c, vec3(0.7, 0.44, 0.16), min(1.0, g));
          }
          if (uStyle < 1.5) {
            // Two rows of blocks down the side, in step on both.
            vec2 q = vec2(p.z / 0.46, (p.y - 0.52) / 0.16); float in1 = step(0.0, q.y) * step(q.y, 2.0) * step(abs(p.z), 2.2) * step(0.7, x), k = step(0.5, fract((floor(q.x) + floor(q.y)) * 0.5));
            vec3 c = mix(vec3(0.7, 0.72, 0.74), mix(vec3(0.02, 0.07, 0.3), vec3(0.62, 0.78, 0.1), k), in1);
            c = mix(c, vec3(0.02, 0.06, 0.24), step(p.y, 0.86) * 0.0 + step(x, 0.34) * step(0.0, p.z) * step(0.82, x / 0.34) * step(0.55, p.y)); return c;
          }
          if (uStyle < 2.5) {
            // Whatever paint there was, and stripes so that nobody can say they did not see it.
            float rust = smoothstep(0.52, 0.72, d.r * 0.6 + d.b * 0.5 + 0.15 * (1.0 - p.y)), s = step(0.5, fract((p.z + p.y) * 1.5)), door = step(0.9, x) * step(-0.62, p.z) * step(p.z, 0.72);
            vec3 c = p.z > 1.0 ? vec3(0.17, 0.26, 0.24) : p.z < -0.9 ? vec3(0.3, 0.27, 0.2) : vec3(0.2, 0.3, 0.28); c = mix(c, mix(vec3(0.025), vec3(0.75, 0.3, 0.03), s), max(door, step(p.z, -2.55)));
            pRough = 0.6; return mix(c, vec3(0.2, 0.075, 0.03) * (0.6 + d.g), rust * 0.85);
          }
          if (uStyle < 3.5) {
            // Dark glass, with light let into the edges of it.
            float e = max(line1(p.y - 0.66 - 0.1 * sin(p.z * 0.9), 0.012), line1(abs(p.z) - 1.9 + p.y * 0.5, 0.012) * step(0.4, p.y)), t = 0.5 + 0.5 * sin(p.z * 1.7 - uClock * 2.0);
            pGlow += uCLight * e * (0.15 + 0.85 * night) * (0.35 + 1.1 * t * vFx.y * 0.5); pRough = 0.12; return mix(vec3(0.035, 0.022, 0.075), vec3(0.25, 0.2, 0.45), over1(1.15 - x - p.y * 0.4) * 0.35);
          }
          if (uStyle > 4.5) {
            // Black, waxed, with a red band and three chins in white on the door.
            float band = over1(0.05 - abs(p.y - 0.9)), w = p.z - 0.05, k = p.y - 0.52 - abs(w) * 0.55, mark = step(0.85, x) * step(abs(w), 0.17) * step(0.0, k) * step(k, 0.24) * step(0.45, fract(k / 0.08));
            pRough = 0.14; return mix(mix(vec3(0.013, 0.013, 0.015), vec3(0.42, 0.01, 0.016), band), vec3(0.8, 0.76, 0.72), mark);
          }
          // Grown green, with a pale sash. The veins are its own idea.
          float sash = over1(0.2 - abs(p.z - 0.1 + (p.y - 0.7) * 0.7)), v = line1(fract(p.z * 1.6 + x * 1.1 + sin(p.y * 5.0) * 0.1) - 0.5, 0.03) * 0.5;
          return mix(mix(vec3(0.06, 0.17, 0.045), vec3(0.02, 0.075, 0.02), v + 0.4 * d.r), vec3(0.6, 0.55, 0.36), sash);
        }`,
      color: /* glsl */ `
        {
          vec3 q = -vViewPosition - uPC, d = texture2D(uDetail, vL.zy * 0.21 + vL.xx * 0.13).rgb; float night = 1.0 - smoothstep(-0.05, 0.12, dot(q, uSunV) / length(q)), b = vBit, lit = step(0.5, vFx.y), flash = step(1.5, vFx.y);
          pRough = 0.32; pMetal = 0.0; pGlow = vec3(0.0); vec3 c = vCol; float glass = step(abs(b - 1.0), 0.5), big = step(1.2, vFx.x);
          if (b < 0.5) c = livery(vL * (big > 0.5 ? vec3(0.62, 0.72, 0.68) : vec3(1.0)) + vec3(0.0, big > 0.5 ? 0.78 : 0.0, 0.0), d, night) * (0.86 + 0.28 * d.r);
          else if (glass > 0.5) { c = vec3(0.014, 0.018, 0.022); pRough = 0.06; pGlow = vec3(0.3, 0.6, 0.8) * 0.03 * lit * night; }
          else if (b < 2.5) { c *= 0.8 + 0.4 * d.g; pRough = 0.7; }
          else if (b < 3.5) { c = vec3(0.5); pGlow = vec3(1.0, 0.94, 0.84) * mix(3.0, 9.0, night) * lit * (1.0 - step(0.55, vDent.x)); pRough = 0.15; }
          else if (b < 4.5) { c = vec3(0.25, 0.01, 0.01); pGlow = vec3(1.0, 0.05, 0.025) * mix(1.0, 3.0, night) * lit * (1.0 - step(0.55, vDent.y)); }
          else if (b < 6.5) {
            // Two quick ones, then the other side's turn.
            float t = fract(uClock * 1.55 + vFx.z), side = b < 5.5 ? t : fract(t + 0.5), on = flash * step(side, 0.42) * step(0.25, fract(side * 7.1 + 0.25)); c = (b < 5.5 ? uA : uB) * 0.35 + 0.02; pRough = 0.12;
            pGlow = (b < 5.5 ? uA : uB) * (on * 26.0 + 0.12 * lit) + vec3(1.0) * on * 1.6;
          }
          else if (b < 7.5) { c = vec3(0.02); pGlow = uCLight * 0.9 * lit * mix(1.0, 0.5, night); }
          else if (b < 8.5) { c *= 0.75 + 0.5 * d.r; pMetal = 0.9; pRough = 0.3 + 0.3 * d.g; }
          else if (b < 9.5) { c *= 0.82 + 0.36 * d.r; pRough = 0.45; }
          else if (b < 10.5) { c = vec3(0.4); pGlow = vec3(0.86, 0.94, 1.0) * mix(2.0, 14.0, step(1.5, vFx.y)) * lit; pRough = 0.1; }
          else { float r = length(vL.xz), a = atan(vL.z, vL.x); c = vec3(0.02 + 0.03 * step(0.7, fract(a * 0.955 + uClock * 9.0 * lit))); pRough = 0.6; }
          float hurt = clamp(vDent.x * smoothstep(0.9, 2.4, vL.z) + vDent.y * smoothstep(-0.9, -2.4, vL.z) + vDent.w * smoothstep(0.5, 1.0, vL.x) + vDent.z * smoothstep(0.5, 1.0, -vL.x), 0.0, 1.0);
          float scar = smoothstep(0.55, 0.8, hurt * 0.75 + 0.35 * sin(vL.y * 31.0 + sin(vL.z * 9.0) * 2.0) * sin(vL.z * 3.7 + vL.x * 5.0 + vFx.z * 30.0)); c = mix(c, vec3(0.2, 0.19, 0.18), scar * (1.0 - glass));
          if (glass > 0.5 && hurt > 0.35) c = mix(c, vec3(0.3, 0.34, 0.35), 0.7 * step(0.86, abs(sin(vL.x * 17.0 + sin(vL.z * 13.0) * 3.0) * cos(vL.z * 11.0 + vL.y * 19.0))));
          float burnt = fract(vFx.x); c = mix(c, vec3(0.012, 0.011, 0.01) + 0.03 * d.r * d.r, burnt * 0.94); pRough = mix(pRough, 0.95, burnt); pGlow *= 1.0 - burnt; pMetal *= 1.0 - burnt;
          diffuseColor.rgb = c;
        }`,
      rough: 'roughnessFactor = pRough;', emissive: 'totalEmissiveRadiance += pGlow;',
    });
    const base = this.mat.onBeforeCompile;
    this.mat.onBeforeCompile = (s, r) => { base.call(this.mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = pMetal;'); };
    this.style = faction.style;
  }
  private style: Faction['style'];
  /** Makes the shapes one at a time, so that no frame has to make them all. They are there with nobody in them from then on, so that the card has seen the paint before anybody calls the police. */
  *make(): Generator<void, void> {
    for (const kind of ['car', 'drone', 'barrier', 'spikes', 'ship'] as const) {
      const g = policeShape(kind, this.style), n = ROOM[kind], at = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute, dent = at(), fx = at(), mesh = new THREE.InstancedMesh(g, this.mat, n);
      g.setAttribute('aDent', dent); g.setAttribute('aFx', fx);
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.sets.set(kind, { mesh, dent, fx, n: 0 });
      this.group.add(mesh);
      yield;
    }
  }
  get ready() { return this.sets.size === 5; }
  /** Where everything below is measured from, planet axes. Call first thing in a frame. */
  begin(at: THREE.Vector3) { this.group.position.copy(at); for (const s of this.sets.values()) s.n = 0; }
  /** One of them, planet axes. `door` 0 shut to 1 open. */
  put(kind: ShapeKind, pos: THREE.Vector3, quat: THREE.Quaternion, seed: number, lamps: Lamps, wear: Wear | null = null, door = 0) {
    const s = this.sets.get(kind);
    if (!s || s.n >= ROOM[kind]) return;
    const w = wear ?? NONE, i = s.n++;
    s.mesh.setMatrixAt(i, this.m.compose(this.rel.copy(pos).sub(this.group.position), quat, this.one));
    // The whole number says the paint is stretched over something bigger than a car.
    s.dent.setXYZW(i, w.front, w.rear, w.left, w.right); s.fx.setXYZW(i, Math.min(0.99, w.burnt) + (kind === 'ship' ? 2 : 0), lamps, seed % 1, door);
  }
  end() { for (const s of this.sets.values()) { s.mesh.count = s.n; if (s.n) { s.mesh.instanceMatrix.needsUpdate = s.dent.needsUpdate = s.fx.needsUpdate = true; } } }
  /** Which of the two lamps is lit just now, as the shader has it: 0 neither, else 1 or 2. */
  static beat(clock: number, seed: number): 0 | 1 | 2 {
    const t = (((clock % 3600) * 1.55 + (seed % 1)) % 1 + 1) % 1, on = (s: number) => s < 0.42 && (s * 7.1 + 0.25) % 1 >= 0.25;
    return on(t) ? 1 : on((t + 0.5) % 1) ? 2 : 0;
  }
  dispose() { this.group.removeFromParent(); for (const s of this.sets.values()) { s.mesh.geometry.dispose(); s.mesh.dispose(); } this.sets.clear(); this.mat.dispose(); }
}
