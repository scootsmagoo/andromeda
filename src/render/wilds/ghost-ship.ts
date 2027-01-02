import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep } from '../../core/math';
import { spend } from '../../core/spare';
import { Fires, emberMesh } from '../breakerfx';
import { shadowMatrix } from '../depth';
import { Floating, Glints, type Kit } from '../stationkit';
import type { World } from '../world';
import { Form, P } from './ghost-form';
import { Rays, dustMesh, mistMesh, shieldMesh } from './ghost-fx';
import { BELL, BORE, BREACH, BREAK, DOORS, GATES, HEART, Moving, PYLONS, SPIRE, STERN, TRENCH, TURRETS, halves, solid, outline } from './ghost-plan';
import { hullSkin, phantomSkin, shadeSkin, skinUniforms } from './ghost-skin';
import { Yard, yardGap } from './ghost-yard';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), q0 = Q(), q1 = Q(), UP = V(0, 1, 0), TURN = new THREE.Euler();
export const GLOW = [0.2, 1, 0.52] as const, FLAME = [1, 0.4, 0.1] as const;
export interface Gun { yaw: number; pitch: number; /** Where it would like to point, her axes. */ want: V3; /** Seconds since it was blown off its seat, or -1. */ gone: number; fly: V3; spin: V3; seat: THREE.Quaternion }

/** The Long Patience, drawn, and the graveyard she lies in. Knows nothing about fighting: it is told what has happened. */
export class GhostShip {
  readonly quat = Q(); private inv = Q(); readonly moving = new Moving(); readonly yard: Yard;
  readonly guns: Gun[] = TURRETS.map((t) => ({ yaw: 0, pitch: 0.1, want: V(0, 0.3, -1), gone: -1, fly: V(), spin: V(), seat: Q().setFromUnitVectors(UP, V(...t.n)) }));
  readonly rays: Rays; readonly fires: Fires; readonly glints: Glints; readonly u; ready = false;
  /** Seconds each clamp and pylon has been off, or -1. */ readonly clamps = [-1, -1, -1, -1]; readonly pylons = PYLONS.map(() => -1);
  /** How far aft her lamps have come on, 0 to 1 and beyond; and how well they burn. */ lit = 0; life = 1;
  sweep = -9000; sweepK = 0; /** The heart: how hot, and how open its cage. */ heat = 0.6; open = 0; heartGone = false; shieldOn = 1; shieldHit = 0;
  /** Where the fire has got to in her barrel, and how fierce. */ readonly fire = V(); fireK = 0;
  capOpen = 0; blockOpen = 0; /** Lamps on the wrecks, 0 to 1: how far the answer has spread. */ answer = 0; /** The crew's lamps in the hall. */ crew = 0;
  inside = 0; dead = false; /** How hard her bell is swinging, 0 to 1. */ toll = 0; /** Lamps with something to say, filled every frame. */ readonly signals: { p: V3; k: number }[] = [];
  private group: Floating; private fx: Floating; private form: Form | null; private work: Generator<void, void> | null; private meshes: Record<'main' | 'fine' | 'inner' | 'phantom', THREE.Mesh> | null = null; private heart: THREE.Mesh; private mist; private dust; private shield; private time = { value: 0 }; private ember = { value: new THREE.Color(0.16, 1, 0.45) }; private heatU = { value: 0.6 }; private alpha = { value: 1 }; private glow = { value: new THREE.Color(0, 0, 0) };
  private trash: { dispose(): void }[] = []; private shade: THREE.WebGLRenderTarget | null = null; private shadeMat; private shadeAge = 9; private shadeKey = -1; readonly sun = V(); private frame = -1; private off = V(); private fore = { p: V(), q: Q() }; private aft = { p: V(), q: Q() }; private edges: V3[] = []; private crews: V3[] = []; private was = V(); private ringT = 0;

  constructor(private world: World, readonly pos: V3, seed: number) {
    // Upright as the player is, more or less, and lying so that the star rakes along her starboard side.
    const s = this.sun.copy(pos).negate().normalize(); this.quat.setFromEuler(TURN.set(0, Math.atan2(s.x, s.z) - 2.15, 0)).multiply(q0.setFromAxisAngle(V(0, 0, 1), -0.42)); this.inv.copy(this.quat).invert(); s.applyQuaternion(this.inv);
    this.u = skinUniforms(world.tex.detail); this.time = this.u.uTime as { value: number }; const deep = world.pipe.depthUniforms, least = world.least;
    this.yard = new Yard(world, this.u, seed); this.form = new Form(world.quality === 'low' ? 0.8 : 1); this.group = new Floating(world, pos); this.fx = new Floating(world, pos); this.group.quaternion.copy(this.quat); this.fx.quaternion.copy(this.quat);
    this.rays = new Rays(96, deep, this.time); this.fires = new Fires(84, deep, this.time, { value: new THREE.Color(1, 0.62, 0.3) }); this.glints = new Glints(900, deep, this.time);
    this.heart = emberMesh(HEART.r, { uTime: this.time, uEmber: this.ember, uHeat: this.heatU }); this.heart.position.set(HEART.x, HEART.y, HEART.z); this.group.add(this.heart);
    this.mist = mistMesh(deep, world.tex.detail, this.time, this.u.uSweep!, least ? 9 : world.quality === 'low' ? 15 : 26, this.sun, this.glow); this.dust = dustMesh(deep, least ? 150 : 420); this.shield = shieldMesh(deep, this.time, BREACH.rz + 40, BREACH.ry + 40);
    this.shield.mesh.position.set(BREACH.x + 4, BREACH.y, BREACH.z); this.shield.mesh.rotation.y = Math.PI / 2; this.fires.mesh.renderOrder = 2; this.rays.mesh.renderOrder = 3; this.glints.mesh.renderOrder = 1;
    this.fx.add(this.mist, this.dust.mesh, this.glints.mesh, this.fires.mesh, this.rays.mesh, this.shield.mesh); this.shadeMat = shadeSkin(this.u);
    for (const m of [this.mist, this.dust.mesh, this.fires.mesh, this.rays.mesh, this.shield.mesh, this.heart]) this.trash.push(m.geometry, m.material as THREE.Material); this.trash.push(this.glints, this.shadeMat);
    world.scene.add(this.group); world.fx.add(this.fx); this.work = this.raise();
  }
  private *raise(): Generator<void, void> {
    const f = this.form!; yield* f.build(); const mat = hullSkin(this.world.lit, this.u), ph = phantomSkin(this.world.pipe.depthUniforms, this.u, { uAlpha: this.alpha }, 'ship'); this.trash.push(mat, ph);
    const mesh = (k: Kit, m: THREE.Material) => { const g = k.build(); g.setAttribute('aN4', g.getAttribute('normal')); const o = new THREE.Mesh(g, m); o.frustumCulled = false; if (m === mat) o.onBeforeRender = this.sync; this.trash.push(g); return o; };
    const main = mesh(f.main, mat); yield; const fine = mesh(f.fine, mat); yield; const inner = mesh(f.inner, mat); yield; const phantom = mesh(f.phantom, ph); phantom.renderOrder = 0; this.meshes = { main, fine, inner, phantom }; this.edges = f.edge.map((p) => V(...p)); this.crews = f.crew.map((p) => V(...p)); this.form = null;
    this.group.add(main, fine, inner); this.fx.add(phantom); yield; yield* this.yard.build(this.group);
    const S = this.world.quality === 'low' ? 1 : 2; this.shade = new THREE.WebGLRenderTarget(512 * S, 2048 * S, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.shade.depthTexture = new THREE.DepthTexture(512 * S, 2048 * S, THREE.FloatType); this.shade.depthTexture.minFilter = this.shade.depthTexture.magFilter = THREE.NearestFilter; (this.u.uShadowPx!.value as THREE.Vector2).set(1 / (512 * S), 1 / (2048 * S)); this.trash.push(this.shade);
    this.ready = true;
  }
  /** Lights in the eye's own axes, brought up to date by whichever part is drawn first. */
  private sync = (r: THREE.WebGLRenderer, _s: THREE.Scene, cam: THREE.Camera) => {
    if (this.frame === r.info.render.frame && r.info.render.frame) return; this.frame = r.info.render.frame;
    const put = (v: THREE.Vector4, p: V3, reach: number) => { a.copy(p).applyMatrix4(this.group.matrixWorld).applyMatrix4(cam.matrixWorldInverse); v.set(a.x, a.y, a.z, reach); };
    put(this.u.uCoreV!.value as THREE.Vector4, this.dead ? this.settle(c.set(BELL.x + 36, BELL.y - 50, BELL.z - 30), c) : this.heart.position, this.dead ? 90 : 170); put(this.u.uFireV!.value as THREE.Vector4, this.fire, 210);
  };
  toWorld(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }
  toLocal(p: V3, out: V3) { return out.copy(p).sub(this.pos).applyQuaternion(this.inv); }
  dirWorld(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.quat); }
  dirLocal(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.inv); }
  /** From where a thing was built to where it has got to, now that she is in two halves. */
  settle(p: V3, out: V3) { const h = p.z < BREAK ? this.fore : this.aft; return out.copy(p).applyQuaternion(h.q).add(h.p); }
  /** Metres to anything solid, from a point in her axes. */
  gap(p: V3) { return Math.min(solid(p, this.moving), yardGap(this.yard.hulks, p)); }
  /** How much of a thing that only the green light shows is there just now, 0 to 1. */
  shown(z: number) { const s = this.sweep - z; return (s > 0 ? Math.exp(-s / 3700) : Math.exp(s / 140)) * this.sweepK; }
  muzzle(i: number, out: V3, barrel = 1) { const g = this.guns[i]!, t = TURRETS[i]!; q0.copy(g.seat).multiply(q1.setFromAxisAngle(UP, g.yaw)); out.set((barrel - 1) * 26, 0, -172).applyQuaternion(q1.setFromEuler(TURN.set(g.pitch, 0, 0))).add(b.set(0, 28, -46)).applyQuaternion(q0); out.x += t.x; out.y += t.y; out.z += t.z; return this.settle(out, out); }
  /** Whether it is pointing more or less where it wants to. */
  trained(i: number) { const g = this.guns[i]!; q0.copy(g.seat).multiply(q1.setFromAxisAngle(UP, g.yaw)).multiply(q1.setFromEuler(TURN.set(g.pitch, 0, 0))); return a.set(0, 0, -1).applyQuaternion(q0).dot(b.copy(g.want).normalize()) > 0.985; }
  blowGun(i: number) { const g = this.guns[i]!, t = TURRETS[i]!; g.gone = 0; g.fly.set(...t.n).multiplyScalar(58).add(V(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).multiplyScalar(46)); g.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); this.moving.guns[i]!.off = true; }

  update(dt: number, time: number, cam: V3, vel: V3) {
    this.time.value = time % 3600; if (this.work && spend(this.world.quality === 'low' ? 5 : 7, () => !!this.work!.next().done)) this.work = null;
    const near = this.toLocal(cam, this.off), far = near.length(), u = this.u, m = this.moving; m.time(time);
    halves(m.broken, this.fore, this.aft); this.pose(dt); if (!this.ready) return;
    (u.uLit!.value as number) = this.lit * 9900 - 100; u.uLife!.value = this.life; (u.uSweep!.value as V3).set(this.sweep, this.sweepK, 3700);
    const within = Math.abs(near.x) < 440 && near.y < 340 && near.y > -470 && Math.abs(near.z) < 4600 ? smoothstep(-6, -40, -solidAbove(near)) : 0; this.inside += (within - this.inside) * damp(5, dt || 1); u.uHead!.value = this.inside * 9;
    this.heatU.value = this.heat; const beat = 0.75 + 0.25 * Math.sin(time * 2.6); (u.uCoreE!.value as THREE.Color).setRGB(0.18, 1, 0.5).multiplyScalar(this.heartGone ? 0 : 5 * this.heat * beat); if (this.dead) (u.uCoreE!.value as THREE.Color).setRGB(1, 0.62, 0.28).multiplyScalar(6); this.toll = Math.max(0, this.toll - dt * 0.07); (u.uFireE!.value as THREE.Color).setRGB(1, 0.42, 0.12).multiplyScalar(this.fireK * (24 + 9 * Math.sin(time * 31))); this.heart.visible = !this.heartGone; this.glow.value.setRGB(0.05, 0.022, 0.006).multiplyScalar(m.broken > 0 && !this.dead ? 1 : 0);
    const M = this.meshes!; M.fine.visible = far < 9000; M.inner.visible = Math.hypot(near.x, near.y) < 5200 && far < 9500; M.phantom.visible = this.sweepK > 0.01 && far < 60e3; this.mist.visible = this.inside < 0.9; this.mist.material.uniforms.uGlow!.value.copy(this.glow.value);
    this.shield.mesh.visible = this.shieldOn > 0.01 && this.inside < 0.5; this.shield.u.uOn.value = this.shieldOn; this.shieldHit *= Math.exp(-dt * 4); this.shield.u.uHit.value = this.shieldHit;
    const D = this.dust; D.mesh.position.copy(near); D.u.uOff.value.set((near.x / D.L) % 1, (near.y / D.L) % 1, (near.z / D.L) % 1); this.dirLocal(vel, D.u.uGo.value).multiplyScalar(-0.022).clampLength(0, 40); D.u.uDust.value = this.inside > 0.5 ? 0.7 : 1; D.mesh.visible = far < 34e3;
    if (far < 90e3) this.cast(dt); this.lamps(time, far); this.rays.flush(); this.fires.update(dt); this.group.visible = this.fx.visible = far < 900e3;
  }
  /** Every part that moves by itself. */
  private pose(dt: number) {
    const PP = this.u.uPP!.value as THREE.Vector4[], PQ = this.u.uPQ!.value as THREE.Vector4[], m = this.moving; const put = (i: number, p: V3, q: THREE.Quaternion, z: number) => { const h = z < BREAK ? this.fore : this.aft; if (i > 1) { p.applyQuaternion(h.q).add(h.p); q.premultiply(h.q); } PP[i]!.set(p.x, p.y, p.z, 0); PQ[i]!.set(q.x, q.y, q.z, q.w); };
    put(P.fore, this.fore.p, this.fore.q, -1e4); put(P.aft, this.aft.p, this.aft.q, 1e4);
    this.guns.forEach((g, i) => {
      const t = TURRETS[i]!; if (g.gone >= 0) g.gone += dt; else { a.copy(g.want).applyQuaternion(q0.copy(g.seat).invert()).normalize(); const y = Math.atan2(-a.x, -a.z), e = clamp(Math.asin(clamp(a.y, -1, 1)), -0.12, 1.45); let d = (((y - g.yaw) % TAU) + TAU * 1.5) % TAU - Math.PI; d = clamp(d, -0.62 * dt, 0.62 * dt); g.yaw += d; g.pitch += clamp(e - g.pitch, -0.5 * dt, 0.5 * dt); }
      const k = Math.max(0, g.gone), house = q0.copy(g.seat).multiply(q1.setFromAxisAngle(UP, g.yaw)).clone(), tum = q1.setFromAxisAngle(g.spin, k * 0.9);
      // Blown off its seat, the house goes one way and the barrels another.
      a.set(t.x, t.y, t.z).addScaledVector(g.fly, k); put(P.yaw + i, a, b0.copy(tum).multiply(house), t.z);
      c.set(0, 28, -46).applyQuaternion(house); a.set(t.x, t.y, t.z).add(c).addScaledVector(g.fly, k * 1.35).addScaledVector(c, k * 0.5); put(P.gun + i, a, b0.setFromAxisAngle(g.spin, -k * 1.4).multiply(house).multiply(q1.setFromEuler(TURN.set(g.pitch, 0, 0))), t.z);
    });
    PYLONS.forEach((p, i) => { const k = this.pylons[i]!; if (k >= 0) this.pylons[i] = k + dt; const t = Math.max(0, k); put(P.pylon + i, a.set(p.x, TRENCH.floor - Math.min(60, t * 30), p.z), b0.setFromAxisAngle(b.set(0, 0, 1), (p.x > 0 ? 1 : -1) * Math.min(1.25, t * t * 1.6)), p.z); });
    DOORS.forEach((d, i) => { for (const s of [0, 1]) { const l = m.leaves[i * 2 + s]!; put(P.leaf + i * 2 + s, a.set(l.x, l.y, l.z), b0.identity(), d.z); } });
    this.capOpen = clamp(this.capOpen, 0, 1); for (const s of [0, 1]) put(P.cap + s, a.set(0, BORE.y + (s ? 1 : -1) * 104 * this.capOpen, -4420), b0.setFromAxisAngle(b.set(1, 0, 0), Math.PI / 2), -4420);
    m.cap.off = this.capOpen > 0.9; put(P.block, a.set(0, BORE.y + 205 * this.blockOpen, 3015), b0.setFromAxisAngle(b.set(1, 0, 0), Math.PI / 2), 3015); m.block.off = this.blockOpen > 0.7;
    put(P.bell, a.set(BELL.x, BELL.y, BELL.z), b0.setFromAxisAngle(b.set(0, 0, 1), 0.75 * this.toll * Math.sin(this.time.value * 2.7)), BELL.z);
    this.ringT += dt * (0.35 + this.heat * 0.4); for (let i = 0; i < 3; i++) put(P.ring + i, a.set(HEART.x, HEART.y, HEART.z), b0.setFromEuler(TURN.set(this.ringT * [0.7, -0.45, 0.3][i]! + i, this.ringT * [0.2, 0.5, -0.8][i]!, i * 1.1 + this.open * 1.5 * i)), 1e4);
    for (let i = 0; i < 4; i++) { const w = (i / 4) * TAU + 0.78, k = this.clamps[i]!; if (k >= 0) this.clamps[i] = k + dt; const o = Math.max(0, k), R = 214 + 46 * Math.min(1, o); put(P.clamp + i, a.set(HEART.x + Math.cos(w) * R, HEART.y - Math.min(220, o * o * 26), HEART.z + Math.sin(w) * R), b0.setFromAxisAngle(UP, -w - Math.PI / 2).multiply(q1.setFromAxisAngle(b.set(1, 0, 0), Math.min(1.4, o * 1.1))), 1e4); }
  }
  /** Running lights, signal lamps, the crew. */
  private lamps(time: number, far: number) {
    const G = this.glints; G.reset(); const lit = this.lit * 9900 - 100, on = this.life > 0.05;
    if (on) for (let i = 0; i < this.edges.length; i++) { const e = this.edges[i]!; if (lit < e.z + 4500 || (i * 7) % 10 / 10 > this.life) continue; this.settle(e, a); const w = i % 9 === 0; G.add(a.x, a.y, a.z, w ? 26 : 13, w ? 7 : 1.4, w ? 0.5 : 6, w ? 0.3 : 3, w ? 0.1 + ((i * 0.37) % 0.8) : i % 4 ? 0 : 2 + ((e.z + 4500) / 1700) % 1); }
    // Asleep, she still has an anchor watch: one lamp in a dozen, and a red one at each end of her.
    if (this.life > 0.5 && this.lit < 0.02 && !this.dead) {
      const near = clamp(far / 9000, 0.25, 1.2); for (let i = 5; i < this.edges.length; i += 23) { const e = this.settle(this.edges[i]!, a), k = 0.6 + 0.4 * Math.sin(time * 0.7 + i); G.add(e.x, e.y, e.z, 95 * near, (i % 3 ? 1.3 : 5) * k, (i % 3 ? 5.5 : 3.1) * k, (i % 3 ? 3 : 1.2) * k); }
      for (const [x, y, z] of WATCH) G.add(x, y, z, 210 * near, 9, 0.9, 0.45, 0.5); G.add(0, 560, 3180, 120 * near, 6, 4, 1.7);
    }
    if (this.sweepK > 0.02) for (const b of SPIRE.slice(3, 6)) { const k = this.shown(b.z); G.add(b.x, b.y + b.hy, b.z, 40, 2 * k, 9 * k, 4.5 * k, 1.3); }
    if (this.crew > 0.01) for (let i = 0; i < this.crews.length; i++) { const p = this.crews[i]!, k = clamp(this.crew * 1.3 - ((p.z - 1700) / 1900) * 1.0, 0, 1); if (k <= 0) continue; this.settle(p, a); a.y += Math.sin(time * 0.8 + i) * 0.4; const f = k * (0.8 + 0.2 * Math.sin(time * 5 + i * 3)); G.add(a.x, a.y, a.z, 5, 1.5 * f, 7 * f, 3.6 * f); }
    // Once she has gone, or been relieved, the others say so to one another across the dark.
    for (let i = 0; i < this.yard.hulks.length; i++) { const h = this.yard.hulks[i]!, k = clamp(this.answer * 26000 - h.p.length(), 0, 1); if (k > 0) G.add(h.p.x, h.p.y + h.r * 1.1, h.p.z, 90, 2.4, 11, 5.5, 1 + (h.p.length() / 9000) % 1); else if (far < 40e3 && i > 2) G.add(h.p.x, h.p.y + h.r, h.p.z, clamp(far * 0.006, 22, 80), 0.7, 3.4, 1.8, 0.05 + ((i * 0.171) % 0.9)); }
    for (const s of this.signals) { const r = clamp(s.p.distanceTo(this.off) * 0.09, 14, 900); G.add(s.p.x, s.p.y, s.p.z, Math.min(150, r * 0.5), 9 * s.k, 15 * s.k, 12 * s.k); G.add(s.p.x, s.p.y, s.p.z, r, 0.5 * s.k, 1.5 * s.k, 1 * s.k); }
    G.flush();
  }
  /** Her shadow on herself. She does not turn, so it is drawn once, and again only while she is coming apart. */
  private cast(dt: number) {
    this.shadeAge += dt; const key = Math.round(this.moving.broken * 500) + (this.guns.filter((g) => g.gone > 3).length * 1000); if (!this.shade || key === this.shadeKey || this.shadeAge < 0.12) return; this.shadeKey = key; this.shadeAge = 0;
    const r = this.world.renderer, cam = new THREE.OrthographicCamera(-1400, 1400, 5700, -5700, 0, 13000), sc = new THREE.Scene(); cam.position.copy(this.sun).multiplyScalar(6500); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0); cam.position.y += 120; cam.updateMatrixWorld();
    for (const g of [this.meshes!.main.geometry]) { const o = new THREE.Mesh(g, this.shadeMat); o.frustumCulled = false; sc.add(o); } const old = r.getRenderTarget(); r.setRenderTarget(this.shade); if (!this.world.pipe.warm.fit(this.shadeMat, () => r.compile(sc, cam))) { r.setRenderTarget(old); this.shadeKey = -1; return; } r.clear(); r.render(sc, cam); r.setRenderTarget(old); this.u.uShadow!.value = this.shade.depthTexture; shadowMatrix(r, cam, this.u.uShadowM!.value as THREE.Matrix4); this.u.uShadowOn!.value = 1;
  }
  /** Shutters in the barrel that are ahead of the player, for whoever wants to point at them. */
  static readonly gates = GATES.length; static readonly end = STERN;
  dispose() { this.world.scene.remove(this.group); this.world.fx.remove(this.fx); this.yard.dispose(); for (const t of this.trash) t.dispose(); this.shade?.depthTexture?.dispose(); this.work = null; this.meshes = null; void this.was; }
}
const b0 = Q(), WATCH = [[0, 250, -4480], [0, 745, 3470], [0, 330, 4480]] as const;
/** How far under the skin a point is: metres, less than nothing outside. */
const solidAbove = (p: V3) => { const o = -outline(p.x, p.y, clamp(p.z, -4500, 4500)); return Math.abs(p.x) < TRENCH.x + 4 && p.y > TRENCH.floor - 4 && p.z > TRENCH.z0 && p.z < TRENCH.z1 ? 0 : o; };
