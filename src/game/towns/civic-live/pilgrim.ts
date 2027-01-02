import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { beams, flames, motes, steam } from '../../../render/civic/live';
import { Mat, type Soup } from '../../../render/streetkit';
import type { PlanetBody } from '../../../render/planet';
import { DRESS } from '../../../universe/civic/lay';
import { EMBER, hospice, steps } from '../../../universe/civic/pilgrim';
import { PEOPLES, PEOPLE_IDS } from '../../../universe/peoples';
import type { Block } from '../../../universe/cityvol';
import type { Act, Ctx, Layer } from '../../field';
import { Standing } from './standing';

/** A line of cloth from one place to another, the peoples' colours by turns. Metres of the group. */
function flags(g: Soup, a: readonly [number, number, number], b: readonly [number, number, number], drop: number, size: number) {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = ((b[0] - a[0]) / l) * size * 0.42, uz = ((b[2] - a[2]) / l) * size * 0.42, n = Math.floor(l / (size * 1.35)), at = (t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * drop * t * (1 - t), a[2] + (b[2] - a[2]) * t] as const;
  g.use(Mat.Plain, [0.12, 0.09, 0.06]); for (let i = 0; i < 16; i++) g.rod(...at(i / 16), ...at((i + 1) / 16), 0.03, undefined, 3);
  for (let i = 0; i < n; i++) { const [x, y, z] = at((i + 0.5) / n), P = PEOPLES[PEOPLE_IDS[i % 8]!], c = P.cloth[Math.floor(i / 8) % P.cloth.length]!, s = Math.sin(i * 1.7) * 0.25; g.use(Mat.Cloth, c, c, 0.4); g.quad(x - ux, y, z - uz, x + ux, y, z + uz, x + ux + uz * s, y - size, z + uz - ux * s, x - ux + uz * s, y - size, z - uz - ux * s); }
}
/** Fire, flags and the bell. */
class Steps extends Standing {
  private q; private bell = new THREE.Group(); private swing = 0; private rung = -99; private c: Ctx;
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); this.c = c; const q = (this.q = steps(o)), D = DRESS[this.w.city.layout.style], e = q.half[q.n - 1]! - 1.4, y = q.top, roof = q.sill + 9.6 + 4.4 + (q.hall - 0.7) * 1.02 * 0.994, b = q.half[0]!;
    this.soup((g) => {
      for (const s of [-1, 1]) for (const u of [-1, 1]) {
        const T = [s * e, y + 12.4, u * e] as const; flags(g, T, [s * (b - 1), q.up + 2.6, u * (b - 1)], 7, 1.15); flags(g, [s * 1.2, roof + 1, u * 1.2], T, 2.2, 0.95);
        g.use(Mat.Plain, D.pale); g.rod(s * (b - 1), q.up, u * (b - 1), s * (b - 1), q.up + 2.8, u * (b - 1), 0.2, 0.14, 6);
      }
      for (const s of [-1, 1]) { flags(g, [-e, y + 12.4, s * e], [e, y + 12.4, s * e], 3.4, 0.95); flags(g, [s * e, y + 12.4, -e], [s * e, y + 12.4, e], 3.4, 0.95); }
      // Long banners down either side of the front stairs.
      for (let i = 1; i < q.n; i++) for (const s of [-1, 1]) for (const k of [0, 1]) { const P = PEOPLES[PEOPLE_IDS[(i * 2 + k + (s > 0 ? 4 : 0)) % 8]!], x = s * (q.wide + 3.4 + k * 2.6), z = q.half[i]! + 0.62, Y = (i + 1) * q.up - 0.4; g.use(Mat.Cloth, P.cloth[0]!, P.cloth[1]!, 0.6); g.quad(x - 0.75, Y, z, x + 0.75, Y, z, x + 0.75, Y - 5.6, z + 0.12, x - 0.75, Y - 5.6, z + 0.12); g.use(Mat.Metal, D.metal); g.rod(x - 0.95, Y, z, x + 0.95, Y, z, 0.07, undefined, 4); }
    });
    // The bell and the beam it hangs from; it swings along z.
    this.group.add(this.bell); this.bell.matrixAutoUpdate = false;
    this.soup((g) => { g.use(Mat.Metal, D.metal); g.turned(0, -3.3, 0, [[1.18, 0], [1.24, 0.12], [1.02, 0.5], [0.8, 1.3], [0.72, 1.9], [0.5, 2.25], [0.16, 2.4], [0.14, 2.8]], 18); g.use(Mat.Plain, [0.02, 0.016, 0.012]); g.turned(0, -3.28, 0, [[0, 0.3], [1.12, 0.02]], 14); g.use(Mat.Metal, [0.09, 0.08, 0.07]); g.rod(0, -1.2, 0, 0, -3.35, 0, 0.06, 0.09, 5); g.egg(0, -3.45, 0, 0.2, 0.24, 0.2, 7, 4); g.use(Mat.Metal, [D.metal[0] * 1.4, D.metal[1] * 1.4, D.metal[2] * 1.4]); for (const k of [0.55, 1.75]) g.turned(0, -3.3, 0, [[(k < 1 ? 1.02 : 0.77) + 0.03, k], [(k < 1 ? 1 : 0.75) + 0.05, k + 0.08]], 18); }, this.bell, 6);
    this.hang(0);
    const bowls = []; for (let i = 0; i < q.n; i++) for (const s of [-1, 1]) bowls.push({ x: s * (q.wide + 0.7), y: i * q.up + 3.1, z: q.half[i]! + q.run - 1.1, r: 0.75, h: 2.4 });
    flames(this.group, this.w, [...bowls, { x: 0, y: q.sill + 1.7, z: 0, r: 1.35, h: 4.6 }]); flames(this.group, this.w, [{ x: 0, y: roof + 2.3, z: 0, r: 2.6, h: 9.5 }], [1, 0.4, 0.1]);
    steam(this.group, this.w, [{ x: 0, y: roof + 9, z: 0, r: 1.4, up: 34, k: 0.2 }], 16, [1, 0.5, 0.2]);
    // Sparks off the top, and people's lights that have been let go of.
    const a: number[][] = [], B: number[][] = []; for (let i = 0; i < 70; i++) { a.push([0, roof + 4, 0, i / 70]); B.push([i, 0, 0, 0]); } for (let i = 0; i < 40; i++) { a.push([(((i * 0.618) % 1) - 0.5) * b * 1.7, 0, (((i * 0.383) % 1) - 0.5) * b * 1.7, i / 40]); B.push([i, 1, 0, 0]); }
    motes(this.group, this.w, a, B, `float n = aB.x; if (aB.y < 0.5) { float f = fract(t * 0.13 * (0.7 + 0.6 * h(n)) + aA.w), q = f * 22.0; p = aA.xyz + vec3(sin(n * 3.0 + q * 0.35) * (0.8 + q * 0.16) + q * 0.2, q * 1.2, cos(n * 5.0 + q * 0.3) * (0.8 + q * 0.16) + q * 0.1); size = 0.13 * (1.0 - f); c = vec3(1.0, 0.45, 0.12) * 6.0 * (1.0 - f) * step(0.02, f); }
      else { float f = fract(t * 0.008 + aA.w), y = 8.0 + f * 150.0; p = vec3(aA.x + 14.0 * sin(f * 5.0 + n) + f * 40.0, y, aA.z + 14.0 * cos(f * 4.0 + n * 2.0) + f * 18.0); size = 0.34; c = vec3(1.0, 0.55, 0.2) * 2.6 * smoothstep(0.0, 0.04, f) * smoothstep(1.0, 0.75, f) * (0.85 + 0.15 * sin(t * 7.0 + n)); }`, { day: 0.12, reach: 320 });
    beams(this.group, this.w, [{ x: 0, y: roof + 3, z: 0, c: [1, 0.6, 0.3], len: 420, wide: 15, tilt: 0, sway: 0, speed: 0.1, turn: 0, k: 0.8 }]);
  }
  private hang(a: number) { const { x, y, z } = this.q.bell; this.bell.matrix.makeRotationX(a).setPosition(x, y + 4.4, z); this.bell.matrixWorldNeedsUpdate = true; }
  protected override move() {
    const s = this.t - this.rung; if (s > 14) return; const a = 0.42 * Math.exp(-s * 0.32) * Math.sin(s * 2.3); this.hang(s > 13.8 ? 0 : a);
    // It is struck again each time it comes back.
    const n = Math.floor((s * 2.3) / Math.PI); if (n > this.swing && n < 5) { this.swing = n; this.toll(Math.exp(-n * 0.4)); }
  }
  private toll(k: number) { this.c.audio.chime(38, 0.9 * k, 3.2); this.c.audio.chime(50, 0.35 * k, 2); this.c.audio.chime(57, 0.18 * k, 1.6); }
  override acts(feet: THREE.Vector3): Act[] {
    if (!this.near(feet) || this.plot.y < this.q.top - 1) return []; const b = this.q.bell;
    return [{ key: 'bell', pos: this.plot.out(b.x, this.q.top + 1.4, b.z), reach: 3, label: 'Ring the bell', off: this.t - this.rung < 5 ? 'Let it settle' : null, do: () => { this.rung = this.t; this.swing = 0; this.toll(1); } }];
  }
}
/** The lamp in the tower, chimney smoke, and small lights in the garden. */
class Hospice extends Standing {
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); const q = hospice(o), gold: Rgb = EMBER;
    steam(this.group, this.w, [{ x: q.X - 6, y: 19.5, z: q.z0 + 9, r: 0.6, up: 17, k: 0.28 }, { x: -q.X + 7, y: 19.5, z: q.zc, r: 0.6, up: 15, k: 0.26 }], 12, gold);
    const a: number[][] = [], b: number[][] = []; for (let i = 0; i < 70; i++) { a.push([(((i * 0.618) % 1) - 0.5) * q.gx * 1.9, 0.4 + 3 * ((i * 0.37) % 1), q.zc + (((i * 0.383) % 1) - 0.5) * q.gz * 1.9, i]); b.push([0, 0, 0, 0]); }
    motes(this.group, this.w, a, b, 'float n = aA.w; p = aA.xyz + vec3(1.6 * sin(t * 0.21 + n), 0.5 * sin(t * 0.5 + n * 2.0), 1.6 * cos(t * 0.17 + n * 3.0)); size = 0.06; c = vec3(0.85, 1.0, 0.4) * 2.4 * pow(max(0.0, sin(t * 0.8 + n * 2.3)), 2.0);', { day: 0 });
    beams(this.group, this.w, [0, 1].map((i) => ({ x: 0, y: 28.6, z: q.z1 - 4.4, c: [1, 0.62, 0.28] as Rgb, len: 130, wide: 9, tilt: 1.45, sway: 0.03, speed: 0.12, turn: i * 3.14, k: 0.5 })));
  }
}
export const pilgrim = (body: PlanetBody, c: Ctx, o: Block, what: 'great' | 'lesser'): Layer => (what === 'great' ? new Steps(body, c, o) : new Hospice(body, c, o));
