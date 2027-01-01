import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { spend } from '../../core/spare';
import { BUMPERS, DECK, FLIPPERS, HOLE, R, SCOOP, SPINNERS, WAIT, type P2 } from '../../game/wilds/pinball/plan';
import { HUE, LAMPS, type Lamps } from '../../game/wilds/pinball/lamps';
import type { Ball, Sim } from '../../game/wilds/pinball/sim';
import { Floating, Glints, Signs, hullMaterial, hullUniforms, livery, type Kit } from '../stationkit';
import type { World } from '../world';
import { paintBack, paintField } from './pinball-art';
import { DROP_AT, GEM_AT, GOLD_AT, bulbs, cabinet, clear, fixtures, floorGeo, movers, sides } from './pinball-build';
import { Glow, Inserts, PANEL, Spheres, clearMat, floorMat, holeMat, panelMat, pinUniforms, solidMat } from './pinball-look';
import { Owner } from './pinball-owner';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), q0 = new THREE.Quaternion();
/** Hangs in space the way round it was told to, and tells the shaders where the eye is, whoever moved it last. */
class Hung extends Floating {
  constructor(private world: World, private mid: V3, private u: ReturnType<typeof pinUniforms>) { super(world, mid); }
  override updateMatrixWorld(force?: boolean) { this.position.copy(this.mid).sub(this.world.camPos); this.updateMatrix(); this.u.uTable.value.copy(this.matrix).invert(); this.u.uEye.value.set(0, 0, 0).applyMatrix4(this.u.uTable.value); super.updateMatrixWorld(force); }
}
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dur: number; s: number; c: Rgb }

/** The Big Table as it looks. Tell it what the sim, the lamps and the display are doing, once a frame. */
export class TableView {
  ready = false; readonly u = pinUniforms(); readonly quat = new THREE.Quaternion(); readonly group: Hung; private fx: Hung; private work: Generator<void>; private bin: { dispose(): void }[] = [];
  readonly owner: Owner; private hull; private inserts!: Inserts; private glow: Glow; private spheres!: Spheres; private glints!: Glints; private flippers: THREE.Mesh[] = []; private drops: THREE.Mesh[] = []; private spinners: THREE.Mesh[] = []; private rings: THREE.Mesh[] = []; private plunger!: THREE.Mesh; private hole!: THREE.Mesh; private thin: boolean;
  /** Bumped into: how far down each ring is, how fast each spinner goes, how far each target is down. */ readonly bump = [0, 0, 0]; readonly whirl = [0, 0]; private turned = [0, 0]; private low = [0, 0, 0, 0]; private sparks: Spark[] = []; private flashes: { x: number; y: number; z: number; t: number }[] = [];
  /** How far back the plunger is, 0 to 1. */ pull = 0; /** Whose ball the eye is in. */ inside: Ball | null = null; /** What other silver there is: the bubble being blown. */ extra: { p: V3; r: number; solid: number }[] = []; crowd = 0.3;
  constructor(private world: World, readonly at: V3) {
    this.group = new Hung(world, at, this.u); this.fx = new Hung(world, at, this.u); this.group.visible = this.fx.visible = false; world.scene.add(this.group); world.fx.add(this.fx); this.glow = new Glow(this.u.uGlow.value); this.thin = world.tier === 'least' || world.tier === 'low'; this.owner = new Owner(world.pipe.depthUniforms); this.hull = hullUniforms(world.tex.detail, { ...livery(null), light: [1, 0.72, 0.36], patch: 0.04 }, null); this.work = this.build();
  }
  private keep<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  private *build(): Generator<void> {
    const u = this.u, solid = this.keep(solidMat(u)), see = this.keep(clearMat(u)), add = (k: Kit, m: THREE.Material, order = 0) => { const q = new THREE.Mesh(this.keep(k.build()), m); q.renderOrder = order; this.group.add(q); return q; };
    const signs = this.keep(new Signs(1024, 256)); this.hull.uSign!.value = signs.tex; const cab = yield* cabinet(signs); add(cab, this.keep(hullMaterial(this.world.lit, this.hull, 'station'))); yield; add(yield* fixtures(), solid); yield; add(bulbs(), solid); add(sides(), solid); add(clear(), see, 3); yield;
    this.group.add(new THREE.Mesh(this.keep(floorGeo()), this.keep(floorMat(u)))); const pane = this.keep(new THREE.PlaneGeometry(PANEL.x1 - PANEL.x0, PANEL.y1 - PANEL.d0)); pane.translate((PANEL.x0 + PANEL.x1) / 2, (PANEL.y1 + PANEL.d0) / 2, PANEL.z); for (const n of ['aCol', 'aL']) pane.setAttribute(n, new THREE.BufferAttribute(new Uint8Array(16), 4, true)); this.group.add(new THREE.Mesh(pane, this.keep(panelMat(u))));
    { const g = this.keep(new THREE.CylinderGeometry(HOLE, HOLE, 24000, 36, 1, true)); g.translate(SCOOP[0], -12000, SCOOP[1]); const n = g.getAttribute('position').count; for (const s of ['aCol', 'aL']) g.setAttribute(s, new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); this.hole = new THREE.Mesh(g, this.keep(holeMat(u))); this.group.add(this.hole); } yield;
    this.flippers = FLIPPERS.map((f, i) => { const m = add(movers.flipper(i), solid); m.position.set(f.at[0], f.lvl * DECK, f.at[1]); return m; }); const put = (l: readonly [P2, P2][], col: Rgb, face: Rgb, y = 0) => l.map(([p, q]) => { const m = add(movers.target(p, q, col, face), solid); m.position.set((p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2); m.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]); return m; });
    this.drops = put(DROP_AT, [0.85, 0.76, 0.55], [0.9, 0.16, 0.05]); put(GOLD_AT, [0.9, 0.55, 0.1], [1, 0.8, 0.3]); (['cyan', 'pink', 'green'] as const).forEach((h, i) => put([GEM_AT[i]!], [0.7, 0.75, 0.85], [...HUE[h]], DECK)); yield;
    { const g = this.keep(movers.spinner().build()); this.spinners = SPINNERS.map(([x, z]) => { const m = new THREE.Mesh(g, solid); m.position.set(x, 265, z); this.group.add(m); return m; }); const h = this.keep(movers.ring().build()); this.rings = BUMPERS.map(([x, z]) => { const m = new THREE.Mesh(h, solid); m.position.set(x, 390, z); this.group.add(m); return m; }); this.plunger = add(movers.plunger(), solid); }
    this.inserts = new Inserts(u); this.keep(this.inserts.mesh.geometry); this.keep(this.inserts.mesh.material); this.group.add(this.inserts.mesh); this.spheres = new Spheres(u, this.thin ? 40 : 72); this.keep(this.spheres.mesh.geometry); this.keep(this.spheres.mesh.material); this.group.add(this.spheres.mesh);
    this.glints = this.keep(new Glints(420, this.world.pipe.depthUniforms, u.uTime)); this.glints.mesh.frustumCulled = false; this.fx.add(this.glints.mesh, this.owner.mesh); this.keep(this.owner); yield;
    const paint = (c: HTMLCanvasElement) => { const t = this.keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.NoColorSpace; t.anisotropy = this.thin ? 4 : 12; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
    const back = yield* paintBack(this.thin ? 1024 : 1600); this.old = [u.uArt.value, u.uBack.value]; const r = this.world.renderer, b1 = paint(back); r.initTexture(b1); u.uBack.value = b1; yield; const a1 = paint(yield* paintField(this.thin ? 1024 : 1792)); yield; r.initTexture(a1); u.uArt.value = a1;
  }
  private old: THREE.Texture[] = [];
  /** Which way up the whole thing hangs. */
  turn(q: THREE.Quaternion) { this.quat.copy(q); this.group.quaternion.copy(q); this.fx.quaternion.copy(q); }
  toWorld(x: number, y: number, z: number, out: V3) { return out.set(x, y, z).applyQuaternion(this.quat).add(this.at); }
  toLocal(p: V3, out: V3) { return out.copy(p).sub(this.at).applyQuaternion(q0.copy(this.quat).invert()); }
  burst(x: number, y: number, z: number, n: number, c: Rgb, v = 2200, s = 46) { for (let i = 0; i < n && this.sparks.length < 170; i++) { const an = Math.random() * 6.283, k = v * (0.3 + 0.7 * Math.random()); this.sparks.push({ x, y, z, vx: Math.cos(an) * k, vy: 500 + Math.random() * 2300, vz: Math.sin(an) * k, t: 0, dur: 0.35 + Math.random() * 0.5, s: s * (0.6 + Math.random()), c }); } }
  dots(px: Uint8Array, c: Rgb) { const t = this.u.uDots.value; (t.image.data as Uint8Array).set(px); t.needsUpdate = true; this.u.uDotC.value.set(c[0], c[1], c[2]); }

  update(dt: number, time: number, sim: Sim, lamps: Lamps, css: (who: number) => Rgb) {
    if (!this.ready) { if (!spend(6, () => !!this.work.next().done)) return; this.ready = true; this.group.visible = this.fx.visible = true; }
    const u = this.u, w = this.world; u.uTime.value = this.hull.uTime!.value = time % 3600; u.uSunL.value.copy(this.at).normalize().negate().applyQuaternion(q0.copy(this.quat).invert()); const e = w.lit.uSunE.value; u.uSunE.value.set(e.r, e.g, e.b); { const h = HUE[lamps.wash]; u.uWash.value.lerp(a.set(h[0], h[1], h[2]), Math.min(1, dt * 4)); } u.uPower.value += ((lamps.general < 0.1 ? 0.2 : 0.35 + 0.65 * lamps.general) - u.uPower.value) * Math.min(1, dt * 8); u.uOwner.value = this.owner.here;
    this.hole.visible = u.uEye.value.y > -9000 || this.inside !== null; sim.flippers.forEach((f, i) => { this.flippers[i]!.rotation.y = -f.a; }); const E = 1 - Math.exp(-dt * 18);
    for (let i = 0; i < 4; i++) { this.low[i] = this.low[i]! + ((sim.down[i] ? 1 : 0) - this.low[i]!) * E; this.drops[i]!.position.y = -345 * this.low[i]!; this.drops[i]!.visible = this.low[i]! < 0.985; }
    for (let i = 0; i < 3; i++) { this.bump[i] = Math.max(0, this.bump[i]! - dt * 6); this.rings[i]!.position.y = 372 - 190 * Math.sin(Math.min(1, this.bump[i]!) * Math.PI) ** 2; } for (let i = 0; i < 2; i++) { this.whirl[i] = this.whirl[i]! * Math.exp(-dt * 1.3); if (this.whirl[i]! < 0.4) { this.turned[i] = this.turned[i]! % Math.PI; this.turned[i] = this.turned[i]! * Math.exp(-dt * 5); } this.turned[i] = this.turned[i]! + this.whirl[i]! * dt; this.spinners[i]!.rotation.x = this.turned[i]!; }
    this.plunger.position.set(WAIT[0], 190, WAIT[1] + R + 20 + this.pull * 420);
    this.inserts.update(lamps.on); const lit = sim.balls.filter((o) => !o.held).map((o) => { const c = css(o.who); return { x: o.x, z: o.z, r: c[0] * 0.32, g: c[1] * 0.32, b: c[2] * 0.32 }; }); for (const s of this.sparks) if (s.t < 0.12) lit.push({ x: s.x, z: s.z, r: s.c[0] * 0.05, g: s.c[1] * 0.05, b: s.c[2] * 0.05 }); this.glow.update(lamps.on, lit);
    this.spheres.update(sim.balls, css, R, this.inside); for (const x of this.extra) { if (this.spheres.n >= 6) break; this.toLocal(x.p, b); this.spheres.put(this.spheres.n++, b.x, b.y, b.z, x.r, [1, 1, 1], undefined, x.solid); } this.spheres.flush();
    this.shine(dt, sim, lamps, css);
  }
  private shine(dt: number, sim: Sim, lamps: Lamps, css: (who: number) => Rgb) {
    const G = this.glints, on = lamps.on; G.reset();
    // From a long way off: a blaze where the machine is, and two searchlights going round on top of it.
    const E = this.u.uEye.value, far = E.length(), k0 = Math.min(1, Math.max(0, (far - 14e3) / 30e3)); if (k0 > 0) { const t = this.u.uTime.value, s = Math.max(5200, far * 0.05), z = 0.85 + 0.15 * Math.sin(t * 5); G.add(275, 4400, -6300, s * 1.5, 0.75 * k0 * z, 0.16 * k0, 0.7 * k0 * z); G.add(275, 600, 0, s, 0.7 * k0, 0.3 * k0 * z, 0.08 * k0); for (const i of [0, 1]) { const q = t * 0.55 + i * 2.6, b = i ? [0.3, 0.75, 1] : [1, 0.6, 0.25]; G.add(275, 8300, -7050, 1500, b[0]! * k0 * 0.5, b[1]! * k0 * 0.5, b[2]! * k0 * 0.5, 0, Math.sin(q) * 0.55, 1, Math.cos(q * 0.8) * 0.4, 42e3); } }
    for (let i = 0; i < LAMPS.length; i++) { const l = LAMPS[i]!, v = on[i * 4]!; if (v < 0.25 || l.id.startsWith('rail') || l.id === 'apron') continue; const big = l.id.startsWith('bump'), k = big ? 0.35 * v : 0.16 * v; G.add(l.x, l.y + (big ? 660 : 40), l.z, big ? 1300 : 260 + l.l * 2.2, on[i * 4 + 1]! * k, on[i * 4 + 2]! * k, on[i * 4 + 3]! * k); }
    for (const o of sim.balls) { if (o.held || o === this.inside) continue; const c = css(o.who), v = Math.hypot(o.vx, o.vz); G.add(o.x, o.y + R, o.z, 700, c[0] * 0.10, c[1] * 0.10, c[2] * 0.10); if (v > 1500) { const k = Math.min(1, (v - 1500) / 7000); G.add(o.x, o.y + R, o.z, R * 0.9, c[0] * k * 1.1, c[1] * k * 1.1, c[2] * k * 1.1, 0, -o.vx, 0, -o.vz, v * 0.17 + 250); } }
    for (const s of this.sparks) { s.t += dt; s.vy -= 5200 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < 10) { s.y = 10; s.vy = Math.abs(s.vy) * 0.4; } const k = Math.max(0, 1 - s.t / s.dur); G.add(s.x, s.y, s.z, s.s * 3, s.c[0] * k * 1.6, s.c[1] * k * 1.6, s.c[2] * k * 1.6); } if (this.sparks.some((s) => s.t > s.dur)) this.sparks = this.sparks.filter((s) => s.t <= s.dur);
    // People along the rails, taking pictures.
    if (Math.random() < dt * (3 + 60 * this.crowd)) { const s = Math.random() < 0.5; this.flashes.push({ x: s ? -2890 : 3440, y: 340, z: -5800 + Math.random() * 11400, t: 0 }); } this.crowd = Math.max(0.05, this.crowd - dt * 0.25); for (const f of this.flashes) { f.t += dt; const k = Math.max(0, 1 - f.t / 0.16); G.add(f.x, f.y, f.z, 320, 2.2 * k, 2.4 * k, 2.8 * k); } if (this.flashes[0] && this.flashes[0].t > 0.16) this.flashes.shift(); G.flush();
  }
  dispose() { this.world.scene.remove(this.group); this.world.fx.remove(this.fx); for (const x of this.bin) x.dispose(); if (!this.ready) this.owner.dispose(); this.u.uDots.value.dispose(); this.u.uGlow.value.dispose(); for (const t of this.old) t.dispose(); this.u.uArt.value.dispose(); this.u.uBack.value.dispose(); }
}
