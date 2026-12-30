import * as THREE from 'three';
import { clamp, lerp, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { SlowWork, bone, egg, sdfMesh, smin, type P3 } from '../../render/life-mesh';
import { mineralMat } from '../../render/mineral';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { Sprig, sprigUniforms } from '../../render/sprig';
import type { Site } from '../../universe/sites';
import { Box } from '../box';
import type { Ctx, Place } from '../field';
import { litter } from '../loose';

/**
 * Somebody very large lay down here, a long time before anybody was counting. The tail is a ramp, the back is a path nine metres
 * up, the ribs are a hall with no roof, and there is room in the skull for a person and whatever the last person left there.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), clampT = (x: number) => clamp(x, 0, 1);
/** Along the backbone, tail to neck: x, height of its middle, how thick. Patch metres before it is bent to the ground. */
const SPINE: readonly (readonly [number, number, number])[] = [[-43, -0.15, 0.28], [-36, 0.5, 0.42], [-29, 2.0, 0.62], [-21, 4.6, 0.86], [-12, 7.3, 1.05], [-3, 8.8, 1.15], [6, 8.5, 1.1], [13, 6.9, 0.98], [19, 4.9, 0.9], [24, 3.9, 0.86]];
const curve = (x: number, k: 1 | 2) => { const S = SPINE; let i = 0; while (i < S.length - 2 && S[i + 1]![0] < x) i++; const a = S[Math.max(0, i - 1)]!, b = S[i]!, c = S[i + 1]!, d = S[Math.min(S.length - 1, i + 2)]!, t = clampT((x - b[0]) / (c[0] - b[0])), m0 = (c[k] - a[k]) / (c[0] - a[0]) * (c[0] - b[0]), m1 = (d[k] - b[k]) / (d[0] - b[0]) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; return b[k] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + c[k] * (-2 * t3 + 3 * t2) + m1 * (t3 - t2); };
const SKULL = V(33.5, 0, 0), X0 = -43, X1 = 24;
/** The skull in its own metres: nose along +x, lower jaw on the ground, y 0 the ground. Hollow, with the mouth and the back of it open. */
export function skullSdf(x: number, y: number, z: number): number {
  const s = Math.abs(z), jaw = Math.min(bone(x, y, s, [-4.6, 0.7, 2.7], [6.6, 0.3, 0.75], 0.55, 0.34), bone(x, y, s, [-4.6, 0.7, 2.7], [-5.2, 3.2, 2.9], 0.55, 0.42));
  const crown = egg(x + 2.6, y - 4.3, z, 4.4, 3.3, 3.6), snout = smin(bone(x, y, z, [-1, 4.2, 0], [7.2, 3.0, 0], 2.35, 1.15), bone(x, y, s, [0, 3.7, 1.5], [6.8, 2.7, 0.7], 1.2, 0.75), 0.8);
  let d = smin(crown, snout, 1.5);
  d = smin(d, bone(x, y, s, [-4.2, 5.4, 2.6], [0.4, 6.0, 2.3], 0.5, 0.62), 0.9); // brow
  d = smin(d, bone(x, y, s, [-5, 3.4, 2.9], [1.5, 2.9, 2.7], 0.45, 0.5), 0.6); // cheek
  d = Math.max(d, 2.35 - y + 0.12 * (x - 1)); // the roof of the mouth, and the end of it
  d = smin(d, bone(x, y, s, [-5.4, 2.2, 1.9], [-5.6, 4.2, 1.7], 0.5, 0.7), 0.6);
  const hole = Math.min(egg(x + 1.0, y - 4.75, s - 3.1, 1.35, 1.05, 1.5), egg(x - 5.6, y - 3.85, s - 0.62, 0.95, 0.42, 0.36), egg(x + 3.4, y - 3.9, z, 3.4, 2.3, 2.65), egg(x + 6.6, y - 2.2, z, 2.4, 2.6, 1.35), bone(x, y, z, [-3, 2.1, 0], [6, 2.0, 0], 1.7, 0.6));
  d = -smin(-d, hole, 0.25);
  // Teeth, less a few.
  if (y < 3 && x > 0.6) { const i = Math.round((x - 1.2) / 0.92), tx = 1.2 + i * 0.92; if (i >= 0 && i < 7 && i !== 3) { const w = lerp(1.95, 0.8, clampT((tx - 1) / 6)), L = i > 3 && i < 6 ? 1.45 : 0.95; d = Math.min(d, bone(x, y, s, [tx, 2.62 - tx * 0.02, w], [tx + 0.18, 2.62 - L, w + 0.08], 0.27, 0.04)); if (i % 2 === 0) d = Math.min(d, bone(x, y, s, [tx + 0.4, 0.5, w * 1.02], [tx + 0.5, 1.45, w * 1.08], 0.22, 0.04)); } }
  return Math.min(d, jaw);
}
interface Rod { a: P3; b: P3; ra: number; rb: number }

export class Bones implements Place {
  private seat: Seat; private group = new THREE.Group(); private mat: THREE.Material; private trash: THREE.BufferGeometry[] = []; private rods: Rod[] = []; private work = new SlowWork(); private box: Box; private lamp: PlanetBody['lamps'][number]; private clear: { pos: V3; r: number }[] = [];
  private skullY: number;
  constructor(readonly site: Site, private body: PlanetBody, private c: Ctx) {
    const s = this.seat = new Seat(body, site.dir, site.h, site.turn), r = new Rng(site.seed), F = body.def.flora, ice = body.def.type === 'ice', k = new Sprig();
    this.group.position.copy(s.origin); this.group.quaternion.copy(s.quat); body.group.add(this.group);
    this.mat = mineralMat(c.world, body.lit, { u: sprigUniforms(), moss: F && body.def.atmosphere ? [F.leaf[0] * 0.5, F.leaf[1] * 0.55, F.leaf[2] * 0.4] : undefined, scale: 0.6 });
    for (const [x, z, q] of [[33, 0, 8], [0, 0, 12], [-14, 0, 9], [14, 0, 9]] as const) this.clear.push({ pos: s.global(x, s.ground(x, z), z, V()), r: q });
    body.cleared = [...body.cleared, ...this.clear];
    const base: Rgb = ice ? [0.52, 0.58, 0.62] : body.def.type === 'molten' ? [0.2, 0.17, 0.15] : [0.62, 0.55, 0.43], dark: Rgb = [base[0] * 0.42, base[1] * 0.36, base[2] * 0.3], tone = (f: number): Rgb => [lerp(dark[0], base[0], f), lerp(dark[1], base[1], f), lerp(dark[2], base[2], f)];
    // Backbone: a drum, a pair of wings and a spike for each, and flat enough along the top to walk on.
    const pitch = 1.42; let n = 0;
    for (let x = X0; x < X1; x += pitch * lerp(0.62, 1, clampT((x + 43) / 26)), n++) {
      const y = this.spine(x), th = curve(x, 2), y1 = this.spine(x + 1), z = this.side(x), a = Math.atan2(y1 - y, 1), jig = r.range(-0.06, 0.06), L = pitch * 0.42 * lerp(0.6, 1, clampT((x + 43) / 26));
      const at = (u: number, w: number, q: number): P3 => [x + Math.cos(a) * u - Math.sin(a) * w, y + Math.sin(a) * u + Math.cos(a) * w, z + q];
      k.stem([at(-L, 0, jig), at(-L * 0.93, 0, jig), at(-L * 0.4, 0, jig), at(L * 0.4, 0, jig), at(L * 0.93, 0, jig), at(L, 0, jig)], [th * 0.6, th * 1.02, th * 0.86, th * 0.86, th * 1.02, th * 0.6], (f) => tone(0.55 + 0.45 * Math.abs(f - 0.5) * 2), { n: 12, rough: 0.04, seed: n });
      for (const q of [-1, 1]) if (r.chance(0.93)) k.stem([at(0, 0.1, q * th * 0.7), at(-0.1, th * 0.25, q * th * 1.7), at(-0.4, th * 0.1, q * th * 2.35)], [th * 0.4, th * 0.26, th * 0.09], (f) => tone(0.9 - f * 0.25), { n: 7, rough: 0.1, seed: n + q });
      // Spikes to either side of the path rather than down the middle: this one had a double row, luckily.
      if (x > -30 && r.chance(0.86)) for (const q of [-1, 1]) k.stem([at(0, th * 0.55, q * th * 0.72), at(-0.25, th * 1.5, q * th * 1.05), at(-0.75, th * (1.9 + 0.6 * Math.sin(n * 0.7)), q * th * 1.12)], [th * 0.27, th * 0.17, th * 0.04], (f) => tone(1 - f * 0.3), { n: 6, rough: 0.1, seed: n * 3 + q });
    }
    // Ribs. Two of them have gone, and one is lying where it fell.
    for (let i = 0; i < 10; i++) for (const q of [-1, 1]) {
      const x = -14.5 + i * 2.95, y = this.spine(x), th = curve(x, 2), W = 7.6 * Math.sin(lerp(0.75, 2.45, i / 9)) + 0.6, gone = r.chance(0.13), stub = gone || r.chance(0.12), lean = r.range(-0.5, 0.5) - 0.9, pts: P3[] = [], rad: number[] = [], top = stub ? r.range(0.3, 0.55) : 1, m = 13;
      for (let j = 0; j <= m; j++) { const f = (j / m) * top, a = f * 2.45, zz = Math.sin(Math.min(a, 2.6)) * W * (1 + 0.12 * f), xx = x + lean * f * f * 2.2, foot = s.ground(xx, q * zz) - 0.7, yy = lerp(y + 0.25 + Math.sin(a) * 0.9, foot, (1 - Math.cos(a)) / (1 - Math.cos(2.45))); pts.push([xx, yy - this.sag(xx, zz), q * (zz + th * 0.35) + this.side(x)]); rad.push(lerp(0.4, 0.2, f) * (j === m && stub ? 0.5 : 1) * (1 + 0.14 * Math.sin(f * 9 + i))); }
      k.stem(pts, rad, (f) => tone(1 - 0.35 * f), { n: 9, rough: 0.07, seed: i * 2 + q });
      for (let j = 0; j < m; j += 1) this.rods.push({ a: pts[j]!, b: pts[j + 1]!, ra: rad[j]!, rb: rad[j + 1]! });
      if (gone && i > 2 && i < 8) { const L: P3[] = []; for (let j = 0; j <= 9; j++) { const u = j / 9, lx = x + lean + 1.4 + 1.2 * Math.sin(u * 3), lz = q * (2.5 + u * 7.5); L.push([lx, s.ground(lx, lz) + 0.12 + 0.5 * Math.sin(u * Math.PI), lz]); } k.stem(L, L.map((_, j) => 0.33 - j * 0.02), () => tone(0.8), { n: 8, rough: 0.09, seed: 7 }); }
    }
    // Shoulders, hips and what is left of four legs.
    for (const [x, reach, out] of [[14.5, 6.5, 4.6], [-17, 5.8, 4.2]] as const) for (const q of [-1, 1]) {
      const y = this.spine(x), z = this.side(x), kx = x + 1.6, kz = q * (out + 1.4), g1 = s.ground(kx, kz), fx = x - 1.2 - (q > 0 ? 1.5 : 0), fz = q * (out + 3 + (q > 0 ? 1.2 : 0)), g2 = s.ground(fx, fz);
      k.stem([[x - 2, y + 0.3, z + q * 0.7], [x - 0.6, y - 0.6, z + q * 1.8], [x, y - 2.2, q * out * 0.72]], [1.0, 1.25, 0.5], () => tone(0.92), { n: 9, rough: 0.12, seed: x });
      const limb = (a: P3, b: P3, th: number) => { const at = (f: number): P3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]; k.stem([at(0), at(0.05), at(0.14), at(0.5), at(0.86), at(0.95), at(1)], [th * 0.9, th * 1.5, th * 0.95, th * 0.8, th, th * 1.6, th * 0.9], (f) => tone(0.7 + 0.3 * Math.abs(f - 0.5) * 2), { n: 10, rough: 0.05, seed: q }); this.rods.push({ a, b, ra: th, rb: th }); };
      limb([x, y - 2.2, q * out * 0.72], [kx, g1 + 1.0 - reach * 0, kz], 0.52); limb([kx, g1 + 1.0, kz], [fx, g2 + 0.3, fz], 0.4);
      for (let t = 0; t < 4; t++) { const a = -0.7 + t * 0.4 + (q > 0 ? 0 : 0), l = r.range(1.7, 2.5), tx = fx + Math.cos(a) * l + 0.4, tz = fz + q * (Math.sin(a) * l + 0.6); k.stem([[fx + 0.3, g2 + 0.25, fz + q * 0.2], [lerp(fx, tx, 0.55), s.ground(lerp(fx, tx, 0.55), lerp(fz, tz, 0.55)) + 0.34, lerp(fz, tz, 0.55)], [tx, s.ground(tx, tz) - 0.05, tz]], [0.24, 0.2, 0.07], () => tone(0.85), { n: 7, rough: 0.1, seed: t }); }
    }
    const main = new THREE.Mesh(this.keep(k.build()), this.mat); main.castShadow = main.receiveShadow = true; this.group.add(main);
    // The skull takes a moment.
    const y0 = this.skullY = Math.min(s.ground(28, 0), s.ground(34, 0), s.ground(39, 0)) + 0.3 - this.sag(33, 0), sk = new THREE.Group(); sk.position.set(SKULL.x, y0, SKULL.z); sk.rotation.y = 0; this.group.add(sk);
    const self = this, cell = 0.19;
    this.work.add((function* () {
      const g = yield* sdfMesh({ sdf: skullSdf, min: [-7.6, -0.7, -4.2], max: [8.6, 8.2, 4.2], cell: [cell, cell, cell], attrs: { color: { size: 3, at: (x, y, z, o) => { const inside = clampT(1 - (egg(x + 3.2, y - 3.6, z, 3.8, 2.8, 3.0) + 0.35) / 0.7), e = clampT(0.25 + 0.12 * y) * (1 - 0.6 * inside), t = tone(y < 2.6 && x > 0.8 && Math.abs(z) < 2.4 ? 1.1 : 0.35 + 0.65 * e); o[0] = t[0]; o[1] = t[1]; o[2] = t[2]; } }, aG: { size: 2, at: (_x, _y, _z, o) => { o[0] = 0; o[1] = 0; } } } });
      if (self.gone) { g.dispose(); return; }
      const m = new THREE.Mesh(self.keep(g), self.mat); m.castShadow = m.receiveShadow = true; sk.add(m);
    })());
    const floor = (x: number, z: number) => s.ground(x, z) - this.sag(x, z);
    this.box = new Box(c.world, body.lit, this.group, 'chest', { at: [SKULL.x - 3.4, floor(SKULL.x - 3.4, -0.5) - 0.02, -0.5], turn: 1.35, seed: site.seed ^ 0x501, tier: Math.min(3, site.tier + 1) as 2 | 3, table: 'relic', name: 'Chest behind the teeth', title: 'Kept in the skull', open: c.has(site, 'skull'), done: () => c.done(site, 'skull') });
    this.lamp = { pos: s.global(SKULL.x - 3.2, y0 + 2.6, 0.6, V()), rgb: [0.9, 2.8, 2.4], reach: 13 };
    litter(c.touch.loose, this, site.seed, 13, (i) => { const q = new Rng(hash32(site.seed, i, 0xb0)), x = q.range(-22, 36), z = q.range(4, 13) * (q.chance(0.5) ? 1 : -1); return s.global(x, s.ground(x, z), z, V()); }, ['bone', 'bone', 'bone', 'bone', 'rock', 'limb'], { scale: 1.25 });
  }
  private gone = false;
  private keep(g: THREE.BufferGeometry) { this.trash.push(g); return g; }
  private sag(x: number, z: number) { return (x * x + z * z) / (2 * this.seat.level); }
  /** Middle of the backbone. The ends lie on whatever ground there is, and the hump only follows it in a general way. */
  private lift = new Map<number, number>();
  private g(x: number) { let v = this.lift.get(x); if (v === undefined) this.lift.set(x, (v = this.seat.ground(x, this.side(x)) - this.sag(x, 0))); return v; }
  private spine(x: number) { const i = Math.floor(x / 4) * 4, t = (x - i) / 4; return curve(x, 1) + lerp(this.g(i), this.g(i + 4), t); }
  private side(x: number) { return 1.7 * Math.sin(x * 0.055 + 0.4) * clampT((24 - x) / 20) + (x < -20 ? ((x + 20) * 0.1) ** 2 : 0); }
  /** What is solid near a point, patch metres: how far off, or less than nothing inside. */
  private skull(x: number, y: number, z: number) { return skullSdf(x - SKULL.x, y - this.skullY, z - SKULL.z); }
  floor(p: V3) {
    const q = this.seat.local(p, D), x = q.x, z = q.z, y = q.y, sag = this.sag(x, z); let f = -Infinity;
    if (x > X0 && x < X1 + 2.5 && Math.abs(z) < 9) { const c = Math.min(x, X1), w = Math.abs(z - this.side(c)), th = curve(c, 2); if (w < th * 1.15) { const t = this.spine(c) + sag + th * (w < th * 0.7 ? 0.98 : 0.8); if (t < y + 0.75) f = t; } }
    if (x > 25 && x < 42 && Math.abs(z) < 4.3 && y > 1.5) { let h = y - sag + 0.7; for (let i = 0; i < 14; i++) { const d = this.skull(x, h, z); if (d < 0.05) break; h -= Math.max(d * 0.85, 0.05); if (h < y - 1.6) break; } if (h > y - 1.6 && h < y - sag + 0.69) f = Math.max(f, h + sag); }
    return f + this.site.h;
  }
  collide(p: V3, r: number) {
    const s = this.seat, q = s.local(p, V());
    if (q.lengthSq() > 2700) return;
    const x0 = q.x, z0 = q.z, y = q.y, sag = this.sag(q.x, q.z);
    this.box.collide(q, r);
    // The backbone, where it is too high to step on and too low to walk under.
    if (q.x > X0 && q.x < X1 + 1) { const c = Math.min(q.x, X1), th = curve(c, 2), top = this.spine(c) + sag + th * 0.9, w = q.z - this.side(c), wide = th * 0.85 + r; if (top > y + 0.75 && top - th * 1.8 < y + 1.7 && Math.abs(w) < wide) q.z += (w < 0 ? -1 : 1) * (wide - Math.abs(w)); }
    // Shins, waist and shoulders.
    for (const up of [0.45, 1.35]) {
      const h = y + up - sag;
      for (const b of this.rods) {
        if (Math.abs(q.x - b.a[0]) > 6 || Math.abs(q.z - b.a[2]) > 6 || Math.min(b.a[1], b.b[1]) > h + 2) continue;
        const ux = b.b[0] - b.a[0], uy = b.b[1] - b.a[1], uz = b.b[2] - b.a[2], t = clampT(((q.x - b.a[0]) * ux + (h - b.a[1]) * uy + (q.z - b.a[2]) * uz) / (ux * ux + uy * uy + uz * uz)), dx = q.x - b.a[0] - ux * t, dy = h - b.a[1] - uy * t, dz = q.z - b.a[2] - uz * t, d = Math.hypot(dx, dy, dz), w = lerp(b.ra, b.rb, t) + r, flat = Math.hypot(dx, dz);
        if (d < w && flat > 1e-3) { const need = Math.sqrt(Math.max(0, w * w - dy * dy)); q.x += (dx / flat) * (need - flat); q.z += (dz / flat) * (need - flat); }
      }
      if (q.x > 24 && q.x < 43 && Math.abs(q.z) < 5.5) for (let i = 0; i < 2; i++) { const d = this.skull(q.x, h, q.z); if (d > r * 0.8) break; const e = 0.12, gx = this.skull(q.x + e, h, q.z) - this.skull(q.x - e, h, q.z), gz = this.skull(q.x, h, q.z + e) - this.skull(q.x, h, q.z - e), l = Math.hypot(gx, gz); if (l < 0.03) break; const m = Math.min(0.5, r * 0.8 - d); q.x += (gx / l) * m; q.z += (gz / l) * m; }
    }
    if (q.x !== x0 || q.z !== z0) s.global(q.x, y, q.z, p);
  }
  blocked(p: V3) { const q = this.seat.local(p, D); return q.x > 25 && q.x < 42 && Math.abs(q.z) < 4.5 && q.y < 9 && this.skull(q.x, q.y - this.sag(q.x, q.z), q.z) < 0.12; }
  update(dt: number, c: Ctx) {
    this.work.run(3); this.box.update(dt, c);
    if (!this.body.lamps.includes(this.lamp)) this.body.lamps.push(this.lamp);
    if (!c.feet || c.room) return;
    const q = this.seat.local(c.feet, D);
    if (Math.abs(q.z) < 14 && q.x > -44 && q.x < 42) c.found(this.site, 'The bones of something enormous');
  }
  acts(feet: V3) { return feet.distanceTo(this.seat.origin) < 50 ? this.box.acts((p, o) => this.seat.global(p.x, p.y + this.sag(p.x, p.z), p.z, o)) : []; }
  get quarry() { return this.box.quarry; }
  dispose() {
    this.gone = true; this.work.clear(); this.box.dispose(); this.group.removeFromParent(); this.mat.dispose(); for (const g of this.trash) g.dispose();
    this.body.cleared = this.body.cleared.filter((q) => !this.clear.includes(q)); const i = this.body.lamps.indexOf(this.lamp); if (i >= 0) this.body.lamps.splice(i, 1);
    this.c.touch.loose.clear(this, this.c.near);
  }
}
