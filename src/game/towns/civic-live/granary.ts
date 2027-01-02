import { Glazing, glass, motes, put, steam } from '../../../render/civic/live';
import { profile } from '../../../render/civic/parts';
import type { PlanetBody } from '../../../render/planet';
import { GROW, VAULT, terraces, vault } from '../../../universe/civic/granary';
import type { Block } from '../../../universe/cityvol';
import type { Ctx, Layer } from '../../field';
import { Standing } from './standing';

/** The glass on the glasshouses, green from inside after dark, and what hums about over the beds. */
class Terraces extends Standing {
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o);
    const q = terraces(o), k = VAULT[this.w.city.layout.style], G = new Glazing(), hi = k === 1 ? 6.5 : k === 3 ? 5.5 : 7;
    for (const h of q.houses) {
      const P = profile(k, h.hw, hi), y = h.y + 0.9, n = P.length - 1, L = h.x - h.hl, R = h.x + h.hl;
      for (let i = 0; i < n; i++) { const [za, ya] = P[i]!, [zb, yb] = P[i + 1]!; G.quad([L, y + ya, h.z + za], [R, y + ya, h.z + za], [R, y + yb, h.z + zb], [L, y + yb, h.z + zb], ya / hi, yb / hi, 0, h.hl * 2); }
      // Ends, above head height over the doors.
      for (const x of [L, R]) for (let i = 0; i < n; i++) { const [za, ya] = P[i]!, [zb, yb] = P[i + 1]!, low = Math.abs(za + zb) / 2 < 1.7 ? 2.2 : 0; if (ya > low && yb > low || !low) G.quad([x, y + low, h.z + za], [x, y + low, h.z + zb], [x, y + Math.max(low, yb), h.z + zb], [x, y + Math.max(low, ya), h.z + za], low / hi, 1, za, zb); }
    }
    put(this.group, G.build(), glass(this.w, [0.75, 0.95, 0.85], [0.1, 0.55, 0.17]), 2);
    // Pollinators: little lights that work the rows.
    const a: number[][] = [], b: number[][] = [];
    q.houses.forEach((h, i) => { for (let j = 0; j < 7; j++) { a.push([h.x, h.y + 1.6, h.z, j / 7 + i * 0.13]); b.push([h.hl * 0.85, h.hw * 0.8, 1.6, i * 7 + j]); } });
    motes(this.group, this.w, a, b, `float s = aA.w * 6.2832, k = t * (0.13 + 0.1 * h(aB.w)); p = aA.xyz + vec3(sin(k + s) * aB.x, aB.z * (0.5 + 0.5 * sin(k * 3.7 + s * 2.0)) + 0.12 * sin(t * 3.0 + s), sin(k * 1.9 + s * 3.0) * aB.y); size = 0.09; c = mix(vec3(1.0, 0.7, 0.25), vec3(0.6, 1.0, 0.5), h(aB.w + 3.0)) * 2.2;`, { day: 0.5 });
    steam(this.group, this.w, q.farms.map((f) => ({ x: f.x, y: q.top + 48, z: f.z, r: 1.6, up: 13, k: 0.3 })), 10, [0.4, 1, 0.5]);
  }
}
/** Cold that creeps out from under the great door and off the towers. */
class Vault extends Standing {
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o);
    const q = vault(o), top = q.n * q.up;
    steam(this.group, this.w, [{ x: 0, y: 0.1, z: q.face + 1.8, r: 4.5, up: 2.2, k: 0.32 }, { x: -4, y: 0.1, z: q.face + 2.4, r: 3, up: 1.6, k: 0.3 }, { x: 4, y: 0.1, z: q.face + 2.4, r: 3, up: 1.6, k: 0.3 }, { x: -9, y: top + 3.6, z: q.zc + 1, r: 0.7, up: 8, k: 0.35 }, { x: 9, y: top + 3.6, z: q.zc + 1, r: 0.7, up: 8, k: 0.35 }, { x: 13, y: 53, z: q.zc - 25, r: 2, up: 16, k: 0.35 }], 14, [0.4, 1, 0.5]);
    const a: number[][] = [], b: number[][] = [];
    for (let i = 0; i < 60; i++) { a.push([0, top + 2, q.zc, i / 60]); b.push([q.R * (0.35 + 0.6 * ((i * 0.618) % 1)), i, 0, 0]); }
    motes(this.group, this.w, a, b, `float s = aA.w * 6.2832 + t * 0.03; p = aA.xyz + vec3(cos(s) * aB.x, 0.0, sin(s) * aB.x); p.y = max(0.6, (${q.R.toFixed(1)} - aB.x) / 3.5 + 1.2) + 0.7 * sin(t * 0.7 + aB.y); size = 0.08; c = ${`vec3(${GROW.join(', ')})`} * 1.4 * (0.4 + 0.6 * sin(t * 1.3 + aB.y * 2.0)) * vec3(1.0); c = max(c, vec3(0.0));`, { day: 0 });
  }
}
export const granary = (body: PlanetBody, c: Ctx, o: Block, what: 'great' | 'lesser'): Layer => (what === 'great' ? new Terraces(body, c, o) : new Vault(body, c, o));
