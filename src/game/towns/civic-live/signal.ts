import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { beams, motes } from '../../../render/civic/live';
import { Mat, type Soup } from '../../../render/streetkit';
import type { PlanetBody } from '../../../render/planet';
import { DRESS } from '../../../universe/civic/lay';
import { PULSE, hall, relay } from '../../../universe/civic/signal';
import type { Block } from '../../../universe/cityvol';
import type { Ctx, Layer } from '../../field';
import { Standing } from './standing';

const RED: Rgb = [1, 0.12, 0.06], E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3();
/** Dishes that follow things nobody else can see, and words on their way along the wires. */
class Relay extends Standing {
  private pans: { m: THREE.Mesh; r: number; x: number; y: number; z: number; a: number; e: number; rate: number }[] = [];
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); const q = relay(o), style = this.w.city.layout.style, D = DRESS[style], [A, B] = PULSE[style], z = q.z;
    // Four legs with braces between them, from the roof to the last deck.
    const legs = (g: Soup, x: number, zz: number, y0: number, y1: number, w0: number, w1: number, n: number, r: number) => { const at = (t: number, sx: number, sz: number) => { const w = w0 + (w1 - w0) * t; return [x + sx * w, y0 + (y1 - y0) * t, zz + sz * w] as const; }, C = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const; for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const [ax, az] = C[k]!, [bx, bz] = C[(k + 1) % 4]!, t = i / n, u = (i + 1) / n; g.rod(...at(t, ax, az), ...at(u, ax, az), r, undefined, 5); g.rod(...at(t, ax, az), ...at(u, bx, bz), r * 0.45, undefined, 3); g.rod(...at(t, bx, bz), ...at(u, ax, az), r * 0.45, undefined, 3); g.rod(...at(u, ax, az), ...at(u, bx, bz), r * 0.5, undefined, 3); } };
    this.slow([(g) => { g.use(Mat.Metal, D.metal); legs(g, 0, z, q.H + 6, q.decks[0]! - 1, 8.2, 5, 4, 0.5); }, (g) => { g.use(Mat.Metal, D.metal); legs(g, 0, z, q.decks[0]! + 4.5, q.decks[1]! - 1, 4.6, 3.4, 4, 0.36); legs(g, 0, z, q.decks[1]! + 4.5, q.decks[2]! - 1, 3.2, 2.1, 5, 0.26); legs(g, 0, z, q.decks[2]! + 4.5, 190, 1.9, 0.9, 6, 0.16); }, ...q.masts.map((m) => (g: Soup) => { g.use(Mat.Metal, D.metal); legs(g, m.x, m.z, 1.6, m.h, 2.5, 0.9, 14, 0.13); }), (g) => {
      g.use(Mat.Metal, D.metal);
      // Aerials like fish bones round the head of it.
      for (let i = 0; i < 9; i++) { const y = 192 + i * 3, a = i * 1.1, l = 3.4 - i * 0.22; g.rod(-Math.cos(a) * l, y, z - Math.sin(a) * l, Math.cos(a) * l, y, z + Math.sin(a) * l, 0.06, undefined, 3); for (const s of [-1, 1]) g.rod(s * Math.cos(a) * l, y - 0.8, z + s * Math.sin(a) * l, s * Math.cos(a) * l, y + 0.8, z + s * Math.sin(a) * l, 0.05, undefined, 3); }
    }, (g) => {
      // Wires, and guys down to blocks in the ground.
      g.use(Mat.Metal, [0.09, 0.095, 0.1]); for (const [a, b] of q.wires) { const at = (t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 24 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as const; for (let i = 0; i < 18; i++) g.rod(...at(i / 18), ...at((i + 1) / 18), 0.09, undefined, 4); }
      for (const m of q.masts) { const dx = m.x, dz = m.z - z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l; for (const s of [-1, 1]) { const fx = Math.max(-q.W + 1.5, Math.min(q.W - 1.5, m.x + ux * 14 + s * uz * 17)), fz = Math.max(-q.D + 1.5, Math.min(q.D - 1.5, m.z + uz * 14 - s * ux * 17)); g.use(Mat.Metal, [0.09, 0.095, 0.1]); for (const h of [0.55, 0.95]) g.rod(m.x, m.h * h, m.z, fx, 0.7, fz, 0.06, undefined, 3); g.use(Mat.Plain, [0.2, 0.2, 0.21]); g.turned(fx, 0, fz, [[0.75, 0], [0.55, 0.8], [0, 0.85]], 8); } }
    }]);
    // Reflectors, one mesh for each size there is, turned one by one.
    q.dishes.forEach((d, i) => this.later(() => {
      const m = this.soup((g) => { const r = d.r; g.use(Mat.Plain, [0.7, 0.72, 0.73]); g.turned(0, 0, 0, [[r * 0.1, 0.02], [r * 0.5, r * 0.09], [r * 0.8, r * 0.22], [r, r * 0.36], [r * 1.015, r * 0.36], [r * 0.98, r * 0.32]].map(([a, b]) => [a!, b!] as const), 28); g.use(Mat.Plain, [0.55, 0.57, 0.6]); g.turned(0, 0, 0, [[r, r * 0.36], [r * 0.8, r * 0.24], [r * 0.5, r * 0.11], [0, r * 0.03]], 28); g.use(Mat.Metal, D.metal); for (let k = 0; k < 12; k++) { const a = k * 0.5236, s = Math.sin(a), e = Math.cos(a); g.bend([[e * r * 0.15, -r * 0.1, s * r * 0.15], [e * r * 0.55, r * 0.02, s * r * 0.55], [e * r * 0.98, r * 0.33, s * r * 0.98]], r * 0.014, undefined, 3); } g.turned(0, -r * 0.24, 0, [[r * 0.16, 0], [r * 0.2, r * 0.1], [r * 0.14, r * 0.26]], 10); for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.785; g.rod(Math.cos(a) * r * 0.86, r * 0.27, Math.sin(a) * r * 0.86, 0, r * 0.86, 0, r * 0.012, undefined, 4); } g.turned(0, r * 0.76, 0, [[r * 0.035, 0], [r * 0.08, r * 0.1], [r * 0.05, r * 0.2], [0, r * 0.21]], 9); g.use(Mat.Lamp, RED, RED, 9); g.egg(0, r * 1, 0, 0.05 + r * 0.018, 0.05 + r * 0.018, 0.05 + r * 0.018, 6, 4); const k = i % 2 ? B : A; g.use(Mat.Lamp, k, k, 4); for (let j = 0; j < 28; j++) { const a = j * 0.2244; if (j % 2) g.rod(Math.cos(a) * r * 1.02, r * 0.365, Math.sin(a) * r * 1.02, Math.cos(a + 0.2) * r * 1.02, r * 0.365, Math.sin(a + 0.2) * r * 1.02, 0.02 + r * 0.004, undefined, 3); } }, this.group, d.r * 1.2)!;
      m.geometry.computeBoundingSphere(); this.pans.push({ m, r: d.r, x: d.x, y: d.y, z: d.z, a: i * 1.9, e: 0.7 + 0.25 * Math.sin(i * 3.3), rate: 0.5 / Math.sqrt(d.r) }); this.move();
    }));
    // Pulses: along every wire, and up the great mast and out of its end.
    const a: number[][] = [], b: number[][] = []; q.wires.forEach(([u, v], i) => { for (let j = 0; j < 9; j++) { a.push([...u, i * 1.7 + Math.floor(j / 3) / 3 + (j % 3) * 0.018]); b.push([...v, j % 3]); } });
    motes(this.group, this.w, a, b, `float f = fract(t * 0.16 + aA.w); if (mod(floor(aA.w * 3.0), 2.0) > 0.5) f = 1.0 - f; p = mix(aA.xyz, aB.xyz, f); p.y -= 24.0 * f * (1.0 - f); size = 0.75 - 0.15 * aB.w; c = mix(vec3(${A.join(', ')}), vec3(${B.join(', ')}), step(0.5, fract(aA.w * 1.5))) * (5.5 - 1.4 * aB.w) * smoothstep(0.0, 0.03, f) * smoothstep(1.0, 0.97, f);`, { day: 0.55 });
    const u: number[][] = [], v: number[][] = []; for (let i = 0; i < 90; i++) { u.push([i / 90, i, 0, 0]); v.push([0, 0, 0, 0]); }
    motes(this.group, this.w, u, v, `float n = aA.y, f = fract(t * 0.11 + aA.x), y = mix(${(q.H + 6).toFixed(1)}, 300.0, f), w = max(0.0, 9.5 - (y - 16.0) * 0.048); float s = floor(mod(n, 4.0)) * 1.5708 + 0.785; w = y > 190.0 ? (y - 190.0) * 0.06 : w; p = vec3(cos(s + t * step(190.0, y) * 0.8) * w, y, ${z.toFixed(1)} + sin(s + t * step(190.0, y) * 0.8) * w); size = 0.55; c = mix(vec3(${A.join(', ')}), vec3(${B.join(', ')}), h(n)) * 4.5 * smoothstep(1.0, 0.6, f) * smoothstep(0.0, 0.03, f);`, { day: 0.5, reach: 300 });
    beams(this.group, this.w, [{ x: 0, y: 192, z, c: A, len: 1400, wide: 9, tilt: 0, sway: 0, speed: 0.1, turn: 0, k: 1.6 }, ...q.masts.map((m, i) => ({ x: m.x, y: m.h + 2, z: m.z, c: B, len: 420, wide: 7, tilt: 0.25, sway: 0.2, speed: 0.12, turn: i * 2, k: 0.9 }))], 0.05);
  }
  /** Each holds still on its star a while, then swings to another; the big ones take their time. */
  protected override move() {
    for (const p of this.pans) { const s = this.t * 0.035 * (1 + p.rate) + p.a, k = Math.floor(s), f = THREE.MathUtils.smoothstep(s - k, 0.45, 1), aim = (n: number) => 2.4 * Math.sin(n * 12.99 + p.a * 7), up = (n: number) => 0.55 + 0.35 * Math.sin(n * 7.7 + p.a * 3), yaw = aim(k) + (aim(k + 1) - aim(k)) * f, tilt = up(k) + (up(k + 1) - up(k)) * f; E.set(tilt, yaw, 0); p.m.matrix.compose(P.set(p.x, p.y + p.r * 0.2, p.z), Q.setFromEuler(E), ONE.setScalar(1)); p.m.matrixWorldNeedsUpdate = true; }
  }
}
/** Something comes up out of every stone and goes in at the joints. */
class Hall extends Standing {
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); const q = hall(o), [A, B] = PULSE[this.w.city.layout.style], a: number[][] = [], b: number[][] = [], seams = [6.7, 22.3, 37.3, 48.3];
    q.stones.forEach((s, i) => { for (let j = 0; j < (i % 3 ? 1 : 2); j++) { a.push([s.x, s.h, s.z, (i * 0.618 + j * 0.5) % 1]); b.push([Math.max(-q.hx * 0.9, Math.min(q.hx * 0.9, s.x * 0.62)), seams[(i + j) % 4]!, q.zh + (i % 4 === 1 ? q.hz + 1 : q.hz * 0.6), i]); } });
    motes(this.group, this.w, a, b, `float f = fract(t * 0.045 + aA.w), g = smoothstep(0.25, 1.0, f), n = aB.w; p = mix(aA.xyz + vec3(0.0, 0.3 + 5.0 * smoothstep(0.0, 0.4, f), 0.0), aB.xyz, g); p.y += 13.0 * g * (1.0 - g); p.xz += vec2(sin(f * 9.0 + n), cos(f * 7.0 + n * 2.0)) * 1.5 * (1.0 - g) * g * 4.0; size = 0.15; c = mix(vec3(${A.join(', ')}), vec3(${B.join(', ')}), h(n)) * 4.0 * smoothstep(0.0, 0.05, f) * smoothstep(1.0, 0.94, f);`, { day: 0.4 });
    beams(this.group, this.w, [{ x: q.hx * 0.62, y: 104, z: q.zh - 6, c: A, len: 900, wide: 5, tilt: 0, sway: 0, speed: 0.1, turn: 0, k: 1.3 }]);
  }
}
export const signal = (body: PlanetBody, c: Ctx, o: Block, what: 'great' | 'lesser'): Layer => (what === 'great' ? new Relay(body, c, o) : new Hall(body, c, o));
