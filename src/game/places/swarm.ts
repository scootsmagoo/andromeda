import * as THREE from 'three';
import { TAU, clamp, damp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { CrashFx, Puff } from '../../render/crashfx';
import { K, Kit, type Glints } from '../../render/stationkit';
import type { Seat } from '../../render/seat';
import type { Solids } from '../../universe/solids';
import type { Ctx } from '../field';
import type { Blow, Quarry, Target } from '../munitions';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), one = V(1, 1, 1);

interface Bug { pos: V3; vel: V3; home: V3; hp: number; heading: number; t: number; next: number; seed: number; /** Awake to the player. */ up: boolean; bite: number; fall: number; aim: number }
export interface SwarmOptions {
  sort: 'mite' | 'drone'; at: readonly V3[]; seat: Seat; solids: Solids; ground(x: number, z: number): number; seed: number; tint: Rgb; eye: Rgb;
  parent: THREE.Object3D; mat: THREE.Material; fx(): CrashFx | null; onDown?(i: number): void; onClear?(): void; onWake?(): void;
  /** Metres at which they mind. */ wary: number;
}

/** Small things that are not people and mean harm: things that eat hulls, and machines nobody told to stop. Patch metres. */
export class Swarm {
  readonly bugs: Bug[];
  private mesh: THREE.InstancedMesh;
  private legs: THREE.InstancedMesh;
  private targets: Target[];
  private bolts: { p: V3; v: V3; t: number }[] = [];
  awake = false;
  private told = false;
  constructor(private c: Ctx, private o: SwarmOptions) {
    const r = new Rng(o.seed), n = o.at.length;
    this.bugs = o.at.map((p) => ({ pos: p.clone(), vel: V(), home: p.clone(), hp: o.sort === 'mite' ? 26 : 46, heading: r.range(0, TAU), t: r.range(0, 9), next: r.range(1, 5), seed: r.next(), up: false, bite: 0, fall: 0, aim: 0 }));
    const k = new Kit(), l = new Kit();
    if (o.sort === 'mite') {
      // A back like a dropped bucket, a mouth like a tin opener.
      k.mat(o.tint, K.metal, 1).at(0, 0.24, 0, () => { k.lathe([[0, 0.27], [0.16, 0.25], [0.3, 0.14], [0.36, 0], [0.3, -0.08], [0, -0.1]].reverse() as [number, number][], 12, { crease: 0.7 }); }, 0, 0.1); k.mat([o.tint[0] * 0.45, o.tint[1] * 0.45, o.tint[2] * 0.45], K.metal, 2); for (let i = 0; i < 4; i++) k.at(0, 0.44 - i * 0.05, -0.12 + i * 0.13, () => k.box(0, 0, 0, 0.09, 0.09, 0.07, 0.02), 0, -0.4);
      k.at(0, 0.2, 0.33, () => { k.box(0, -0.06, 0, 0.26, 0.14, 0.16, 0.04); k.mat([0.5, 0.48, 0.42], K.metal, 3); for (const s of [-1, 1]) k.rod([s * 0.09, 0, 0.07], [s * 0.03, -0.05, 0.26], 0.028, 5, 0.006); }); k.glow(o.eye, 4); for (const s of [-1, 1]) for (const y of [0, 0.05]) k.ball(s * (0.08 + y * 0.4), 0.27 + y, 0.4 - y, 0.022, 6);
      l.mat([o.tint[0] * 0.6, o.tint[1] * 0.6, o.tint[2] * 0.6], K.metal, 2); l.rod([0, 0, 0], [0.26, 0.18, 0], 0.028, 5, 0.022); l.rod([0.26, 0.18, 0], [0.46, -0.22, 0], 0.022, 5, 0.006);
    } else {
      k.mat(o.tint, K.metal, 2).loft([[-0.42, 0.08, 0.05], [-0.28, 0.24, 0.11], [0.15, 0.28, 0.14], [0.36, 0.17, 0.1], [0.44, 0.08, 0.05]].map(([z, w, h]) => Array.from({ length: 10 }, (_, i) => { const t = (i / 10) * TAU; return [Math.cos(t) * w!, Math.sin(t) * h!, z!] as [number, number, number]; })), { crease: 0.6 });
      k.mat([0.06, 0.06, 0.065]); for (const s of [-1, 1]) for (const z of [-0.26, 0.24]) { k.bar([s * 0.2, 0, z * 0.6], [s * 0.5, 0.05, z * 1.4], 0.045); k.at(s * 0.5, 0.05, z * 1.4, () => k.lathe([[0.2, -0.05], [0.23, 0], [0.2, 0.06], [0.18, 0], [0.2, -0.05]], 16)); } k.box(0, -0.2, 0.1, 0.09, 0.1, 0.3, 0.02); k.rod([0, -0.16, 0.2], [0, -0.16, 0.55], 0.022, 6);
      k.glow(o.eye, 6).ball(0, 0.02, 0.43, 0.055, 8); k.box(-0.12, 0.12, -0.1, 0.03, 0.03, 0.12); k.box(0.12, 0.12, -0.1, 0.03, 0.03, 0.12);
      l.mat([0.1, 0.1, 0.105], K.metal).box(0, 0, 0, 0.36, 0.008, 0.035);
    }
    const one4 = (kit: Kit) => { const g = kit.build(), w = new Float32Array(kit.nv * 4); for (let i = 3; i < w.length; i += 4) w[i] = 0.985; g.setAttribute('aTorn', new THREE.BufferAttribute(w, 4)); return g; };
    this.mesh = new THREE.InstancedMesh(one4(k), o.mat, n); this.legs = new THREE.InstancedMesh(one4(l), o.mat, n * (o.sort === 'mite' ? 6 : 8));
    for (const q of [this.mesh, this.legs]) { q.frustumCulled = false; q.castShadow = true; q.receiveShadow = true; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.parent.add(q); }
    this.targets = this.bugs.map((g, i) => { const mid = V(); return { key: g, r: 0.45, get dead() { return g.hp <= 0; }, foe: true, mid, blow: (q: Blow) => this.hit(i, q) }; });
  }
  get left() { return this.bugs.filter((g) => g.hp > 0).length; }
  rouse() { if (this.told) return; this.told = true; this.awake = true; this.o.onWake?.(); for (const g of this.bugs) { g.up = true; g.next = 0.3 + g.seed; } }
  private hit(i: number, q: Blow) {
    const g = this.bugs[i]!, { o } = this;
    if (g.hp <= 0) return;
    g.hp -= q.damage; g.vel.add(o.seat.dirLocal(q.dir, a).multiplyScalar(q.punch * 0.5 + 1));
    this.rouse();
    const f = o.fx(); f?.burst(Puff.Spark, 6, g.pos.x, g.pos.y + 0.2, g.pos.z, 0, 2, 0, 3);
    if (g.hp > 0) return;
    this.c.audio.crash(3, clamp(1 - this.far(g) / 40, 0.1, 0.6)); f?.burst(Puff.Glass, 10, g.pos.x, g.pos.y + 0.3, g.pos.z, 0, 2.5, 0, 4); f?.burst(Puff.Smoke, 3, g.pos.x, g.pos.y + 0.3, g.pos.z, 0, 1, 0, 1, 0.5);
    g.vel.y += 2; o.onDown?.(i);
    if (!this.left) o.onClear?.();
  }
  private me = V(0, 0, 1e4);
  private far(g: Bug) { return g.pos.distanceTo(this.me); }

  update(dt: number, me: V3) {
    const { c, o } = this, mite = o.sort === 'mite'; this.me.copy(me);
    const alive = !!c.feet;
    this.bugs.forEach((g, i) => {
      g.t += dt; g.next -= dt; g.bite -= dt;
      const d = this.far(g), gnd = Math.max(o.ground(g.pos.x, g.pos.z), o.solids.floor(g.pos.x, g.pos.y + 0.4, g.pos.z));
      if (g.hp <= 0) { g.fall = Math.min(1, g.fall + dt * 3); g.vel.y -= 9 * dt; g.vel.x *= 0.96; g.vel.z *= 0.96; g.pos.addScaledVector(g.vel, dt); if (g.pos.y < gnd + 0.05) { g.pos.y = gnd + 0.05; g.vel.set(0, 0, 0); } }
      else {
        if (!g.up && alive && d < o.wary * (c.walker && c.walker.speed > 5 ? 1.5 : 1) && this.sight(g)) { g.up = true; if (!this.told) this.rouse(); }
        if (g.up && (!alive || d > 60)) g.up = false;
        a.copy(me).sub(g.pos); const flat = Math.hypot(a.x, a.z);
        if (mite) {
          // Rushes in, thinks better of it, comes round the other side.
          if (g.up) { const back = g.bite > 0.4, ang = Math.atan2(a.x, a.z) + (back ? Math.PI * 0.8 : Math.sin(g.t * 1.3 + g.seed * 9) * 0.6), v = back ? 3.2 : flat < 1 ? 0 : 4.1; b.set(Math.sin(ang) * v, 0, Math.cos(ang) * v); if (!back && flat < 1.15 && Math.abs(a.y) < 1.2) { c.hurt(5); c.audio.close(0.1); c.shake(0.12); g.bite = 1.5 + g.seed; } }
          else { if (g.next < 0) { g.next = 1.5 + Math.random() * 4; g.heading = Math.random() * TAU; g.aim = Math.random() < 0.5 ? 0 : 0.8; if (g.pos.distanceTo(g.home) > 3) g.heading = Math.atan2(g.home.x - g.pos.x, g.home.z - g.pos.z); } b.set(Math.sin(g.heading) * g.aim, 0, Math.cos(g.heading) * g.aim); }
          g.vel.lerp(b, damp(6, dt)); g.pos.x += g.vel.x * dt; g.pos.z += g.vel.z * dt;
          const to = o.solids.shove(g.pos.x, gnd + 0.05, g.pos.z, 0.28); if (to) { g.pos.x = to[0]; g.pos.z = to[1]; }
          g.pos.y += (gnd - g.pos.y) * damp(14, dt);
          if (g.vel.lengthSq() > 0.05) g.heading = turn(g.heading, Math.atan2(g.vel.x, g.vel.z), damp(9, dt));
        } else {
          // Circles at a distance it was told was safe, and stops to shoot.
          const h = gnd + (g.up ? 2.9 : 2.2) + Math.sin(g.t * 1.7 + g.seed * 9) * 0.3;
          if (g.up) { const w = Math.atan2(-a.x, -a.z) + (g.seed > 0.5 ? 0.5 : -0.5), r = 9 + g.seed * 5; b.set(me.x + Math.sin(w) * r - g.pos.x, h - g.pos.y, me.z + Math.cos(w) * r - g.pos.z).clampLength(0, g.next < 0.9 ? 0.8 : 5); g.heading = turn(g.heading, Math.atan2(a.x, a.z), damp(7, dt)); if (g.next < 0 && flat < 34 && this.sight(g)) { g.next = 1.7 + g.seed * 1.6; this.shoot(g); } }
          else { const w = g.t * 0.22 + g.seed * TAU; b.set(g.home.x + Math.sin(w) * 3.5 - g.pos.x, h - g.pos.y, g.home.z + Math.cos(w) * 3.5 - g.pos.z).clampLength(0, 1.4); if (b.lengthSq() > 0.02) g.heading = turn(g.heading, Math.atan2(b.x, b.z), damp(3, dt)); }
          g.vel.lerp(b, damp(2.6, dt)); g.pos.addScaledVector(g.vel, dt); const to = o.solids.shove(g.pos.x, g.pos.y - 0.2, g.pos.z, 0.5); if (to) { g.pos.x = to[0]; g.pos.z = to[1]; }
        }
      }
      o.seat.global(g.pos.x, g.pos.y + (mite ? 0.25 : 0), g.pos.z, this.targets[i]!.mid);
      const run = Math.hypot(g.vel.x, g.vel.z), roll = g.hp <= 0 ? g.fall * 2.7 : 0;
      q4.setFromEuler(new THREE.Euler(mite ? 0 : clamp(run * 0.05, 0, 0.3), g.heading, roll, 'YXZ')); a.copy(g.pos); if (mite) a.y += g.hp > 0 ? 0.03 * Math.abs(Math.sin(g.t * 16)) * Math.min(1, run) : 0.22 * g.fall;
      this.mesh.setMatrixAt(i, m4.compose(a, q4, one));
      const n = mite ? 6 : 8;
      for (let j = 0; j < n; j++) {
        const e = new THREE.Euler(); let x = 0, y = 0, z = 0;
        if (mite) { const s = j % 2 ? 1 : -1, row = (j >> 1) - 1, sw = Math.sin(g.t * 16 + (j % 3) * 2.1 + (s > 0 ? Math.PI : 0)); x = s * 0.24; y = 0.22; z = row * 0.17; e.set(0, (s > 0 ? 0 : Math.PI) + (row * -0.55 + sw * 0.4 * Math.min(1, run * 0.6)) * s, g.hp > 0 ? Math.max(0, Math.cos(g.t * 16 + (j % 3) * 2.1 + (s > 0 ? Math.PI : 0))) * 0.35 * Math.min(1, run) : 0.9, 'YXZ'); }
        else { const s = j & 1 ? 1 : -1, w = j & 2 ? 0.24 : -0.26; x = s * 0.5; y = 0.06; z = w * 1.4; e.set(0, g.hp > 0 ? g.t * 41 + (j >> 2) * 1.57 : (j >> 2) * 1.57, 0); }
        b.set(x, y, z).applyQuaternion(q4).add(a);
        this.legs.setMatrixAt(i * n + j, m4.compose(b, new THREE.Quaternion().setFromEuler(e).premultiply(q4), one));
      }
    });
    this.mesh.instanceMatrix.needsUpdate = this.legs.instanceMatrix.needsUpdate = true;
    for (let i = this.bolts.length - 1; i >= 0; i--) { const s = this.bolts[i]!; s.t -= dt; const was = s.p.clone(); s.p.addScaledVector(s.v, dt); const at = V(me.x, me.y + 1, me.z), l = s.p.clone().sub(was), k = clamp(at.clone().sub(was).dot(l) / Math.max(1e-6, l.lengthSq()), 0, 1); if (was.addScaledVector(l, k).distanceTo(at) < 0.65) { c.hurt(8); c.shake(0.15); s.t = 0; } if (s.t <= 0 || o.solids.inside(s.p.x, s.p.y, s.p.z) || s.p.y < o.ground(s.p.x, s.p.z)) { o.fx()?.burst(Puff.Spark, 4, s.p.x, s.p.y, s.p.z, 0, 1, 0, 2); this.bolts.splice(i, 1); } }
  }
  private sight(g: Bug): boolean { const S = this.o.solids, n = 9; for (let i = 1; i < n; i++) { const t = i / n; if (S.inside(g.pos.x + (this.me.x - g.pos.x) * t, g.pos.y + 0.3 + (this.me.y + 1.2 - g.pos.y) * t, g.pos.z + (this.me.z - g.pos.z) * t)) return false; } return true; }
  private shoot(g: Bug) { const to = V(this.me.x, this.me.y + 1, this.me.z).sub(g.pos), d = to.length(); to.normalize(); to.x += (Math.random() - 0.5) * 0.07; to.y += (Math.random() - 0.5) * 0.05; to.z += (Math.random() - 0.5) * 0.07; this.bolts.push({ p: g.pos.clone().addScaledVector(to, 0.6), v: to.normalize().multiplyScalar(34), t: 2 }); this.c.audio.close(clamp(1 - d / 60, 0, 1)); }
  glow(G: Glints, k: number) { const e = this.o.eye; for (const g of this.bugs) if (g.hp > 0) { const s = Math.sin(g.heading), c = Math.cos(g.heading), r = this.o.sort === 'mite' ? 0.42 : 0.5; G.add(g.pos.x + s * r, g.pos.y + (this.o.sort === 'mite' ? 0.3 : 0.02), g.pos.z + c * r, g.up ? 0.5 : 0.28, e[0] * 1.4 * k, e[1] * 1.4 * k, e[2] * 1.4 * k); } for (const s of this.bolts) { const l = s.v.length(); G.add(s.p.x, s.p.y, s.p.z, 0.14, 3 * k, 0.5 * k, 0.15 * k, 0, -s.v.x / l, -s.v.y / l, -s.v.z / l, 1.4); } }

  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best: ReturnType<Quarry['line']> = null; for (const t of this.targets) { if (t.dead) continue; const k = a.copy(t.mid).sub(from).dot(dir); if (k > 0 && k < (best?.d ?? max) && b.copy(from).addScaledVector(dir, k).distanceTo(t.mid) < t.r) best = { d: k, head: false, t }; } return best; },
    near: (at, r, out) => { for (const t of this.targets) if (!t.dead && t.mid.distanceTo(at) < r + t.r) out.push(t); },
    noise: (at, loud) => { if (this.o.seat.origin.distanceTo(at) < 40 + loud * 0.3) this.rouse(); },
  };
  dispose() { for (const q of [this.mesh, this.legs]) { q.removeFromParent(); q.geometry.dispose(); q.dispose(); } }
}
const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
