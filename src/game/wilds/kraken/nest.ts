import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Floating } from '../../../render/stationkit';
import { Beast, CROWN, EGG, Egg, socket } from '../../../render/wilds/kraken-head';
import { Lights, Murk } from '../../../render/wilds/kraken-murk';
import { Arms, belong, gloomUniforms } from '../../../render/wilds/kraken-skin';
import { Wrecks } from '../../../render/wilds/kraken-wrecks';
import { patchLit } from '../../../render/lit';
import type { WildCtx } from '../kit';
import { ALONG, Arm, JOINTS } from './arm';
import { NODES, Plan, STRANDS, SIZE, Solids, spoke, type Lie, type Wreck } from './plan';

/** Everything in the Tangle that can be seen or bumped into, and how it moves. What happens to it is decided in index.ts. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c0 = V(), d = V(), q0 = new THREE.Quaternion(), pot4 = new THREE.Matrix4();
/** Arms that go about on their own, away from the rest of it. */
export const ROVERS = 4, SMALL = 0.11;
/** A wreck on the move. */
export interface Drift { w: Wreck; vel: V3; axis: V3; spin: number; t: number; /** What else happens to it each frame; false to be done with it. */ step?: (dt: number, o: Drift) => boolean }
/** A reactor that is still warm. */
export interface Core { pos: V3; vel: V3; host: Wreck | null; state: 'hot' | 'towed' | 'going' | 'given' | 'spent'; t: number }

export class Nest {
  readonly plan: Plan; readonly solids = new Solids(); readonly gloom; readonly root: Floating; readonly glow: Floating;
  strands!: Arms; skins!: Arms; wrecks!: Wrecks; murk!: Murk; lights!: Lights; beast!: Beast; small!: Beast; egg!: Egg; private pots!: THREE.InstancedMesh;
  /** Eight of the big one's, then the rovers, then eight small ones. */ readonly arms: Arm[] = []; readonly drifts: Drift[] = []; readonly cores: Core[] = [];
  /** Where the big one is, and which way it faces. */ readonly at = V(0, 0, 3000); readonly quat = new THREE.Quaternion();
  readonly babyAt = V(); readonly babyQuat = new THREE.Quaternion(); baby = false;
  /** How it lies, how it is coming to lie, and how far along that is. */ lie: Lie = 'tangle'; next: Lie = 'tangle'; k = 1; private secs = 1; private refill: Generator<void> | null = null; solid = true;
  heat = 0; eggAt = V(); eggOn = true; /** Shown of the big one, 0 to 1. */ here = true;
  private base = new Float32Array(STRANDS * NODES * 3); private work: Generator<void>;
  constructor(readonly c: WildCtx, lie: Lie) { const w = c.world; this.lie = this.next = lie; this.plan = new Plan(c.spot.seed, w.nearest.sunDir); this.gloom = gloomUniforms(w.tex.volume); this.root = new Floating(w, c.at); this.glow = new Floating(w, c.at); this.work = this.build(); this.gloom.uWound.value = WOUND[lie]; }
  /** Does a little more of the building. True once it is all there. */
  grow() { return !!this.work.next().done; }
  private *build(): Generator<void> {
    const w = this.c.world, low = w.quality === 'low', G = this.gloom, fine = w.least ? 0.7 : 1; for (const q of this.plan.wrecks) this.plan.where(q, this.lie, q.pos); yield;
    this.wrecks = yield* Wrecks.build(w, G, this.plan); this.root.add(this.wrecks.group); yield;
    this.strands = new Arms(w.lit, G, STRANDS, NODES, low ? 100 : 160, low ? 7 : 8, { nerve: [1, 0.36, 0.08], nerveK: 0.9, dull: 0.85, glad: 2.6 }); for (let i = 0; i < STRANDS; i++) { this.weave(i); if (i % 6 === 5) yield; } this.strands.send(); this.root.add(this.strands.mesh); yield;
    this.beast = new Beast(w.lit, G, 1, fine); yield; this.small = new Beast(w.lit, G, SMALL, 0.6); this.small.mood.z = 1; this.small.group.visible = false; yield; this.egg = new Egg(w.lit, G); this.root.add(this.beast.group, this.small.group, this.egg.mesh); yield;
    const n = CROWN * 2 + ROVERS; this.skins = new Arms(w.lit, G, n, JOINTS, low ? 100 : 160, low ? 14 : 26, { nerve: [1, 0.36, 0.16], nerveK: 1 }, w.least ? 36 : low ? 52 : 68);
    for (let i = 0; i < n; i++) { const m = i < CROWN ? new Arm(6400, 150, i) : i < CROWN + ROVERS ? new Arm(4400, 66, i) : new Arm(640, 15, i); if (i >= CROWN) m.out = 0; this.arms.push(m); } this.stance(); for (const m of this.arms) m.lay(); this.root.add(this.skins.mesh, this.skins.cups!); yield;
    this.murk = new Murk(w, G); this.lights = new Lights(w, G, this.strands.u, STRANDS, NODES, low ? 7 : 10); this.glow.add(this.murk.mesh, this.lights.runs, this.lights.spots); yield;
    const pot = new THREE.LatheGeometry([[0.01, -15], [9, -15], [11, -12], [7, -9], [7, 9], [11, 12], [9, 15], [0.01, 15]].map(([x, y]) => new THREE.Vector2(x, y)), 14), mat = belong(patchLit(new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.4, metalness: 0.5 }), w.lit, { key: 'kraken-pot', vertPars: 'varying float vY;', vertBegin: 'vY = position.y;', fragPars: 'varying float vY;', emissive: 'totalEmissiveRadiance += vec3(1.0, 0.45, 0.12) * smoothstep(9.0, 7.0, abs(vY)) * (7.0 + 2.0 * sin(uT * 5.0));' }), G, true);
    this.pots = new THREE.InstancedMesh(pot, mat, 8); this.pots.frustumCulled = false; this.root.add(this.pots); for (const h of this.plan.wrecks) if (h.kind === 'hulk') this.cores.push({ pos: h.pos.clone(), vel: V(), host: h, state: 'hot', t: 0 }); yield;
    yield* this.solids.fill(this.plan, this.lie); w.scene.add(this.root); w.fx.add(this.glow);
  }
  /** Lays one strand in the texture as it is at the moment. */
  private weave(i: number) {
    let l = 0; const up = d.set(0.3, 1, 0.2), P = this.plan; for (let j = 0; j < NODES; j++) {
      const u = j / (NODES - 1), k = this.k >= 1 ? 1 : smoothstep(0, 1, clamp(this.k * 1.8 - u * 0.8, 0, 1)); P.strand(i, u, this.next, a); if (k < 1) a.lerp(P.strand(i, u, this.lie, b), 1 - k); a.toArray(this.base, (i * NODES + j) * 3);
      if (j) { b.fromArray(this.base, (i * NODES + j - 1) * 3); l += a.distanceTo(b); b.sub(a).negate(); } else P.tangent(i, 0, this.next, b); if (b.lengthSq() < 1e-6) b.set(0, 0, 1); b.normalize(); up.addScaledVector(b, -up.dot(b)); if (up.lengthSq() < 1e-6) up.set(b.y, b.z, b.x); up.normalize();
      this.strands.set(i, j, a.x, a.y, a.z, P.thick(i, u), up.x, up.y, up.z, l);
    }
  }
  /** Strands that come in to the middle go round whatever is lying there. */
  private wasAt = V(1e9);
  private part(force: boolean) {
    if (!force && this.at.distanceToSquared(this.wasAt) < 100) return; this.wasAt.copy(this.at); const ax = c0.set(0, 0, 1).applyQuaternion(this.quat), D = this.strands.data; let any = false;
    for (let i = 0; i < STRANDS; i++) if (spoke(i)) for (let j = 1; j < 14; j++) { a.fromArray(this.base, (i * NODES + j) * 3); b.copy(a).sub(this.at); const t = clamp(b.dot(ax), -2900, 1100); b.addScaledVector(ax, -t); const l = b.length(); if (l < 1500 && this.here) { b.multiplyScalar(1 / Math.max(l, 1)); a.addScaledVector(b, 1500 - l); } const o = (i * 3 * NODES + j) * 4; D[o] = a.x; D[o + 1] = a.y; D[o + 2] = a.z; any = true; }
    if (any) this.strands.send();
  }
  /** Begins to lie some other way. */
  shift(to: Lie, secs: number) { this.lie = this.next; this.next = to; this.k = 0; this.secs = secs; this.solid = false; this.refill = null; }
  /** Puts every arm of the big one, and of the small one, where it grows. */
  stance() {
    for (let i = 0; i < CROWN; i++) { const m = this.arms[i]!; socket(i, m.root, m.dir); m.root.applyQuaternion(this.quat).add(this.at); m.dir.applyQuaternion(this.quat); const s = this.arms[CROWN + ROVERS + i]!; socket(i, s.root, s.dir); s.root.multiplyScalar(SMALL).applyQuaternion(this.babyQuat).add(this.babyAt); s.dir.applyQuaternion(this.babyQuat); }
  }
  toHead(p: V3, o: V3) { return o.copy(p).sub(this.at).applyQuaternion(q0.copy(this.quat).invert()); }
  fromHead(p: V3, o: V3) { return o.copy(p).applyQuaternion(this.quat).add(this.at); }
  update(dt: number, time: number) {
    const G = this.gloom, w = this.c.world, f = this.c.flight; G.uT.value = time % 3600; G.uCamN.value.copy(w.camPos).sub(this.c.at); G.uSunN.value.copy(w.nearest.sunDir); G.uBeamP.value.copy(f.pos).sub(this.c.at); G.uBeamD.value.set(0, 0, -1).applyQuaternion(f.quat); G.uBeamK.value = 26 * smoothstep(30e3, 21e3, G.uBeamP.value.length());
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / this.secs); for (let i = 0; i < STRANDS; i++) this.weave(i); this.part(true); const P = this.plan;
      for (const q of P.wrecks) if (!q.loose && !q.gone) { const k = smoothstep(0, 1, clamp(this.k * 1.8 - (q.strand < 0 ? 0 : q.u) * 0.8, 0, 1)); P.where(q, this.next, q.pos); if (k < 1) q.pos.lerp(P.where(q, this.lie, b), 1 - k); } this.wrecks.dirty = true;
      if (this.k >= 1) { this.lie = this.next; this.refill = this.solids.fill(P, this.lie); }
    } else this.part(false);
    if (this.refill && this.refill.next().done) { this.refill = null; this.solid = true; }
    G.uWound.value += ((this.k < 1 ? lerp(WOUND[this.lie], WOUND[this.next], this.k) : WOUND[this.lie]) - G.uWound.value) * damp(3, dt); this.strands.u.uThin!.value = this.k < 1 ? lerp(THIN[this.lie], THIN[this.next], smoothstep(0.1, 0.8, this.k)) : THIN[this.lie]; this.strands.mesh.visible = this.lights.runs.visible = (this.strands.u.uThin!.value as number) > 0.01;
    this.egg.u.uHeat.value += (this.heat - this.egg.u.uHeat.value) * damp(0.8, dt); this.egg.u.uKick.value *= Math.exp(-3 * dt); this.egg.mesh.position.copy(this.eggAt); this.egg.mesh.visible = this.eggOn; const h = this.eggOn ? 0.35 + this.egg.u.uHeat.value : 0.1; G.uWarm.value.setRGB(3.4 * h + 0.5, 1.3 * h + 0.15, 0.36 * h + 0.05);
    { const T = G.uThrob.value; if (T.y > 0) { T.x -= dt * 11e3; if (T.x < 0) T.y = Math.max(0, T.y - dt * 2); } }
    G.uFlashC.value.multiplyScalar(Math.exp(-2.6 * dt));
    this.stance(); for (const m of this.arms) if (m.out > 0.02) m.step(dt, time);
    for (let i = this.drifts.length - 1; i >= 0; i--) { const o = this.drifts[i]!; o.t += dt; o.w.pos.addScaledVector(o.vel, dt); if (o.spin) o.w.quat.premultiply(q0.setFromAxisAngle(o.axis, o.spin * dt)); if (o.step && !o.step(dt, o)) this.drifts.splice(i, 1); }
    this.beast.group.visible = this.here; this.beast.group.position.copy(this.at); this.beast.group.quaternion.copy(this.quat); this.beast.update(); this.small.group.visible = this.baby; this.small.group.position.copy(this.babyAt); this.small.group.quaternion.copy(this.babyQuat); this.small.update();
    for (let i = 0; i < this.arms.length; i++) { const m = this.arms[i]!, on = m.out > 0.02 && (i >= CROWN || this.here) && (i < CROWN + ROVERS || this.baby); for (let j = 0; j < JOINTS; j++) { const o = j * 3; this.skins.set(i, j, m.p[o]!, m.p[o + 1]!, m.p[o + 2]!, on ? m.r[j]! : 0, m.up[o]!, m.up[o + 1]!, m.up[o + 2]!, ALONG[j]! * m.L); } this.skins.mood(i, m.anger, m.pale, m.joy, m.hurt, m.glow, m.L < 1000 ? 6 : 1); } this.skins.send(); { const l = G.uCamN.value.length(), out = this.arms.some((m, i) => i >= CROWN && i < CROWN + ROVERS && m.out > 0.02), n = this.baby ? this.arms.length : out ? CROWN + ROVERS : CROWN; this.skins.show(n, l > 26e3 || (l > 10.5e3 && !out && !this.baby) ? 0 : n); this.skins.mesh.visible = (out && l < 30e3) || this.baby || (this.here && (l < 26e3 || this.next !== 'tangle')); this.wrecks.crumbs(l < 26e3); }
    // From outside it is drawn a little thicker than it is, or it would be hairs.
    { const far = smoothstep(21e3, 38e3, G.uCamN.value.length()); (this.strands.u.uThin!.value as number) *= 1 + 1.1 * far; this.murk.u.uOut.value = far; G.uDim.value.setRGB(0.75, 0.85, 1.6).multiplyScalar(1 - 0.45 * far); this.lights.runK.value = 1 + 1.6 * far; }
    this.wrecks.update(G.uCamN.value, a.set(0, 0, -1).applyQuaternion(w.camera.quaternion), time); this.shine(time);
  }
  private shine(time: number) {
    const L = this.lights, m = pot4; L.begin(); let n = 0;
    for (const o of this.cores) { const on = o.state !== 'spent', k = 0.8 + 0.2 * Math.sin(time * 5 + n); if (on && o.host && o.state === 'hot') o.pos.copy(o.host.pos); m.makeScale(on ? 1.6 : 0.001, on ? 1.6 : 0.001, on ? 1.6 : 0.001).setPosition(o.pos); this.pots.setMatrixAt(n++, m); if (on) { L.add(o.pos, 190, 2.4 * k, 1 * k, 0.26 * k); } } this.pots.count = n; this.pots.instanceMatrix.needsUpdate = true;
    // Cabin lights that somebody forgot, or did not.
    for (const w of this.plan.wrecks) if (w.lit > 0.12 && !w.gone) { const f = w.lit > 0.9 ? 1 : Math.sin(time * (3 + 7 * w.seed) + w.seed * 60) + Math.sin(time * 1.7 * (1 + w.seed) + w.seed * 9) > -0.5 ? 1 : 0.08; a.set(0, SIZE[w.kind][1] * w.s * 0.7, -SIZE[w.kind][0] * w.s * 0.62).applyQuaternion(w.quat).add(w.pos); L.add(a, 26 + 26 * w.lit, 1.5 * f, 1.2 * f, 0.75 * f); if (w.lit > 0.9) { a.set(0, 0, SIZE[w.kind][0] * w.s * 1.02).applyQuaternion(w.quat).add(w.pos); L.add(a, 90, 1.1, 1.9, 3.2); } }
    if (this.eggOn) L.add(this.eggAt, 1500 + 900 * this.egg.u.uHeat.value, 0.36 * (0.3 + this.egg.u.uHeat.value), 0.15 * (0.3 + this.egg.u.uHeat.value), 0.05);
    if (this.here) for (const e of this.beast.eyes) if (e.u.uLid.value < 0.5) { this.fromHead(a.copy(e.at).addScaledVector(b.set(0, 0, 1).applyQuaternion(e.mesh.quaternion), 230), c0); const k = 0.16 * (1 - e.u.uLid.value * 2) * (1 - e.u.uEyeHurt.value); L.add(c0, 520, e.u.uIris.value.r * k, e.u.uIris.value.g * k, e.u.uIris.value.b * k); }
    for (const g of this.extra) L.add(g.p, g.size, g.r, g.g, g.b); L.end();
  }
  /** Lights anybody else wants, until they take them away again. */ readonly extra: { p: V3; size: number; r: number; g: number; b: number }[] = [];
  /** One beat: light runs in from all over to the middle. */ throb(k: number) { this.gloom.uThrob.value.set(21e3, k); }
  flash(p: V3, r: number, red: number, green: number, blue: number) { this.gloom.uFlashP.value.set(p.x, p.y, p.z, r); this.gloom.uFlashC.value.setRGB(red, green, blue); }

  /** Metres from a place to the head and mantle. */
  head(p: V3) { if (!this.here) return Infinity; this.toHead(p, a); const z = clamp(a.z, -2050, -950); return Math.min(Math.hypot(a.x, a.y - 30, a.z - 130) - 540, Math.hypot(a.x, a.y - 150, a.z - z) - 880, Math.hypot(a.x, a.y - 10, a.z - 620) - 500, Math.hypot(a.x, a.y - 400, a.z - 620) - 470); }
  /** Metres to anything solid. `ghost` is an arm that does not count. */
  gap(p: V3, ghost: ReadonlySet<Arm>): number {
    let g = this.solid ? this.solids.gap(p) : 420; if (p.lengthSq() > 40e3 ** 2) return p.length() - 25e3;
    if (this.eggOn) g = Math.min(g, p.distanceTo(this.eggAt) - EGG - 12); if (p.distanceToSquared(this.at) < 4000 ** 2) g = Math.min(g, this.head(p));
    for (let i = 0; i < CROWN + ROVERS; i++) { const m = this.arms[i]!; if (m.out < 0.3 || ghost.has(m) || (i < CROWN && !this.here) || p.distanceToSquared(m.root) > (m.L + 500) ** 2) continue; g = Math.min(g, m.gap(p.x, p.y, p.z)); }
    if (this.solid && this.next === 'tangle' && p.lengthSq() < 8000 ** 2) for (let i = 0; i < STRANDS; i += 4) { const D = this.strands.data, o = i * 3 * NODES; for (let j = 0; j < 10; j++) { const k = (o + j) * 4, dx = D[k + 4]! - D[k]!, dy = D[k + 5]! - D[k + 1]!, dz = D[k + 6]! - D[k + 2]!, px = p.x - D[k]!, py = p.y - D[k + 1]!, pz = p.z - D[k + 2]!, t = clamp((px * dx + py * dy + pz * dz) / Math.max(1, dx * dx + dy * dy + dz * dz), 0, 1); g = Math.min(g, Math.hypot(px - t * dx, py - t * dy, pz - t * dz) - D[k + 3]!); } }
    for (const o of this.drifts) { const [hz, r] = SIZE[o.w.kind]; a.copy(p).sub(o.w.pos); const l = a.length(); if (l < 1500) { b.set(0, 0, 1).applyQuaternion(o.w.quat); const t = clamp(a.dot(b), -hz * o.w.s, hz * o.w.s); g = Math.min(g, a.addScaledVector(b, -t).length() - r * o.w.s); } }
    return g;
  }
  ray(p: V3, dir: V3, range: number): number { let t = this.solid && this.lie !== 'loose' ? this.solids.ray(p, dir, range) : Infinity; if (this.eggOn) t = Math.min(t, ball(p, dir, this.eggAt, EGG)); if (this.here) { a.set(0, 30, 130); this.fromHead(a, d); t = Math.min(t, ball(p, dir, d, 520)); for (const z of [-900, -1500, -2100]) { a.set(0, 150, z); this.fromHead(a, d); t = Math.min(t, ball(p, dir, d, 840)); } } return t < range ? t : Infinity; }
  /** Takes a wreck out of the plan and sets it going. */
  loosen(w: Wreck, vel: V3, spin = 0.2, step?: Drift['step']): Drift { w.loose = true; this.wrecks.dirty = true; const o: Drift = { w, vel: vel.clone(), axis: V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin, t: 0, step }; this.drifts.push(o); return o; }
  end(w: Wreck) { w.gone = true; w.loose = false; this.wrecks.dirty = true; const i = this.drifts.findIndex((o) => o.w === w); if (i >= 0) this.drifts.splice(i, 1); }
  dispose() { this.root.removeFromParent(); this.glow.removeFromParent(); this.wrecks?.dispose(); this.strands?.dispose(); this.skins?.dispose(); this.murk?.dispose(); this.lights?.dispose(); this.beast?.dispose(); this.small?.dispose(); this.egg?.dispose(); if (this.pots) { this.pots.geometry.dispose(); (this.pots.material as THREE.Material).dispose(); this.pots.dispose(); } }
}
const WOUND: Record<Lie, number> = { tangle: 1, flower: 0.12, loose: 0.1 }, THIN: Record<Lie, number> = { tangle: 1, flower: 1.25, loose: 0 };
/** Metres along a line to a ball, or Infinity. */
function ball(p: V3, dir: V3, at: V3, r: number) { const x = p.x - at.x, y = p.y - at.y, z = p.z - at.z, B = x * dir.x + y * dir.y + z * dir.z, C = x * x + y * y + z * z - r * r, D = B * B - C; if (D < 0 || (C > 0 && B > 0)) return Infinity; return Math.max(0, -B - Math.sqrt(D)); }
