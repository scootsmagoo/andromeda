import * as THREE from 'three';
import { TAU, clamp, lerp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { FxFollow } from '../../render/life-mesh';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { RIPPLES, Sprig, sprigMat, sprigUniforms } from '../../render/sprig';
import { Glints } from '../../render/stationkit';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Place } from '../field';
import { spansOf, type Spans } from '../spans';

/**
 * Trees that have learned to light up when something walks past, for reasons of their own. Every footstep goes out through the
 * whole grove as a ring of light, and rings a note that depends on where it fell. The old one in the middle keeps something.
 */
type V3 = THREE.Vector3;
type P3 = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V();
interface Hue { leaf: Rgb; tip: Rgb; cap: Rgb; heart: Rgb; bark: Rgb }
const HUES: readonly Hue[] = [
  { leaf: [0.02, 0.3, 0.34], tip: [0.12, 0.85, 0.75], cap: [0.55, 0.12, 0.6], heart: [1, 0.55, 0.18], bark: [0.13, 0.15, 0.17] },
  { leaf: [0.2, 0.07, 0.42], tip: [0.68, 0.3, 1], cap: [0.08, 0.6, 0.7], heart: [0.35, 1, 0.65], bark: [0.16, 0.12, 0.19] },
  { leaf: [0.42, 0.12, 0.05], tip: [1, 0.55, 0.14], cap: [0.1, 0.42, 0.75], heart: [0.35, 0.8, 1], bark: [0.19, 0.13, 0.1] },
  { leaf: [0.36, 0.04, 0.2], tip: [1, 0.3, 0.52], cap: [0.7, 0.6, 0.15], heart: [0.6, 1, 0.9], bark: [0.17, 0.12, 0.14] },
];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** A tree with its hair down: roots, a trunk that changed its mind twice, and curtains of light. */
function tree(k: Sprig, r: Rng, H: number, h: Hue, heart: boolean) {
  const lean = r.range(0, TAU), wob = r.range(0.05, 0.13) * H, th = H * (heart ? 0.1 : 0.052), pts: P3[] = [], m = heart ? 22 : 10;
  for (let i = 0; i <= m; i++) { const f = i / m; pts.push([Math.cos(lean + f * 4) * wob * Math.sin(f * 2.6), f * H * 0.72 - 0.15, Math.sin(lean + f * 4) * wob * Math.sin(f * 2.6)]); }
  // Light runs up in the cracks of the bark.
  const vein = (f: number, a: number) => (Math.sin(a * 3 + f * 9) > 0.8 ? (heart ? 1.1 : 0.6) : 0);
  k.stem(pts, pts.map((_, i) => th * ((heart ? 1.15 : 1.5) * Math.exp((-i / m) * 9) + 1 - 0.72 * (i / m))), (f) => mix(h.bark, h.tip, 0.02 + f * 0.1), { n: heart ? 28 : 12, rough: heart ? 0.17 : 0.13, seed: lean, glow: vein });
  for (let i = 0; i < (heart ? 9 : 6); i++) { const a = lean + (i / (heart ? 9 : 6)) * TAU + r.range(-0.2, 0.2), L = th * r.range(4, heart ? 5.2 : 6.4), R0: P3[] = []; for (let j = 0; j <= 9; j++) { const f = j / 9, b = a + 0.45 * f * f + 0.12 * Math.sin(f * 9 + i); R0.push([Math.cos(b) * L * (0.14 + 0.86 * f), th * 1.5 * (1 - f) ** 2.6 + th * 0.16 * Math.sin(f * 8 + i) * (1 - f) - 0.3 * f, Math.sin(b) * L * (0.14 + 0.86 * f)]); }
    k.stem(R0, R0.map((_, j) => th * (0.5 * (1 - j / 9) ** 0.8 + 0.07)), () => h.bark, { n: heart ? 12 : 6, rough: 0.14, seed: i }); }
  const arms = heart ? 13 : 8;
  for (let i = 0; i < arms; i++) {
    const a = lean + i * 2.4, f0 = lerp(0.62, 1, (i + 1) / arms), b = pts[Math.min(m, Math.round(f0 * m))]!, L = H * r.range(0.24, 0.42), up = H * r.range(0.1, 0.24), arm: P3[] = [];
    for (let j = 0; j <= 5; j++) { const f = j / 5; arm.push([b[0] + Math.cos(a + f * 0.5) * L * f, b[1] + up * Math.sin(f * 2.1), b[2] + Math.sin(a + f * 0.5) * L * f]); }
    k.stem(arm, arm.map((_, j) => th * (0.5 - j * 0.075)), (f) => mix(h.bark, h.tip, 0.05 + f * 0.3), { n: 7, rough: 0.08, seed: i, sway: 0.03, glow: (f) => (f > 0.5 ? f * 0.3 : 0) });
    // Curtains, longest at the ends.
    for (let j = 1; j <= 5; j++) for (let s = 0; s < (heart ? 13 : 10); s++) {
      const c = r.range(0, TAU), q = arm[j]!, o = r.range(0, 0.35) * j * 0.3 * (H / 9), x = q[0] + Math.cos(c) * o, z = q[2] + Math.sin(c) * o, len = H * r.range(0.13, 0.2 + j * 0.05), t = r.next();
      k.leaf([x, q[1] + r.range(-0.05, 0.15), z], [Math.cos(c) * 0.9, r.range(0.1, 0.9), Math.sin(c) * 0.9], len, 0.085 * (H / 8), 2.7, mix(h.leaf, h.tip, 0.12), mix(h.leaf, h.tip, 0.55 + 0.45 * t), { n: 5, sway: 0.16, glow: 0.55 + t * 0.9, base: 0.5, round: 0.35 });
    }
    // A tuft over each arm, so that it is a crown from above and not a broom.
    for (let s = 0; s < 14; s++) { const c = s * 2.4, q = arm[2 + (s % 4)]!; k.leaf([q[0], q[1], q[2]], [Math.cos(c), r.range(0.7, 1.6), Math.sin(c)], H * r.range(0.09, 0.14), 0.13 * (H / 8), 1.1, h.leaf, mix(h.leaf, h.tip, 0.7), { n: 3, sway: 0.08, glow: 0.35, round: 0.6 }); }
  }
}

export class Grove implements Place {
  private seat: Seat; private group = new THREE.Group(); private u = sprigUniforms(); private mat: THREE.MeshStandardMaterial; private trash: THREE.BufferGeometry[] = []; private trunks: { x: number; z: number; r: number }[] = []; private fruit: THREE.Mesh; private motes: Glints; private fx: FxFollow;
  private clear: { pos: V3; r: number }; private lamps: PlanetBody['lamps'] = []; private rip = 0; private last = V(1e9); private air = false; private hue: Hue; private seed: number; private heartY: number;
  constructor(readonly site: Site, private body: PlanetBody, private c: Ctx) {
    const s = this.seat = new Seat(body, site.dir, site.h, site.turn), r = new Rng(site.seed), h = this.hue = r.pick(HUES);
    this.seed = r.int(0, 4);
    this.group.position.copy(s.origin); this.group.quaternion.copy(s.quat); body.group.add(this.group);
    this.clear = { pos: s.origin.clone(), r: 33 }; body.cleared = [...body.cleared, this.clear];
    this.u.uGlow.value = 0.8; this.mat = sprigMat(body.lit, this.u, false, c.world.tex.detail);
    const Y = (x: number, z: number) => s.ground(x, z) - this.sag(x, z), parts = [new Sprig(), new Sprig(), new Sprig(), new Sprig()];
    this.heartY = Y(0, 0);
    parts[0]!.at(0, this.heartY, 0, () => tree(parts[0]!, r, 14.5, h, true)); this.trunks.push({ x: 0, z: 0, r: 2.1 });
    // The roots of the big one are things to climb over and not through.
    { const y = this.heartY, g = parts[0]!.solid((q, i) => spansOf(q, i, 0, i.length, [-7, y - 1, -7], [7, y + 4, 7], 0.2, (_x, h) => h < y + 2.6)); for (let q = g.next(); ; q = g.next()) if (q.done) { this.roots = q.value; break; } }
    for (let i = 0, t = 0; i < 19 && t < 300; t++) {
      const a = r.range(0, TAU), d = 8.5 + 24 * Math.sqrt(r.next()), x = Math.cos(a) * d, z = Math.sin(a) * d;
      // One way in is left open: it is nicer to arrive than to push through.
      if (this.trunks.some((q) => Math.hypot(q.x - x, q.z - z) < 5.4) || (Math.abs(z) < 3 && x > 0)) continue;
      const H = r.range(6.2, 10.5) * (1 - d / 110), k = parts[Math.floor(((a + TAU) % TAU) / TAU * 4) % 4]!; k.at(x, Y(x, z), z, () => tree(k, r, H, { ...h, tip: mix(h.tip, h.cap, i % 4 === 0 ? 0.75 : r.range(0, 0.25)), leaf: mix(h.leaf, h.cap, i % 4 === 0 ? 0.35 : 0) }, false)); this.trunks.push({ x, z, r: H * 0.075 }); i++;
    }
    // Underfoot: soft blades, and caps in rings round the trees.
    const low = new Sprig();
    for (let i = 0; i < 2300; i++) {
      const a = r.range(0, TAU), d = 34 * Math.sqrt(r.next()), x = Math.cos(a) * d, z = Math.sin(a) * d, y = Y(x, z), t = r.next();
      for (let j = 0; j < 3; j++) { const b = r.range(0, TAU); low.leaf([x + Math.cos(b) * 0.07, y - 0.03, z + Math.sin(b) * 0.07], [Math.cos(b) * 0.6, 1, Math.sin(b) * 0.6], r.range(0.18, 0.5), 0.05, 0.9, mix(h.leaf, [0.02, 0.03, 0.03], 0.5), mix(h.leaf, h.tip, 0.15 + 0.5 * t), { n: 2, sway: 0.05, glow: 0.18 + 0.4 * t * t, base: 1 }); }
    }
    for (const q of this.trunks) for (let i = 0; i < (q.r > 1 ? 26 : 11); i++) {
      const a = r.range(0, TAU), d = q.r * 2.2 + r.range(0.3, 1.7), x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d, y = Y(x, z), H = r.range(0.1, 0.42), R = H * r.range(0.4, 0.62), l = r.range(-0.06, 0.06);
      low.stem([[x, y - 0.05, z], [x + l, y + H * 0.6, z], [x + l * 1.4, y + H, z]], [H * 0.09, H * 0.07, H * 0.06], () => mix(h.cap, [0.7, 0.68, 0.62], 0.7), { n: 5, glow: () => 0.25 }); low.blob(x + l * 1.4, y + H * 0.93, z, R, h.cap, { glow: 0.95, sq: [1, 0.72, 1], n: 9, top: 0.56 });
    }
    for (const k of [...parts, low]) { const m = new THREE.Mesh(this.keep(k.build()), this.mat); m.castShadow = k !== low; m.receiveShadow = true; this.group.add(m); }
    // What it keeps, in the crook of a root on the open side.
    const f = new Sprig(); f.stem([[-1.7, 0.7, 0], [-1.1, 1.25, 0.1], [-0.45, 1.3, 0.05], [-0.05, 0.95, 0.02], [0, 0.3, 0]], [0.13, 0.1, 0.07, 0.05, 0.035], () => h.bark, { n: 6 }); f.blob(0, 0, 0, 0.3, h.heart, { glow: 3.2, sq: [0.86, 1.15, 0.86], n: 14 }); for (let i = 0; i < 6; i++) f.leaf([0, 0.3, 0], [Math.cos(i * 1.05), 0.4, Math.sin(i * 1.05)], 0.4, 0.17, 1.6, h.leaf, h.tip, { glow: 0.6, n: 4 });
    this.fruit = new THREE.Mesh(this.keep(f.build()), this.mat); this.fruit.position.set(3.15, this.heartY + 1.45, 0); this.fruit.visible = !c.has(site, 'heart'); this.group.add(this.fruit);
    this.motes = new Glints(70, c.world.pipe.depthUniforms, this.u.uTime); this.fx = new FxFollow(body.group); this.fx.add(this.motes.mesh); c.world.fx.add(this.fx); this.motes.mesh.position.copy(s.origin); this.motes.mesh.quaternion.copy(s.quat);
    for (const [x, z, k] of [[0, 0, 1.6], [16, 12, 1], [-15, 11, 1], [3, -19, 1]] as const) this.lamps.push({ pos: s.global(x, Y(x, z) + 3.4, z, V()), rgb: [h.tip[0] * k * 2.6, h.tip[1] * k * 2.6, h.tip[2] * k * 2.6], reach: 17 });
  }
  private keep(g: THREE.BufferGeometry) { this.trash.push(g); return g; }
  private sag(x: number, z: number) { return (x * x + z * z) / (2 * this.seat.level); }
  /** Light goes out from here. */
  private ring(x: number, z: number, k: number, t: number) { this.u.uRip.value[this.rip++ % RIPPLES]!.set(x, z, t, k); const d = Math.hypot(x, z), a = Math.atan2(z, x); this.c.audio.tinkle(this.seed + Math.floor(clamp(9 - d / 3.6, 0, 9)) + (Math.floor((a + Math.PI) * 1.6) % 3), 0.5 + 0.5 * k, clamp(x / 40, -0.6, 0.6)); }
  update(_dt: number, c: Ctx) {
    // Hardly worth the trouble by day.
    this.u.uGlow.value = lerp(1.9, 0.75, clamp(D.copy(this.site.dir).applyQuaternion(this.body.quat).dot(this.body.sunDir) * 3 + 0.4, 0, 1));
    const t = this.u.uTime.value = c.time % 36_000, s = this.seat, me = s.local(c.near, V()), d = Math.hypot(me.x, me.z);
    for (const l of this.lamps) if (!this.body.lamps.includes(l)) this.body.lamps.push(l);
    if (this.fruit.visible) this.fruit.scale.setScalar(1 + 0.05 * Math.sin(t * 2.2));
    if (d < 160) {
      this.motes.reset(); const h = this.hue;
      for (let i = 0; i < 64; i++) { const a = i * 2.4 + t * 0.02 * (1 + (i % 3)), q = 3 + 30 * Math.sqrt((i * 0.618) % 1), x = Math.cos(a) * q + Math.sin(t * 0.31 + i) * 1.4, z = Math.sin(a) * q + Math.cos(t * 0.27 + i * 2) * 1.4, y = 0.7 + ((i * 0.37) % 1) * 5 + Math.sin(t * 0.5 + i * 1.7) * 0.6, w = i % 5 ? h.tip : h.heart; this.motes.add(x, y + this.heartY * 0.5, z, 0.16, w[0] * 0.8, w[1] * 0.8, w[2] * 0.8, 1 + ((i * 0.13) % 1)); }
      this.motes.flush();
    }
    const w = c.walker;
    if (!w || !c.feet || c.room || d > 40) return;
    if (d < 26) c.found(this.site, 'Trees that answer when you walk');
    const down = this.air && w.grounded; this.air = !w.grounded;
    if (down) this.ring(me.x, me.z, 1.5, t); else if (w.grounded && this.last.distanceTo(me) > (w.speed > 6 ? 2.6 : 1.7)) { this.ring(me.x, me.z, w.speed > 6 ? 0.95 : 0.6, t); }
    else return;
    this.last.copy(me);
  }
  acts(_feet: V3): Act[] {
    if (!this.fruit.visible) return [];
    const p = this.fruit.position, c = this.c;
    return [{ key: 'heart', pos: this.seat.global(p.x, p.y - 1.4, p.z, V()), reach: 1.9, label: 'Take the lantern fruit', hold: 1.8, do: () => {
      this.fruit.visible = false; c.done(this.site, 'heart'); const T = this.site.tier, items = [{ id: 'lumen', n: 2 + T }, { id: 'berry', n: 6 }, { id: 'resin', n: 2 + T }, ...(T > 1 ? [{ id: 'voidglass', n: T - 1 }] : [])];
      c.say('Lantern fruit', c.pack.loot({ items, credits: 0, arm: null })); c.audio.discover(); c.touch.pop({ items }, this.seat.global(p.x, p.y, p.z, V()), D.copy(c.near).normalize().clone());
      // It minds, or it is pleased. Either way, everybody hears of it.
      for (let i = 0; i < 4; i++) this.u.uRip.value[this.rip++ % RIPPLES]!.set(0, 0, c.time + i * 0.45, 2.2);
    } }];
  }
  collide(p: V3, r: number) {
    const q = this.seat.local(p, V()); if (q.lengthSq() > 2000) return; let hit = false;
    for (const t of this.trunks) { const dx = q.x - t.x, dz = q.z - t.z, d = Math.hypot(dx, dz), w = t.r + r * 0.8; if (d < w && d > 1e-3 && q.y < this.seat.ground(t.x, t.z) + 5) { q.x = t.x + (dx / d) * w; q.z = t.z + (dz / d) * w; hit = true; } }
    const to = this.roots.shove(q.x, q.y, q.z, r); if (to) { q.x = to[0]; q.z = to[1]; hit = true; }
    if (hit) this.seat.global(q.x, q.y, q.z, p);
  }
  private roots!: Spans;
  floor(p: V3) { const q = this.seat.local(p, D); return this.roots.floor(q.x, q.y, q.z) + this.site.h; }
  blocked(p: V3) { const q = this.seat.local(p, D); return q.y < 9 && this.trunks.some((t) => Math.hypot(q.x - t.x, q.z - t.z) < t.r * 0.9); }
  dispose() {
    this.group.removeFromParent(); this.fx.removeFromParent(); this.motes.dispose(); this.mat.dispose(); for (const g of this.trash) g.dispose();
    this.body.cleared = this.body.cleared.filter((q) => q !== this.clear); for (const l of this.lamps) { const i = this.body.lamps.indexOf(l); if (i >= 0) this.body.lamps.splice(i, 1); }
  }
}
