import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Organ } from '../../../render/strange/animal-flesh';
import type { Blow, Quarry, Target } from '../../munitions';
import type { StrangeCtx } from '../kit';
import { type Blocks, FOOT, HEART, type Tick, angle, heave, midX, midY, off, wall } from './plan';
import type { Voice } from './voice';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), m4 = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), turn = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
/** The five that are fastened to the wood, and which trees they are on. */
export const BITERS: readonly { s: number; a: number }[] = [{ s: 712, a: FOOT + 0.17 }, { s: 748, a: FOOT - 0.24 }, { s: 786, a: FOOT + 0.72 }, { s: 820, a: FOOT - 0.8 }, { s: 862, a: FOOT + 0.2 }];
type Sort = 'cell' | 'nip' | 'biter';
interface Pest { sort: Sort; i: number; s: number; a: number; hs: number; ha: number; vs: number; vx: number; hp: number; hop: number; hv: number; up: boolean; t: number; bite: number; size: number; gone: number; head: number; ph: number; home: number; at: V3; mid: V3; squash: number }
export interface PestHooks { voice: Voice; solid: Blocks; tick(): Tick; pulled(i: number): void; /** They know you now. */ friend(): boolean; /** Nothing left to bite. */ beaten(): void }

/** White cells, which take you for something you have trodden in; and ticks as big as armchairs, with their young. */
export class Pests implements Quarry {
  readonly all: Pest[] = []; private mesh = {} as Record<Sort, THREE.InstancedMesh>; private targets: Target[]; private told = false; private hush = 0;
  constructor(private c: StrangeCtx, private on: PestHooks, parent: THREE.Object3D, mat: THREE.Material) {
    const r = new Rng(0xce11), add = (sort: Sort, i: number, s: number, an: number, size: number, hp: number, home = i) => this.all.push({ sort, i, s, a: an, hs: s, ha: an, vs: 0, vx: 0, hp, hop: 0, hv: 0, up: false, t: r.range(0, 9), bite: 0, size, gone: 0, head: r.range(0, TAU), ph: r.range(0, TAU), home, at: V(), mid: V(), squash: 0 });
    BITERS.forEach((q, i) => { if (c.has(`bite${i}`)) return; const R = wall(q.s, q.a), side = turn(FOOT - q.a) > 0 ? 1 : -1, cx = 1.75; add('biter', i, q.s - 0.5, q.a + (side * cx) / R, 1, 60); for (let k = 0; k < 3; k++) { const th = k * 2.1 + i; add('nip', k, q.s + Math.cos(th) * 4, q.a + (Math.sin(th) * 4 + side * 2) / R, r.range(0.8, 1.15), 16, i); } });
    for (let k = 0; k < 9; k++) { const s = HEART + [-58, -40, -30, -10, 4, 14, 30, 44, 60][k]!, an = FOOT + [0.5, -0.7, 0.75, -0.9, 0.95, -0.6, 0.55, -0.7, 0.5][k]!; add('cell', k, s, an, r.range(0.95, 1.4), 55); }
    const g = { cell: cellGeo(), nip: tickGeo(false), biter: tickGeo(true) }; for (const k of ['cell', 'nip', 'biter'] as const) { const n = this.all.filter((p) => p.sort === k).length, q = this.mesh[k] = new THREE.InstancedMesh(g[k], mat, Math.max(1, n)); q.count = n; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(q); }
    this.targets = this.all.map((p) => ({ key: p, get r() { return p.sort === 'nip' ? 0.5 * p.size : p.sort === 'cell' ? 1.15 * p.size : 0.95; }, mid: p.mid, get dead() { return p.hp <= 0; }, get foe() { return !on.friend() || p.sort !== 'cell'; }, blow: (q: Blow) => this.hit(p, q) }));
  }
  private hit(p: Pest, q: Blow) {
    if (p.hp <= 0) return; if (p.sort === 'cell' && this.on.friend()) { p.squash = 0.6; this.on.voice.squelch(0.5); return; }
    p.hp -= q.damage; p.up = true; p.squash = 0.8; this.on.voice.squelch(0.8); if (p.sort !== 'biter') { p.vs += q.dir.z * q.punch * 0.4; p.vx += (q.dir.x * -Math.sin(p.a) + q.dir.y * Math.cos(p.a)) * q.punch * 0.4; } if (p.hp > 0) return;
    if (p.sort === 'biter') { this.c.audio.beast('shriek', 0.7, 0.7); this.on.pulled(p.i); } else if (p.sort === 'cell') { p.gone = 22; this.c.audio.splat(0.9); } else this.c.audio.beast('die', 0.5, 0.4);
  }
  /** By hand. It does not want to come. */
  pull(i: number) { const p = this.all.find((q) => q.sort === 'biter' && q.i === i); if (!p || p.hp <= 0) return; p.hp = 0; this.c.audio.beast('shriek', 0.7, 0.7); this.c.audio.splat(0.8); for (const q of this.all) if (q.sort === 'nip' && q.home === i) q.up = true; this.on.pulled(i); }
  biter(i: number) { return this.all.find((q) => q.sort === 'biter' && q.i === i && q.hp > 0) ?? null; }
  /** `hurt` leaves a person standing whatever happens. In here there is somebody to carry them home. */
  private nip(n: number) { this.c.hurt(n); if (this.c.armed.kit.hull <= 12 && !this.c.armed.kit.safe) { for (const p of this.all) if (p.sort !== 'biter') { p.up = false; p.bite = 3; } this.on.beaten(); } }
  /** How many are after the player. */
  get after() { let n = 0; for (const p of this.all) if (p.up && p.hp > 0 && p.sort !== 'biter') n++; return n; }

  update(dt: number, time: number, feet: V3 | null, fast: number) {
    const T = this.on.tick(), fs = feet?.z ?? -999, fa = feet ? angle(feet) : 0, fr = feet ? off(feet) : 99, friend = this.on.friend(), c = this.c; this.hush = Math.max(0, this.hush - dt); const n = { cell: 0, nip: 0, biter: 0 };
    for (const p of this.all) {
      const k = n[p.sort]++, M = this.mesh[p.sort]; if (Math.abs(p.s - fs) > 260) { M.setMatrixAt(k, m4.makeScale(0, 0, 0)); continue; }
      p.t += dt; p.bite -= dt; p.squash *= Math.exp(-4 * dt); const R = wall(p.s, p.a), dx = turn(fa - p.a) * R, dz = fs - p.s, high = R - heave(p.s, T) - fr, d = Math.hypot(dx, dz), dead = p.hp <= 0; let scale = p.size;
      if (p.sort === 'cell') {
        if (dead) { p.gone -= dt; if (p.gone <= 0) { p.hp = 55; p.s = p.hs; p.a = p.ha; p.up = false; } scale *= smoothstep(20.6, 22, p.gone) + smoothstep(1.2, 0, p.gone); }
        else {
          // It feels feet. Somebody walking softly is nobody; somebody running is a splinter.
          const heard = !friend && feet && high < 4 && (d < 3 || (fast > 0.5 && d < 7.5) || (fast > 5.6 && d < 27) || (this.hush > 0 && d < 45)); if (heard) { if (!p.up && !this.told) { this.told = true; c.say('White cells', 'They feel footsteps. Walk, do not run, and keep your distance. Shots slow them down.', true); } p.up = true; p.home = p.t + 3.5; } else if (p.up && p.t > p.home) p.up = false;
          let vx = 0, vz = 0; if (p.up && feet) { const v = d < 1.5 ? 0 : 5.4; vx = (dx / (d || 1)) * v; vz = (dz / (d || 1)) * v; } else if (friend && feet && d < 30 && d > 6 && p.i % 3 === 0) { vx = (dx / d) * 2.4; vz = (dz / d) * 2.4; } else { const ex = turn(p.ha - p.a) * R + Math.sin(p.t * 0.21 + p.ph) * 7, ez = p.hs - p.s + Math.cos(p.t * 0.17 + p.ph) * 7, l = Math.hypot(ex, ez) || 1, v = Math.min(1.5, l * 0.4); vx = (ex / l) * v; vz = (ez / l) * v; }
          p.vx += (vx - p.vx) * damp(2.6, dt); p.vs += (vz - p.vs) * damp(2.6, dt);
          if (p.up && feet && d < 1.7 * p.size + 0.4 && high < 1.8 && p.bite < 0) { p.bite = 1.6; p.squash = 1; this.nip(7); this.on.voice.squelch(1); c.shake(0.2); a.set(-Math.sin(fa), Math.cos(fa), 0).multiplyScalar((dx / (d || 1)) * 6).add(b.set(0, 0, (dz / (d || 1)) * 6)).add(b.set(-Math.cos(fa), -Math.sin(fa), 0).multiplyScalar(2.6)); c.shove(a, 0.2); }
        }
      } else if (p.sort === 'nip') {
        if (dead) { p.gone += dt; scale *= smoothstep(1.2, 0.5, p.gone); p.vx *= 0.95; p.vs *= 0.95; }
        else {
          if (!p.up && feet && d < 11 && high < 5) { p.up = true; c.audio.beast('chitter', 0.6, 0.3); } if (p.up && d > 45) p.up = false; const back = p.bite > 0.5; let vx = 0, vz = 0; if (p.up && feet) { const th = Math.atan2(dx, dz) + (back ? 2.6 : Math.sin(p.t * 1.7 + p.ph) * 0.6), v = back ? 3 : 4.4; vx = Math.sin(th) * v; vz = Math.cos(th) * v; } else { const th = p.t * 0.5 + p.ph; vx = Math.sin(th) * 0.8 + turn(p.ha - p.a) * R * 0.2; vz = Math.cos(th) * 0.8 + (p.hs - p.s) * 0.2; }
          const k0 = p.hop > 0 ? 0.8 : 7; p.vx += (vx - p.vx) * damp(k0, dt); p.vs += (vz - p.vs) * damp(k0, dt); if (p.hop <= 0 && p.up && d < 4.4 && !back && p.bite < 0) { p.hv = 3.6; p.vx = (dx / (d || 1)) * 7; p.vs = (dz / (d || 1)) * 7; p.hop = 0.01; }
          if (feet && d < 0.95 && Math.abs(high - p.hop) < 1.7 && p.bite < 0) { p.bite = 1.7; this.nip(4); c.audio.close(0.2); c.shake(0.1); }
        }
        if (p.hop > 0 || p.hv > 0) { p.hv -= 8 * dt; p.hop += p.hv * dt; if (p.hop <= 0) { p.hop = 0; p.hv = 0; } }
      } else if (dead) { p.gone += dt; scale *= smoothstep(2.6, 1.4, p.gone); p.hop = Math.max(-0.4, 1.1 - 4.5 * p.gone * p.gone); } else p.hop = 1.1;
      if (p.sort !== 'biter') { p.s += p.vs * dt; p.a += (p.vx * dt) / R; const q = this.on.solid.push(p.s, p.a, R - 0.4, p.sort === 'cell' ? 0.8 : 0.35, 1); if (q) { p.s += clamp(q.z, -0.4, 0.4); p.a += clamp(q.x, -0.4, 0.4) / R; } }
      const v = Math.hypot(p.vx, p.vs); if (p.sort === 'biter') p.head = p.a > BITERS[p.i]!.a ? -Math.PI / 2 : Math.PI / 2; else if (v > 0.3) p.head += turn(Math.atan2(p.vx, p.vs) - p.head) * damp(8, dt);
      const rad = R - heave(p.s, T) - p.hop - (p.sort === 'cell' ? 0.62 * scale : 0); p.at.set(midX(p.s) + Math.cos(p.a) * rad, midY(p.s) + Math.sin(p.a) * rad, p.s); Y.set(-Math.cos(p.a), -Math.sin(p.a), 0); a.set(-Math.sin(p.a), Math.cos(p.a), 0); Z.copy(a).multiplyScalar(Math.sin(p.head)).add(b.set(0, 0, Math.cos(p.head))).normalize();
      if (p.sort === 'cell') { const w = 0.12 * Math.sin(time * 3.1 + p.ph), sq = p.squash * 0.35 * Math.sin(p.squash * 14), st = clamp(v * 0.07, 0, 0.35); X.crossVectors(Y, Z); m4.makeBasis(X.multiplyScalar(scale * (1 + w + sq - st * 0.3)), Y.multiplyScalar(scale * (0.8 - w * 0.6 - sq - p.squash * 0.1)), Z.multiplyScalar(scale * (1 - w * 0.4 + sq + st))).setPosition(p.at); p.mid.copy(p.at); }
      else if (p.sort === 'nip') { const flip = dead ? Math.min(1, p.gone * 4) * Math.PI : 0; X.crossVectors(Y, Z); const bobs = 0.05 * Math.abs(Math.sin(p.t * 17)) * Math.min(1, v); b.copy(Y); p.mid.copy(p.at).addScaledVector(Y, 0.35 * p.size); if (flip) { Y.multiplyScalar(Math.cos(flip)).addScaledVector(X, Math.sin(flip)).normalize(); X.crossVectors(Y, Z); p.at.addScaledVector(b, 0.4 * Math.sin(flip / 2)); } m4.makeBasis(X.multiplyScalar(scale), Y.multiplyScalar(scale), Z.multiplyScalar(scale)).setPosition(p.at.addScaledVector(b, bobs)); }
      else { // Flat against the trunk, mouth in it.
        const sw = scale * (1 + 0.06 * Math.sin(time * 2.4 + p.ph)); b.copy(Z); X.crossVectors(b, Y); const up = Y.clone(), out = b.clone().negate(); X.crossVectors(out, up).normalize(); p.mid.copy(p.at).addScaledVector(out, 0.46 * scale).addScaledVector(up, 0.3 * scale); m4.makeBasis(X.multiplyScalar(sw), out.multiplyScalar(sw), up.clone().multiplyScalar(-sw)).setPosition(p.at); }
      M.setMatrixAt(k, m4);
    }
    for (const k in this.mesh) this.mesh[k as Sort].instanceMatrix.needsUpdate = true;
  }
  line(from: V3, dir: V3, max: number) { let best: ReturnType<Quarry['line']> = null; for (const t of this.targets) { if (t.dead) continue; const k = a.copy(t.mid).sub(from).dot(dir); if (k > 0 && k < (best?.d ?? max) && b.copy(from).addScaledVector(dir, k).distanceTo(t.mid) < t.r) best = { d: Math.max(0.1, k - t.r * 0.5), head: false, t }; } return best; }
  near(at: V3, r: number, out: Target[]) { for (const t of this.targets) if (!t.dead && t.mid.distanceTo(at) < r + t.r) out.push(t); }
  noise() { this.hush = 1.2; }
  dispose() { for (const k in this.mesh) { const m = this.mesh[k as Sort]; m.removeFromParent(); m.geometry.dispose(); m.dispose(); } }
}
function cellGeo() { const g = new Organ(), r = new Rng(44); g.as('sac', [0.86, 0.88, 0.78], 0.16, 0.3).ball(V(), 1, 0, 26, 18, (d) => 1 + 0.09 * Math.sin(d.x * 6 + d.y * 3) * Math.sin(d.z * 5) + 0.05 * Math.sin(d.y * 11)); for (let i = 0; i < 26; i++) { const d = V(r.range(-1, 1), r.range(-0.6, 1), r.range(-1, 1)).normalize(); g.as('sac', [0.92, 0.94, 0.86], 0.3, r.next()).tube([d.clone().multiplyScalar(0.9), d.clone().multiplyScalar(1.12), d.clone().multiplyScalar(1.28)], (k) => 0.09 * (1 - 0.75 * k), 5); } for (const [x, y, z, q] of [[0.3, 0.62, 0.42, 0.42], [-0.32, 0.6, 0.2, 0.36], [0.02, 0.72, -0.24, 0.4]] as const) g.as('shell', [0.42, 0.12, 0.5], 1.4, x).ball(V(x, y, z), q, 0, 12, 8); return g.build(); }
/** A tick: a shield, a swollen back, eight legs and nothing to like about it. The big ones are full of somebody else's light. */
function tickGeo(big: boolean) { const g = new Organ(), k = big ? 1 : 0.42, sh: [number, number, number] = [0.2, 0.13, 0.1]; g.as(big ? 'sac' : 'shell', big ? [0.62, 0.5, 0.2] : sh, big ? 1.5 : 0.02, 0.4).ball(V(0, 0.46 * k, -0.35 * k), 0.95 * k, 0, 20, 12, (d) => (big ? 1 : 0.8) * (1 - 0.3 * Math.max(0, -d.y)) * (1 + 0.05 * Math.sin(d.z * 14))); g.as('shell', sh, 0.02).ball(V(0, 0.42 * k, 0.55 * k), 0.55 * k, 0, 14, 9, (d) => 1 - 0.42 * Math.abs(d.y)); g.as('shell', [0.3, 0.16, 0.1], 0.02).tube([V(0, 0.34 * k, 0.9 * k), V(0, 0.22 * k, 1.3 * k), V(0, 0.1 * k, 1.55 * k)], (e) => 0.16 * k * (1 - e * 0.8), 6); g.as('shell', [1, 0.16, 0.06], 5); for (const s of [-1, 1]) { g.ball(V(s * 0.26 * k, 0.62 * k, 0.86 * k), 0.085 * k, 0, 7, 5); g.ball(V(s * 0.4 * k, 0.5 * k, 0.78 * k), 0.05 * k, 0, 6, 4); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = (0.72 - i * 0.36) * k, sp = (0.9 - Math.abs(i - 1.4) * 0.14) * k, dz = (0.5 - i * 0.36) * k; g.as('shell', [0.26, 0.15, 0.1], 0, i * 0.3).tube([V(s * 0.35 * k, 0.4 * k, z), V(s * 0.8 * k, 0.78 * k, z + dz * 0.4), V(s * (0.6 * k + sp * 0.7), 0.5 * k, z + dz), V(s * (0.6 * k + sp), 0, z + dz * 1.3)], (e) => 0.085 * k * (1 - e * 0.7), 6); } return g.build(); }
