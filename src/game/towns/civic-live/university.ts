import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { beams, motes, steam } from '../../../render/civic/live';
import { ribs } from '../../../render/civic/parts';
import { Mat } from '../../../render/streetkit';
import type { PlanetBody } from '../../../render/planet';
import { DRESS } from '../../../universe/civic/lay';
import { PAGE, courts, library, quad } from '../../../universe/civic/university';
import type { Block } from '../../../universe/cityvol';
import type { Ctx, Layer } from '../../field';
import { Standing } from './standing';

/** Ribs on the dome, light out of the eye of it, and leaves of light that go up from the courts and find their way in. */
class Library extends Standing {
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); const q = library(o), style = this.w.city.layout.style, D = DRESS[style], sq = style === 'crystal' ? 1.15 : 0.92, r = q.R - 2.4, top = q.drum + 4 + r * sq * 0.994, yard = courts(o);
    const cap = new THREE.Group(); cap.position.set(0, 0, q.z); cap.updateMatrix(); this.group.add(cap); this.soup((g) => { g.use(Mat.Metal, D.metal); ribs(g, r, q.drum + 4, sq, 24, 0.24, 6, 0.24); g.use(Mat.Lamp, PAGE, PAGE, 3); for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * 6.2832; for (const t of [0.22, 0.46, 0.7, 0.92]) { const k = r * Math.cos(t) + 0.35; g.egg(Math.cos(a) * k, q.drum + 4 + r * sq * Math.sin(t), Math.sin(a) * k, 0.34 * Math.cos(t), 0.34 * Math.cos(t), 0.34 * Math.cos(t), 6, 4); } } }, cap, 40);
    const a: number[][] = [], b: number[][] = []; yard.forEach((y, i) => { for (let j = 0; j < 26; j++) { a.push([y.x + (((j * 0.618) % 1) - 0.5) * y.hx * 1.6, 1.4, y.z + (((j * 0.383) % 1) - 0.5) * y.hz * 1.6, j / 26 + i * 0.09]); b.push([i * 100 + j, 0, 0, 0]); } });
    motes(this.group, this.w, a, b, `float f = fract(t * 0.022 + aA.w), n = aB.x, g = smoothstep(0.1, 0.95, f), w = 1.0 - g, s = f * 9.0 + n; vec2 k = aA.xz - vec2(0.0, ${q.z.toFixed(1)}); float e = g * 2.2; k = mat2(cos(e), sin(e), -sin(e), cos(e)) * k; p = vec3(k.x * w, mix(aA.y, ${(top + 4).toFixed(1)}, pow(f, 0.8)) + 9.0 * sin(g * 3.1416), k.y * w + ${q.z.toFixed(1)}) + vec3(sin(s), 0.4 * sin(s * 2.0), cos(s * 1.3)) * 1.2; size = 0.17 * (0.55 + 0.45 * abs(sin(t * 2.4 + n))); c = vec3(1.0, 0.76, 0.42) * 3.0 * smoothstep(0.0, 0.05, f) * smoothstep(1.0, 0.93, f);`, { day: 0.2 });
    beams(this.group, this.w, [{ x: 0, y: top + 4, z: q.z, c: PAGE, len: 520, wide: 30, tilt: 0, sway: 0, speed: 0.1, turn: 0, k: 0.9 }]);
  }
}
/** A clock that is right: noon is when the sun is highest over it. And smoke from somebody's fire. */
class Quad extends Standing {
  private hands: { m: THREE.Mesh; face: THREE.Matrix4; big: boolean }[] = []; private at = -9; private up = new THREE.Vector3(); private east = new THREE.Vector3(); private last = -1; private c: Ctx;
  constructor(body: PlanetBody, c: Ctx, o: Block) {
    super(body, c, o); this.c = c; const q = quad(o), D = DRESS[this.w.city.layout.style], k = q.clock, y = k.h - 13.2, R = 4.1; this.up.set(o.dir[0], o.dir[1], o.dir[2]); this.east.set(this.up.z, 0, -this.up.x).normalize();
    const disc = this.soup((g) => { const pt = (r: number, a: number, z: number) => [Math.sin(a) * r, Math.cos(a) * r, z] as const; g.use(Mat.Lamp, [0.85, 0.8, 0.66], [1, 0.86, 0.6], 0.8); const m = g.v(0, 0, 0.1, 0, 0, 1); let p = -1; for (let i = 0; i <= 36; i++) { const v = g.v(...pt(R, (i / 36) * 6.2832, 0.1), 0, 0, 1); if (p >= 0) g.tri(m, p, v); p = v; } g.use(Mat.Metal, D.metal); for (let i = 0; i < 36; i++) g.rod(...pt(R, (i / 36) * 6.2832, 0.16), ...pt(R, ((i + 1) / 36) * 6.2832, 0.16), 0.22, undefined, 5); g.use(Mat.Plain, [0.03, 0.025, 0.02]); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, w = i % 3 ? 0.09 : 0.17, l = i % 3 ? 0.55 : 0.85, s = Math.sin(a), e = Math.cos(a), r0 = R - 0.4, r1 = R - 0.4 - l; g.quad(s * r0 - e * w, e * r0 + s * w, 0.14, s * r0 + e * w, e * r0 - s * w, 0.14, s * r1 + e * w, e * r1 - s * w, 0.14, s * r1 - e * w, e * r1 + s * w, 0.14); } }, this.group, R + 1)!;
    const hand = (l: number, w: number, z: number) => this.soup((g) => { g.use(Mat.Plain, [0.02, 0.018, 0.015]); g.quad(-w, -l * 0.18, z, w, -l * 0.18, z, w * 0.35, l, z, -w * 0.35, l, z); }, this.group, R + 1)!;
    const hs = [hand(2.35, 0.24, 0.2), hand(3.4, 0.16, 0.26)];
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, f = new THREE.Matrix4().makeRotationY(a).setPosition(k.x + Math.sin(a) * (k.w - 0.2), y, k.z + Math.cos(a) * (k.w - 0.2)); for (const [j, m] of [disc, ...hs].entries()) { const u = i ? m.clone() : m; u.matrixAutoUpdate = false; if (i) this.group.add(u); if (j) this.hands.push({ m: u, face: f, big: j === 2 }); else u.matrix.copy(f); } }
    steam(this.group, this.w, [{ x: -q.X + 9, y: 24, z: q.z1 - 8, r: 0.5, up: 15, k: 0.28 }, { x: 12, y: 32, z: q.zi0 - 8, r: 0.5, up: 13, k: 0.25 }], 11, PAGE);
    const a: number[][] = [], b: number[][] = [], gz = (q.zi1 - q.zi0) / 2; for (let i = 0; i < 60; i++) { a.push([(((i * 0.618) % 1) - 0.5) * q.xi * 1.7, 0.5 + 4 * ((i * 0.37) % 1), q.zc + (((i * 0.383) % 1) - 0.5) * gz * 1.6, i]); b.push([0, 0, 0, 0]); }
    motes(this.group, this.w, a, b, 'float n = aA.w; p = aA.xyz + vec3(1.6 * sin(t * 0.21 + n), 0.5 * sin(t * 0.5 + n * 2.0), 1.6 * cos(t * 0.17 + n * 3.0)); size = 0.06; c = vec3(1.0, 0.85, 0.4) * 2.4 * pow(max(0.0, sin(t * 0.8 + n * 2.3)), 2.0);', { day: 0 });
    const gold: Rgb = PAGE; beams(this.group, this.w, [0, 1, 2, 3].map((i) => { const s = (i * Math.PI) / 2; return { x: k.x + Math.sin(s) * (k.w + 2.4), y: k.h - 21, z: k.z + Math.cos(s) * (k.w + 2.4), c: gold, len: 24, wide: 5, tilt: 0.08, sway: 0, speed: 0.1, turn: 0, k: 1.2 }; })); this.set(0.4);
  }
  /** `day` from 0 at midnight to 1. The block is laid out left-handed, so clockwise is the other way about. */
  private set(day: number) { const h = day * 24; for (const { m, face, big } of this.hands) { m.matrix.makeRotationZ((big ? h % 1 : (h % 12) / 12) * 6.2832).premultiply(face); m.matrixWorldNeedsUpdate = true; } }
  protected override move() {
    if (this.t - this.at < 1) return; this.at = this.t; SUN.copy(this.body.sunDir).applyQuaternion(TURN.copy(this.body.quat).invert()); const noon = SUN.x * this.up.x + SUN.z * this.up.z, side = SUN.dot(this.east) * Math.hypot(this.up.x, this.up.z), day = (0.5 - Math.atan2(side, noon) / 6.2832 + 1) % 1; this.set(day);
    // It strikes the hours, once for each, for anybody within a street or two. Not while the clock is only catching up.
    const h = Math.floor(day * 24); if (this.last >= 0 && h === (this.last + 1) % 24 && this.c.feet && this.near(this.c.feet)) { this.left = h % 12 || 12; this.next = this.t; } this.last = h;
    if (this.left > 0 && this.t >= this.next) { this.left--; this.next = this.t + 1.9; this.c.audio.chime(45, 0.35, 2.2); }
  }
  private left = 0; private next = 0;
}
const SUN = new THREE.Vector3(), TURN = new THREE.Quaternion();
export const university = (body: PlanetBody, c: Ctx, o: Block, what: 'great' | 'lesser'): Layer => (what === 'great' ? new Library(body, c, o) : new Quad(body, c, o));
