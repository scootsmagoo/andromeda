import * as THREE from 'three';
import { motes, shine, steam, type Vent } from '../../../render/civic/live';
import type { PlanetBody } from '../../../render/planet';
import { UNDER, baths, rest } from '../../../universe/civic/spa';
import type { Block } from '../../../universe/cityvol';
import type { Act, Ctx, Layer } from '../../field';
import { Standing } from './standing';

/** Hot water: what rises off it, and the lips of the pools, which are stepped over and stepped down from. */
class Baths extends Standing {
  private q; private c: Ctx; private soaked = 0;
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); this.c = c; const q = (this.q = baths(o));
    const v: Vent[] = q.pools.map((b) => ({ x: b.x, y: b.y + 0.5, z: b.z, r: b.r * 0.8, up: 6 + b.y, k: 0.24 }));
    v.push({ x: 0, y: 47, z: -q.D + 16.5, r: 2.2, up: 30, k: 0.5 }); for (const s of [-1, 1]) v.push({ x: (s * (q.W + 24)) / 2, y: 28, z: -q.D + 16.5, r: 2, up: 18, k: 0.4 });
    steam(this.group, this.w, v, 11, UNDER);
    // Where two pools at one height run together only one of them is drawn over the other's edge, so each is lit by itself and faintly.
    shine(this.group, this.w, q.pools.map((b) => ({ x: b.x, y: b.y + q.water + 0.05, z: b.z, r: b.r - 0.2 })), [0.1, 0.62, 0.6]);
    // Candles set afloat.
    const a: number[][] = [], b: number[][] = []; for (const p of q.pools) for (let i = 0; i < 4; i++) { a.push([p.x, p.y + 0.56, p.z, i / 4]); b.push([p.r * 0.7, i + p.x, 0, 0]); }
    motes(this.group, this.w, a, b, 'float s = aA.w * 6.2832 + t * 0.02; p = aA.xyz + vec3(cos(s + aB.y) * aB.x * (0.6 + 0.4 * sin(t * 0.05 + aB.y)), 0.02 * sin(t + aB.y), sin(s + aB.y) * aB.x * (0.6 + 0.4 * cos(t * 0.06 + aB.y))); size = 0.16; c = vec3(1.0, 0.62, 0.25) * (2.0 + 0.5 * sin(t * 9.0 + aB.y * 5.0));', { day: 0.25 });
  }
  /** The pool a spot is over, if any. */
  private pool() { const { x, y, z } = this.plot; for (const b of this.q.pools) if (Math.abs(y - b.y) < 1.2 && Math.hypot(x - b.x, z - b.z) < b.r + 0.35) { let top = true; for (const u of this.q.pools) if (u.y > b.y + 0.1 && Math.hypot(x - u.x, z - u.z) < u.r + 0.5) top = false; if (top) return b; } return null; }
  override floor(p: THREE.Vector3): number {
    if (!this.near(p)) return -Infinity; const f = this.plot.floor(), b = this.pool(); if (!b) return f + this.o.ground;
    return Math.max(f, Math.hypot(this.plot.x - b.x, this.plot.z - b.z) > b.r - 0.3 && !this.q.pools.some((u) => u !== b && Math.abs(u.y - b.y) < 0.1 && Math.hypot(this.plot.x - u.x, this.plot.z - u.z) < u.r - 0.3) ? b.y + this.q.rim : -Infinity) + this.o.ground;
  }
  protected override move(dt: number, c: Ctx) { if (c.feet && this.near(c.feet) && this.wet()) this.soaked += dt; else this.soaked = 0; }
  private wet() { const b = this.pool(); return !!b && this.plot.y < b.y + 0.35 && Math.hypot(this.plot.x - b.x, this.plot.z - b.z) < b.r - 0.3; }
  override acts(feet: THREE.Vector3): Act[] {
    if (!this.near(feet) || !this.wet()) return [];
    const p = this.plot.out(this.plot.x, this.plot.y, this.plot.z); return [{ key: 'soak', pos: p, reach: 2, label: 'Lie back in the water', hold: 3, off: this.soaked < 1 ? 'Give it a moment' : null, do: () => { this.c.audio.splash(0.3); this.c.say('Warm through', 'The lime gets into your joints, in a good way.'); } }];
  }
}
/** The still pool breathes a little. */
class Rest extends Standing {
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); const q = rest(o); shine(this.group, this.w, [{ x: 0, y: 0.7, z: q.zp, r: q.pond - 0.1 }], [0.1, 0.6, 0.6]);
    steam(this.group, this.w, [{ x: 0, y: 0.7, z: q.zp, r: q.pond * 0.85, up: 3.5, k: 0.2 }, { x: q.W - 9, y: 34, z: -q.D + 9, r: 1.5, up: 10, k: 0.25 }], 16, UNDER);
    const a: number[][] = [], b: number[][] = []; for (let i = 0; i < 46; i++) { a.push([0, 1, q.zp, i / 46]); b.push([q.pond * (0.4 + 1.1 * ((i * 0.618) % 1)), i, 0.6 + 2.6 * ((i * 0.37) % 1), 0]); }
    motes(this.group, this.w, a, b, 'float s = aA.w * 6.2832 + t * 0.04 * (h(aB.y) - 0.5); p = aA.xyz + vec3(cos(s) * aB.x, aB.z + 0.4 * sin(t * 0.5 + aB.y), sin(s) * aB.x); size = 0.07; c = vec3(0.8, 1.0, 0.45) * 2.0 * max(0.0, sin(t * 0.9 + aB.y * 2.3));', { day: 0 });
  }
}
export const spa = (body: PlanetBody, c: Ctx, o: Block, what: 'great' | 'lesser'): Layer => (what === 'great' ? new Baths(body, c, o) : new Rest(body, c, o));
