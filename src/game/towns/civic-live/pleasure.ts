import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { beams, motes, type Lamp } from '../../../render/civic/live';
import { Mat, type Soup } from '../../../render/streetkit';
import type { PlanetBody } from '../../../render/planet';
import { DRESS, dim, mix } from '../../../universe/civic/lay';
import { NEON, ROW, bowl, house, seats } from '../../../universe/civic/pleasure';
import type { Block } from '../../../universe/cityvol';
import type { Ctx, Layer } from '../../field';
import { Standing } from './standing';

/** Rows of seats all round, the shades over them, and a show that has no beginning. */
class Bowl extends Standing {
  private q;
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); const q = (this.q = bowl(o)), style = this.w.city.layout.style, D = DRESS[style], [A, B, bulb] = NEON[style], cloth = this.w.city.layout.look(o).cloth, step = 6.2832 / q.gates, { r0, rows, r1, top, z, gate, head } = q, seg = 120;
    const sector = (g: Soup, from: number, to: number) => {
      const ring = (ra: number, ya: number, rb: number, yb: number, a0: number, a1: number) => { const ca = Math.cos(a0), sa = Math.sin(a0), cb = Math.cos(a1), sb = Math.sin(a1); g.quad(ca * ra, ya, z + sa * ra, cb * ra, ya, z + sb * ra, cb * rb, yb, z + sb * rb, ca * rb, yb, z + sa * rb); };
      const seat = [cloth[0]!, cloth[1 % cloth.length]!, mix(D.dark, [0, 0, 0], 0.3)].map((t) => dim(t, 0.6));
      for (let i = from; i < to; i++) {
        // Aisles every tenth part of a quarter; a wedge between two of them has seats of one colour.
        const a0 = (i / seg) * 6.2832, a1 = ((i + 1) / seg) * 6.2832, m = (a0 + a1) / 2, aisle = i % 5 === 0, tone = seat[Math.floor(i / 5) % 3]!, off = m - step / 2, d = off - Math.round(off / step) * step;
        for (let k = 0; k < rows; k++) {
          const r = r0 + k * ROW.deep, y = (k + 1) * ROW.up, over = Math.abs(Math.sin(d) * r) < gate + 0.4; if (over && y < head) continue;
          g.use(Mat.Plain, aisle ? D.pale : dim(D.stone, 0.8)); ring(r, y - ROW.up, r, y, a0, a1); ring(r, y, r + ROW.deep, y, a0, a1);
          if (aisle) { if (k % 2) { g.use(Mat.Lamp, bulb, bulb, 2.2); ring(r - 0.012, y - 0.14, r - 0.012, y - 0.07, a0 + 0.012, a1 - 0.012); } } else { g.use(Mat.Plain, tone); ring(r + 0.3, y + 0.02, r + 0.3, y + 0.34, a0, a1); ring(r + 0.3, y + 0.34, r + 0.62, y + 0.34, a0, a1); ring(r + 0.62, y + 0.34, r + 0.7, y + 0.74, a0, a1); }
        }
        // The walk round the top, a rail of light behind it.
        g.use(Mat.Plain, D.pale); ring(r1, top - ROW.up, r1, top, a0, a1); ring(r1, top, q.R + 0.5, top, a0, a1); if (Math.abs(Math.sin(d) * r1) > gate) { g.use(Mat.Plain, D.dark); ring(q.R - 2.4, 0, q.R - 2.4, top, a0, a1); }
        g.use(Mat.Lamp, i % 10 < 5 ? A : B, bulb, 3); ring(q.R - 2.7, top + 1.1, q.R - 2.7, top + 1.24, a0, a1); ring(r0 - 0.03, 0.12, r0 - 0.03, 0.24, a0, a1);
        // Rings let into the field.
        for (const [r, w, k] of [[r0 - 1.6, 0.09, A], [r0 - 4.4, 0.05, B], [11, 0.07, A]] as const) { g.use(Mat.Lamp, k, k, 2.6); ring(r, 0.115, r + w, 0.115, a0, a1); }
      }
    };
    this.slow([...Array.from({ length: 20 }, (_, i) => (g: Soup) => sector(g, i * 6, i * 6 + 6)), (g) => {
      // Ways out under the seats: two walls and a lid.
      for (let i = 0; i < q.gates; i++) { const a = (i + 0.5) * step, c = Math.cos(a), s = Math.sin(a), P = (r: number, e: number, y: number) => [c * r - s * e, y, z + s * r + c * e] as const, rl = r0 + (Math.ceil(head / ROW.up) - 1) * ROW.deep; for (const e of [-1, 1]) { const w = gate + 0.02; g.use(Mat.Plain, D.dark); g.quad(...P(r0, e * w, ROW.up), ...P(rl, e * w, head + 0.5), ...P(rl, e * w, 0), ...P(r0, e * w, 0)); g.quad(...P(rl, e * w, head + 0.5), ...P(q.R + 1, e * w, head + 0.5), ...P(q.R + 1, e * w, 0), ...P(rl, e * w, 0)); g.use(Mat.Lamp, e > 0 ? A : B, bulb, 4); g.rod(...P(rl, e * (w - 0.08), 2.6), ...P(q.R + 1, e * (w - 0.08), 2.6), 0.05, undefined, 4); g.rod(...P(r0 + 2, e * (w - 0.08), 0.12), ...P(q.R + 1, e * (w - 0.08), 0.12), 0.04, undefined, 4); } g.use(Mat.Plain, D.dark); g.quad(...P(rl, -gate, head), ...P(q.R + 1, -gate, head), ...P(q.R + 1, gate, head), ...P(rl, gate, head)); g.use(Mat.Plain, D.pale); g.quad(...P(rl, -gate - 0.3, head + 0.7), ...P(rl, gate + 0.3, head + 0.7), ...P(rl, gate + 0.3, head - 0.1), ...P(rl, -gate - 0.3, head - 0.1)); }
    }, (g) => {
      // Shades: long sails from the wall in to a ring of cable, and the wires that hold the picture up.
      const k = q.cube, H = k.t + 14; for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832, b = ((i + 0.8) / 40) * 6.2832, m = (a + b) / 2, h = top + 10.5 + 2 * Math.sin(m * 4 + 0.6), y = top + 8.5, ri = r0 + rows * ROW.deep * 0.42, ro = q.R - 1; g.use(Mat.Cloth, i % 2 ? cloth[0]! : [0.75, 0.73, 0.7], cloth[1 % cloth.length]!, 0.15); const P = (r: number, t: number, yy: number) => [Math.cos(t) * r, yy, z + Math.sin(t) * r] as const, rm = (ri + ro) / 2, ym = (y + h) / 2 - 1.1; g.quad(...P(ro, a, h), ...P(ro, b, h), ...P(rm, b, ym), ...P(rm, a, ym)); g.quad(...P(rm, a, ym), ...P(rm, b, ym), ...P(ri, b, y), ...P(ri, a, y)); g.use(Mat.Metal, D.metal); g.rod(...P(ri, a, y), ...P(ri, a + 0.157, y), 0.09, undefined, 4); g.use(Mat.Lamp, i % 2 ? A : B, bulb, 6); g.egg(...P(ri, m, y - 0.35), 0.24, 0.24, 0.24, 6, 4); }
      for (let i = 0; i < q.gates; i++) { const a = i * step + (i % 2 ? 0.09 : -0.09), x = Math.cos(a) * (q.R + 1.2), y = z + Math.sin(a) * (q.R + 1.2), s = k.h * 0.95; g.use(Mat.Metal, [0.1, 0.1, 0.11]); g.rod(x, H - 1, y, Math.max(-s, Math.min(s, x * 0.3)), k.t + 0.8, z + Math.max(-s, Math.min(s, (y - z) * 0.3)), 0.09, undefined, 4); g.rod(x, H - 3, y, Math.cos(a) * (r0 + rows * ROW.deep * 0.42), top + 8.5, z + Math.sin(a) * (r0 + rows * ROW.deep * 0.42), 0.06, undefined, 3); }
    }]);
    // The show: some hundreds of lights that agree on a shape, keep it a while, and think of another.
    const a: number[][] = [], b: number[][] = []; for (let i = 0; i < 620; i++) { a.push([i, (i + 0.5) / 620, (i * 0.618034) % 1, 0]); b.push([0, 0, 0, 0]); }
    motes(this.group, this.w, a, b, `float n = aA.x, u = aA.y, g = aA.z * 6.2832, e = t / 11.0, m = smoothstep(0.62, 1.0, fract(e)), e0 = floor(e), sp = t * 0.35; vec3 q[2];
      for (int i = 0; i < 2; i++) { float w = mod(e0 + float(i), 6.0); vec3 z = vec3(0.0);
        if (w < 1.0) { float y = 1.0 - 2.0 * u, r = sqrt(1.0 - y * y); z = vec3(cos(n * 2.39996 + sp) * r, y, sin(n * 2.39996 + sp) * r) * 8.0; }
        else if (w < 2.0) { float r = 8.5 + 2.6 * cos(g * 3.0 + sp * 2.0), v = u * 6.2832 * 3.0; z = vec3(cos(v + sp) * r, 2.6 * sin(g * 3.0 + sp * 2.0), sin(v + sp) * r); }
        else if (w < 3.0) { float v = u * 25.0 + sp * 2.0, s = mod(n, 2.0) * 3.1416; z = vec3(cos(v * 0.5 + s) * 5.0, (u - 0.5) * 17.0, sin(v * 0.5 + s) * 5.0); }
        else if (w < 4.0) { float r = 12.0 * sqrt(u), v = g * 0.16 + mod(n, 3.0) * 2.0944 - r * 0.42 + sp; z = vec3(cos(v) * r, sin(r * 0.8 - t * 1.4) * 1.1, sin(v) * r); }
        else if (w < 5.0) { float s = mod(n, 40.0) / 39.0 * 2.0 - 1.0, v = floor(n / 40.0) / 15.5 * 6.2832 * 0.5 + sp * 0.6, l = 1.0 - 0.45 * abs(s); z = vec3(cos(v), 0.0, sin(v)) * s * 11.0 + vec3(0.0, (1.0 - s * s) * 6.0 * sin(t * 1.6 + v * 2.0) * l, 0.0); }
        else { float f = fract(u + t * 0.12), v = g; z = vec3(cos(v) * f * 11.0, 9.0 - 34.0 * (f - 0.45) * (f - 0.45) - 4.0, sin(v) * f * 11.0); }
        q[i] = z; }
      p = mix(q[0], q[1], m) + 0.5 * sin(m * 3.1416) * vec3(sin(n), sin(n * 2.0), sin(n * 3.0)) * 4.0; p.y += ${(top * 0.5 + 6).toFixed(1)}; p.z += ${z.toFixed(2)}; size = 0.24; float hue = 0.5 + 0.5 * sin(p.y * 0.35 + t * 0.6 + e0 * 2.0); c = mix(vec3(${A.join(', ')}), vec3(${B.join(', ')}), hue) * 3.4 + 0.5;`, { day: 0.5 });
    // Whoever has come to watch has a light too, and they have learned to do the wave.
    const s: number[][] = [], v: number[][] = []; for (let i = 0; i < 760; i++) { const t = ((i * 0.618034) % 1) * 6.2832, k = Math.floor(((i * 0.754877) % 1) * rows), r = r0 + (k + 0.5) * ROW.deep, x = Math.cos(t) * r, y = Math.sin(t) * r, u = seats(q, x, y); if (u.way && (k + 1) * ROW.up < head) continue; s.push([x, (k + 1) * ROW.up + 1.15, z + y, t]); v.push([i, k, 0, 0]); }
    motes(this.group, this.w, s, v, `float n = aB.x, wave = pow(0.5 + 0.5 * cos(aA.w - t * 0.9), 24.0), sw = sin(t * 1.9 + aB.y * 0.35); p = aA.xyz + vec3(0.16 * sw * cos(aA.w + 1.57), 0.55 * wave, 0.16 * sw * sin(aA.w + 1.57)); size = 0.11; c = mix(vec3(${B.join(', ')}), vec3(${A.join(', ')}), step(0.5, h(n))) * (0.7 + 4.0 * wave) + 0.6 * wave;`, { day: 0.12 });
    const L: Lamp[] = []; for (let i = 0; i < q.gates; i++) { const t = i * step + (i % 2 ? 0.09 : -0.09); L.push({ x: Math.cos(t) * (q.R + 1.2), y: q.cube.t + 15, z: z + Math.sin(t) * (q.R + 1.2), c: i % 2 ? A : B, len: 380, wide: 13, tilt: 0.42, sway: 0.34, speed: 0.22 + 0.05 * (i % 3), turn: t, k: 1.5 }); }
    for (let i = 0; i < 6; i++) { const t = (i / 6) * 6.2832; L.push({ x: Math.cos(t) * q.cube.h * 0.8, y: q.cube.b - 0.9, z: z + Math.sin(t) * q.cube.h * 0.8, c: i % 2 ? bulb : A, len: q.cube.b * 1.15, wide: 3.6, tilt: Math.PI - 0.35, sway: 0.28, speed: 0.7 + 0.13 * i, turn: t, k: 1.1 }); }
    beams(this.group, this.w, L);
  }
  private here(p: THREE.Vector3) { if (!this.near(p)) return null; const { x, z } = this.plot; return seats(this.q, x, z - this.q.z); }
  /** The mass of the stands: out through the side of the way one is in, or back toward the field. */
  collide(p: THREE.Vector3, rad: number) {
    const s = this.here(p); if (!s || !s.h || this.plot.y > s.h - 0.7) return; const { q } = this, { x, y } = this.plot, z = this.plot.z - q.z, r = Math.hypot(x, z), step = 6.2832 / q.gates, a = Math.atan2(z, x), m = (Math.round((a - step / 2) / step) + 0.5) * step, c = Math.cos(m), e = Math.sin(m), side = z * c - x * e, along = x * c + z * e;
    if (y > q.head - 0.6 || Math.abs(side) > q.gate + 0.7) { const to = Math.max(0, q.r0 + Math.floor((y + 0.65) / ROW.up) * ROW.deep - rad); if (to < r) this.plot.out((x / r) * to, y, (z / r) * to + q.z, p); return; }
    const w = q.gate - rad; if (Math.abs(side) > w) { const t = Math.sign(side) * w; this.plot.out(along * c - t * e, y, along * e + t * c + q.z, p); }
  }
  override floor(p: THREE.Vector3): number { const s = this.here(p); if (!s) return -Infinity; const y = this.plot.y, f = this.plot.floor(); return Math.max(f, s.h && y > s.h - 0.7 && !(s.way && s.h < this.q.head) ? s.h : -Infinity) + this.o.ground; }
  override ceiling(p: THREE.Vector3): number { const s = this.here(p); if (!s) return Infinity; const f = this.plot.ceiling(); return Math.min(f, s.h >= this.q.head && this.plot.y < s.h - 0.7 ? this.q.head : Infinity) + this.o.ground; }
  override blocked(p: THREE.Vector3): boolean {
    const s = this.here(p); if (!s) return false; if (s.h && this.plot.y < s.h - 0.7) { if (!s.way) return true; const { x, z } = this.plot, r = Math.hypot(x, z - this.q.z), step = 6.2832 / this.q.gates, a = Math.atan2(z - this.q.z, x) - step / 2; if (s.h >= this.q.head && this.plot.y > this.q.head - 1.8) return true; return Math.abs(Math.sin(a - Math.round(a / step) * step) * r) > this.q.gate - 0.35; }
    return this.plot.blocked();
  }
}
/** The wheel goes round, and searchlights look for customers. */
class House extends Standing {
  private wheel = new THREE.Group(); private q;
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); const q = (this.q = house(o)), style = this.w.city.layout.style, D = DRESS[style], [A, B, bulb] = NEON[style], cloth = this.w.city.layout.look(o).cloth, v = q.wheel, R = v.r, n = 16;
    this.group.add(this.wheel); this.wheel.matrixAutoUpdate = false;
    this.soup((g) => {
      const P = (r: number, a: number, e: number) => [Math.cos(a) * r, Math.sin(a) * r, e] as const;
      for (const e of [-1.5, 1.5]) for (let i = 0; i < n * 3; i++) { const a = (i / n / 3) * 6.2832, b = ((i + 1) / n / 3) * 6.2832; g.use(Mat.Metal, D.pale); g.rod(...P(R, a, e), ...P(R, b, e), 0.16, undefined, 5); g.rod(...P(R * 0.88, a, e), ...P(R * 0.88, b, e), 0.09, undefined, 4); g.use(Mat.Lamp, i % 2 ? A : B, bulb, 9); g.egg(...P(R + 0.1, a, e + Math.sign(e) * 0.24), 0.21, 0.21, 0.12, 6, 4); if (i % 3 === 0) { g.use(Mat.Metal, D.metal); g.rod(...P(0.8, a, e * 0.6), ...P(R, a, e), 0.08, undefined, 4); g.rod(...P(R, a, e), ...P(R * 0.88, b, e), 0.05, undefined, 3); if (e > 0) g.rod(...P(R, a, -e), ...P(R, a, e), 0.08, undefined, 4); for (let k = 2; k < 13; k++) { const c = (k + i / 3) % 4 < 2 ? A : bulb; g.use(Mat.Lamp, c, c, 6); g.bulb(...P((R * k) / 13.5, a, e * (0.6 + (0.4 * k) / 13) + Math.sign(e) * 0.16), 0.13); } } }
      g.use(Mat.Metal, D.metal); g.rod(0, 0, -3.6, 0, 0, 3.6, 0.7, undefined, 12); g.use(Mat.Lamp, B, bulb, 5); for (const e of [-1, 1]) { const m = g.v(0, 0, e * 3.65, 0, 0, e); let p = -1; for (let i = 0; i <= 14; i++) { const u = g.v(...P(1.5, (i / 14) * 6.2832, e * 3.6), 0, 0, e); if (p >= 0) g.tri(m, p, u); p = u; } }
    }, this.wheel, R + 4);
    // Legs, and the cars, which hang upright whatever the wheel does.
    this.soup((g) => { g.use(Mat.Metal, D.pale); for (const e of [-1, 1]) for (const s of [-1, 1]) { g.rod(v.x + s * 2, q.H + 1.2, v.z + e * 3.3, v.x, v.y, v.z + e * 3.1, 0.5, 0.36, 6); g.rod(v.x + s * 1.2, q.H + 9, v.z + e * 3.3, v.x - s * 0.7, q.H + 15, v.z + e * 3.2, 0.14, undefined, 4); } });
    const car = this.soup((g) => { g.use(Mat.Plain, [0.8, 0.8, 0.8]); g.turned(0, -2.5, 0, [[0.4, 0], [0.95, 0.25], [1.02, 0.9]], 10); g.use(Mat.Lamp, bulb, bulb, 1.3); g.turned(0, -1.6, 0, [[0.98, 0], [0.98, 0.75]], 10); g.use(Mat.Plain, cloth[0]!); g.turned(0, -0.85, 0, [[1.1, 0], [0.7, 0.4], [0.1, 0.62], [0, 0.62]], 10); g.use(Mat.Metal, D.metal); g.rod(0, -0.3, 0, 0, 0.05, 0, 0.07); }, this.group, R + 4) as THREE.Mesh;
    // One car drawn sixteen times: the mesh is copied, its triangles are not.
    this.pods = [car]; for (let i = 1; i < n; i++) { const m = car.clone(); m.matrixAutoUpdate = false; this.group.add(m); this.pods.push(m); } this.move();
    beams(this.group, this.w, q.towers.flatMap((t, i): Lamp[] => [0, 1].map((k) => ({ x: t.x, y: q.H + t.h + 12, z: t.z, c: (k ? A : B) as Rgb, len: 460, wide: 14, tilt: 0.5, sway: 0.4, speed: 0.17 + 0.04 * i, turn: i * 2 + k * 3.1, k: 1.7 }))));
    // Petals of light that come down off the towers.
    const a: number[][] = [], b: number[][] = []; q.towers.forEach((t, i) => { for (let j = 0; j < 80; j++) { a.push([t.x, t.z, t.r + 1.5, j / 80]); b.push([q.H + t.h, i * 100 + j, 0, 0]); } });
    motes(this.group, this.w, a, b, `float f = fract(t * 0.03 + aA.w), n = aB.y, g = n * 2.4 + f * 7.0 * (mod(n, 2.0) * 2.0 - 1.0), r = aA.z + 7.0 * f * h(n); p = vec3(aA.x + cos(g) * r, mix(aB.x + 6.0, ${(q.H + 2).toFixed(1)}, f), aA.y + sin(g) * r); size = 0.2; c = mix(vec3(${A.join(', ')}), vec3(${bulb.join(', ')}), h(n + 4.0)) * 3.0 * smoothstep(0.0, 0.05, f) * (0.6 + 0.4 * sin(t * 5.0 + n));`, { day: 0.1 });
  }
  private pods: THREE.Mesh[];
  protected override move() { if (!this.pods) return; const v = this.q.wheel, a = this.t * 0.07; this.wheel.matrix.makeRotationZ(a).setPosition(v.x, v.y, v.z); this.wheel.matrixWorldNeedsUpdate = true; this.pods.forEach((m, i) => { const b = a + (i / this.pods.length) * 6.2832; m.matrix.makeTranslation(v.x + Math.cos(b) * v.r, v.y + Math.sin(b) * v.r, v.z); m.matrixWorldNeedsUpdate = true; }); }
}
export const pleasure = (body: PlanetBody, c: Ctx, o: Block, what: 'great' | 'lesser'): Layer => (what === 'great' ? new Bowl(body, c, o) : new House(body, c, o));
