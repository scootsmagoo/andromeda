import * as THREE from 'three';
import { damp, smoothstep } from '../../../core/math';
import { LAMPS as MOST } from '../../../render/lit';
import { Heaven, type RealmBase, type StrangeCtx } from '../kit';
import { CM } from './kit3';
import { BULB, type Look } from './look';
import type { Solids } from './solids';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SKY = /* glsl */ `
  vec3 c = vec3(0.006, 0.009, 0.022); float a = 0.5 + 0.5 * sin(d.x * 2.1 + 1.3 * sin(d.y * 2.7 + d.z)), b = 0.5 + 0.5 * sin(d.z * 3.1 + 1.7 * sin(d.x * 1.9 - d.y * 2.2)), v = exp(-8.0 * abs(d.y * 0.8 + d.x * 0.35 + 0.12 * sin(d.z * 5.0)));
  float n = cloud(d * 3.0); c += vec3(0.05, 0.045, 0.11) * v * (0.4 + n) + vec3(0.09, 0.03, 0.06) * a * b * n * 0.5 + vec3(0.01, 0.04, 0.06) * (1.0 - a) * n * 0.6; c *= 1.0 - 0.7 * v * smoothstep(0.52, 0.75, cloud(d * 7.0 + 3.0));
  return c + stars(d * 70.0, 0.965) * 1.5 + stars(d * 150.0 + 9.0, 0.972) * 0.5;`;
const PARS = /* glsl */ `
float hs(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float cell(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hs(i), hs(i + vec3(1, 0, 0)), f.x), mix(hs(i + vec3(0, 1, 0)), hs(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hs(i + vec3(0, 0, 1)), hs(i + vec3(1, 0, 1)), f.x), mix(hs(i + vec3(0, 1, 1)), hs(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float cloud(vec3 p) { return cell(p) * 0.55 + cell(p * 2.1 + 4.0) * 0.28 + cell(p * 4.3 + 9.0) * 0.17; }
vec3 stars(vec3 p, float rare) { vec3 i = floor(p); float h = hs(i); if (h < rare) return vec3(0.0); vec3 o = vec3(hs(i + 1.7), hs(i + 5.1), hs(i + 9.3)) * 0.6 + 0.2; float l = length(fract(p) - o), k = max(0.0, 1.0 - l / 0.2); return mix(vec3(1.0, 0.75, 0.5), vec3(0.65, 0.8, 1.0), o.x) * k * k * (0.3 + 2.0 * (h - rare) / (1.0 - rare)); }`;

/** Light for whoever is walking about: the lamp over the table as a sun, if they can see it, and little lights near at hand. */
export class Light {
  readonly sky: Heaven; readonly sun = { dir: V(0, 1, 0), color: new THREE.Color() }; private seen = 1; private tick = 0; private open = 1; private n = 0; private at: V3[] = Array.from({ length: MOST }, () => V()); private col: V3[] = Array.from({ length: MOST }, () => V()); private far = new Float32Array(MOST);
  constructor(r: RealmBase, private c: StrangeCtx, private look: Look, private solids: Solids) {
    this.sky = new Heaven(r, SKY, {}, PARS); const m = V(), M = new THREE.Matrix4();
    this.sky.mesh.onBeforeRender = (_r, _s, cam) => { const u = c.world.self; M.multiplyMatrices(cam.matrixWorldInverse, r.group.matrixWorld); u.uLampN.value = this.n; for (let i = 0; i < this.n; i++) { m.copy(this.at[i]!).applyMatrix4(M); u.uLamp.value[i]!.set(m.x, m.y, m.z, this.far[i]!); u.uLampC.value[i]!.copy(this.col[i]!); } };
  }
  start() { this.n = 0; }
  /** A small light: where in centimetres, how far in metres, and what colour. */
  lamp(x: number, y: number, z: number, far: number, r: number, g: number, b: number) { if (this.n >= MOST) return; this.at[this.n]!.set(x, y, z).multiplyScalar(CM); this.far[this.n] = far; this.col[this.n]!.set(r, g, b); this.n++; }
  update(r: RealmBase, dt: number, feet: V3 | null) {
    this.sky.follow(r, this.c.cam, this.c.time); if (!feet) return; const p = V(feet.x, feet.y + 1.2, feet.z), d = V().copy(BULB).multiplyScalar(CM).sub(p), l = Math.max(d.length(), 3); d.divideScalar(l);
    if ((this.tick -= dt) < 0) { this.tick = 0.12; const to = V().copy(BULB).multiplyScalar(CM).addScaledVector(d, -5.5); this.open = this.solids.between(p, to, 0.9) ? 0 : 1; }
    const cone = smoothstep(0.1, 0.34, d.y); this.seen += (this.open * cone - this.seen) * damp(9, dt); const k = Math.min(2.2, 5929 / (l / CM) ** 2) * this.seen + 0.02, e = this.look.u.uLampE.value;
    this.sun.dir.copy(d); if (d.y < 0.12) this.sun.dir.setY(0.12).normalize(); this.sun.color.setRGB(e.r * k, e.g * k, e.b * k); const w = 0.1 * Math.max(0, 1 - Math.abs(feet.z / CM + 180) / 160); r.glow.setRGB(0.24 + w * 0.6, 0.19 + w, 0.15 + w * 1.7);
  }
}
