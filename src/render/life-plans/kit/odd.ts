import * as THREE from 'three';
import { clamp, hsl, mixRgb, smoothstep } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { dread, natureOf, words, type Nature } from '../../../universe/temperament';
import type { Life } from '../../life';
import { dress } from '../../life-beast';
import { genome, heritage } from '../../life-body';
import { awake, vp, vq, vx, vy, vz, type BodyCall, type Coat, type Swarm } from '../../life-core';
import { Ground, type Beastie, type GroundSpec, type Herd } from '../../life-ground';
import { Clay } from './clay';
import type { Birthplace, Herding, LifePlan, OddSpec } from './plan';
import { Pose, Stance, t3 } from './pose';
import { BONES, boneTexture, planSkin, type Hide } from './skin';

const A = new THREE.Vector3(), at = new THREE.Vector3(), NEAR = 14, FAR = 46;
/** Everything that follows from what was written down. */
export function raise(plan: LifePlan, o: OddSpec) { const w: Birthplace = { ...o.w, coat: o.hide.coat, hide: o.hide, size: (a, b) => (a + b) / 2 }; return plan.genes(new Rng(o.seed), w); }

/** Draws up one species for a world: numbers only, and the same ones every time. */
export function draft(plan: LifePlan, seed: number, w: Birthplace, danger: Life['danger'], lush: boolean, first: boolean): { spec: GroundSpec; genes: unknown; note: string; most?: [number, number] } {
  const r = new Rng(hash32(seed, 0xb0d)), odd: OddSpec = { id: plan.id, seed: r.seed(), hide: w.hide, w: { type: w.type, glow: w.glow, flora: w.flora, rock: w.rock, sand: w.sand, gravity: w.gravity }, ride: !!plan.saddle };
  const g = plan.genes(new Rng(odd.seed), w), f = plan.form(g, r, w), b = f.bulk; odd.hide = { ...w.hide, ...f.hide };
  const H = heritage(r), G = genome(b.arche, H, r); Object.assign(G, { T: b.T, hip: b.hip, rear: 1, chest: [b.wide, b.deep], belly: [b.wide, b.deep], rump: [b.wide, b.deep], dome: b.shell ? 1 : 0, hump: 0 });
  const spec: GroundSpec = { plan: 'herd', g: G, seed: r.seed(), dress: dress(H, odd.hide.coat, r, 0), size: f.size, group: f.group, often: f.often, hours: f.hours ?? 'any', habitat: f.habitat ?? 'any', shy: f.shy ?? 8, fast: f.fast ?? 4, curious: !!f.curious, burrows: false, hops: false, hunts: 0, voice: f.voice ?? 0.3, odd, young: !!f.young, wade: f.wade };
  // Its kind is its own affair; the distances and the nerves that go with it are worked out as they are for everybody.
  const kind = r.weighted(f.temper.filter(([k]) => danger !== 'calm' || (k !== 'territorial' && k !== 'ambusher' && k !== 'predator')) as [Nature['kind'], number][]), N = natureOf(spec.seed, { arche: b.arche, size: Math.min(4, f.size), hunts: 0, first: false, lush }, danger), k = Math.sqrt(Math.min(6, f.size)); void first;
  N.kind = kind; N.bold = danger !== 'calm' && (kind === 'territorial' || kind === 'ambusher' || kind === 'predator'); N.night = N.bold && danger === 'night';
  N.warn = Math.round(kind === 'territorial' ? 17 + 7 * k : kind === 'defensive' ? 7 + 4 * k : kind === 'ambusher' ? 0 : 6 + 3 * k); N.strike = Math.round(kind === 'territorial' ? N.warn * 0.6 : kind === 'defensive' ? 2.4 + 1.6 * k : kind === 'ambusher' ? 5 + 1.5 * k : 2); spec.nature = N;
  return { spec, genes: g, most: f.most, note: `${words(N)} ${dread(N)} ${r.pick(plan.notes)}`.replace(/  +/g, ' ') };
}
/** A coat and its manners for a world, from its own colours. */
export function hideOf(r: Rng, coat: Coat): Hide { return { coat, flush: mixRgb(coat.glow, [0.7, 0.16, 0.06], r.range(0.2, 0.7)), pattern: r.int(0, 4), fine: r.range(0.8, 1.5), strong: r.range(0.6, 1), kind: r.pick(['fur', 'hide', 'hide', 'scale'] as const), pupil: r.int(0, 2), seed: r.next() }; }
export { hsl };

/** A species with a body plan of its own. `Ground` gives it its wits and its weight; the plan gives it its shape and its habits. */
export class Odd extends Ground {
  readonly genes: any; private tex: THREE.DataTexture; private pose: Pose; private lineN = 0; private bones: number; private close: Swarm | null = null; private wide: Swarm | null = null; private nc = 0; private nw = 0; private of = new WeakMap<Beastie, { S: Stance; m: Float32Array; frame: number }>(); private hitsAt: ReturnType<LifePlan['hits']>; private lodAt: number; private herding: Herding; private cur!: Herd; private most: [number, number];
  /** Those drawn this frame and near enough to hear. */ readonly heard: { S: Stance; w: Beastie; h: Herd }[] = [];
  constructor(life: Life, readonly kin: LifePlan, spec: GroundSpec, genes: unknown, note: string, salt: number, most?: [number, number]) {
    super(life, spec, note, salt); this.genes = genes; const B = kin.bones(genes), o = spec.odd!; this.bones = B.length; this.pose = new Pose(B); this.hitsAt = kin.hits(genes); this.most = most ?? [NEAR, FAR];
    const lines = this.most[0] + this.most[1]; this.tex = boneTexture(this.bones, lines); life.trash.push(this.tex); this.lodAt = clamp(spec.size * 26, 16, 90);
    const { mat, uniforms } = planSkin(o.hide, spec.size, life.body.lit, life.world.tex.detail, life.time, this.tex); life.trash.push(mat); const depth = life.depthMat('plan', BONES, uniforms);
    const make = (far: boolean) => { const c = new Clay(far, o.hide.coat.a); kin.build(c, genes); return c.fire(kin.cell ?? 0.04); }, self = this, later = (far: boolean) => (function* () { return yield* make(far); })();
    life.growWith(later(true), (g) => { self.wide = life.swarm(g, mat, this.most[1], null, false); life.growWith(later(false), (n) => (self.close = life.swarm(n, mat, this.most[0], depth, false)), () => this.within(this.lodAt * 1.7 + 15, 600 + this.closest / this.lodAt)); }, () => this.within(this.range * 1.1, 0.02 + this.closest / this.range));
    this.herding = { w: null!, h: null!, S: null!, life, dt: 0, walk: 1, spec, px: 0, pz: 0, pd: 0, seek: (x, z, stop, v) => { const w = this.herding.w; let dx = x - w.x, dz = z - w.z; const d = Math.hypot(dx, dz) || 1; w.dx = dx /= d; w.dz = dz /= d; w.want = d > stop ? Math.min(v, v * smoothstep(0, 1, (d - stop) / (v * 0.5 + 0.3)) + v * 0.12) : 0; return d; } };
  }
  /** Whose pose each line of the texture holds, and whether the card has yet to be told. */ private rows: (Beastie | null)[] = []; private fresh = false; private beats = 0;
  get drawn() { return !!(this.close || this.wide); }
  get mesh() { return null; }
  private keep(w: Beastie) { let q = this.of.get(w); if (!q) { const S = new Stance(); S.s = w.s; S.ph = w.ph; S.shade = w.shade; S.walk = this.pace; S.dash = this.pace * this.spec.fast; S.high = (x, z) => { const h = this.cur; if (w.d < 40 + w.s * 12 && this.life.budget > 2) return this.life.height(h.dirAt(x, z, at)); return w.h0 + w.ge * (x - w.sx) + w.gn * (z - w.sz) + w.err; }; q = { S, m: new Float32Array(this.bones * 12), frame: 0 }; this.of.set(w, q); this.kin.begin?.(S, this.genes); } return q; }
  private own = (w: Beastie) => this.keep(w).S;
  /** What one of them is doing with itself. */ stance(w: Beastie): Stance { return this.keep(w).S; }

  protected override think(h: Herd, dt: number) { super.think(h, dt); this.kin.think?.(h, this.life, dt, this.genes); }
  protected override steer(h: Herd, w: Beastie, dt: number) {
    super.steer(h, w, dt); if (w.rein || !this.kin.steer) return;
    const q = this.herding, me = this.life.player.p; this.cur = h; q.w = w; q.h = h; q.S = this.keep(w).S; q.dt = dt; q.walk = this.pace; q.px = h.x(me) - w.x; q.pz = h.z(me) - w.z; q.pd = Math.hypot(q.px, q.pz); this.kin.steer(q, this.genes);
  }
  protected override show(h: Herd, w: Beastie, s: number): boolean {
    const life = this.life, near = !!this.close && w.d < this.lodAt && this.nc < this.most[0], sw = near ? this.close! : this.wide; if (!sw || (!near && this.nw >= this.most[1])) return true;
    const q = this.keep(w), S = q.S, back = w.d > 12 + w.s * 3 && A.copy(w.p).sub(life.player.p).dot(life.gaze) < -0.1 * w.d, every = back ? 7 : w.d < this.lodAt * 0.6 ? 1 : w.d < this.lodAt * 1.6 ? 2 : w.d < this.lodAt * 3 ? 3 : w.d < this.lodAt * 6 ? 6 : 14, line = this.lineN++; this.cur = h;
    if (!q.frame || life.frame - q.frame >= every) {
      const t = life.time.value, dt = clamp(t - S.t, 0, 0.1), me = life.player.p; q.frame = life.frame; S.dt = q.frame ? dt : 0; S.t = t; const was = S.head; S.x = w.x; S.z = w.z; S.head = w.head; if (dt > 0) S.spin += (clamp((((w.head - was + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / dt, -4, 4) - S.spin) * Math.min(1, dt * 8); S.v = w.v; S.y = vp.length() - life.R;
      S.down = clamp(w.graze, 0, 1); S.low = clamp(w.crouch, 0, 1); S.hide = w.hide; S.up = w.up; S.look = w.yaw; S.flinch = w.flinch; S.limp = w.fall ? Math.min(1, S.limp + dt * 4) : Math.max(0, S.limp - dt * 2); S.dark = smoothstep(0.1, -0.08, life.mu);
      S.sun.set(life.sun.dot(h.e), life.sun.dot(h.dir), life.sun.dot(h.n)); S.px = h.x(me) - w.x; S.pz = h.z(me) - w.z; S.pd = w.d; S.mood = w.fall ? 'afraid' : h.mood === 'flee' ? 'afraid' : h.hot || h.wrath > 0 ? 'cross' : h.mood === 'rest' && awake(this.hours, life.mu) < 0.35 ? 'asleep' : h.mood === 'visit' ? 'keen' : w.up > 0.4 ? 'wary' : 'calm';
      S.flush += ((S.mood === 'cross' ? 1 : S.mood === 'afraid' ? 0.45 : S.mood === 'keen' ? 0.25 : 0) - S.flush) * Math.min(1, dt * 3); S.glow = 1;
      S.tick++; this.kin.pose(this.pose, S, this.genes); q.m.set(this.pose.m); this.rows[line] = null;
    }
    // Only what has changed is written, and most frames nothing far off has.
    if (this.rows[line] !== w) { this.rows[line] = w; (this.tex.image.data as Float32Array).set(q.m, line * this.bones * 12); this.fresh = true; }
    const i = near ? this.nc++ : this.nw++; life.put(sw, i, s, line, S.glow, clamp(S.flush + w.flinch * 0.6, 0, 1), w.ph); if (w.d < 110) this.heard.push({ S, w, h }); return true;
  }
  protected override step(dt: number, time: number, f: THREE.Vector3, every: number) {
    this.lineN = this.nc = this.nw = 0; this.heard.length = 0; this.beats++; if (this.kin.march && dt > 0) for (const h of this.herds) if (h.d < 500) { const n = h.d < 200 || every > 1 ? 1 : 3; if ((this.beats + Math.floor(h.o.x)) % n) continue; this.cur = h; this.kin.march(h, this.life, Math.min(dt * n, 0.1), this.genes, this.own); } super.step(dt, time, f, every); if (this.fresh) { this.tex.needsUpdate = true; this.fresh = false; }
    if (this.close) this.life.flush(this.close, this.nc); if (this.wide) this.life.flush(this.wide, this.nw);
  }
  /** Where a resting point of bone `i` is, planet axes. */
  spot(h: Herd, w: Beastie, i: number, p: readonly [number, number, number], out: THREE.Vector3) {
    const m = this.keep(w).m, o = i * 12, c = Math.cos(w.head), s = Math.sin(w.head), k = w.s, x = (m[o]! * p[0] + m[o + 1]! * p[1] + m[o + 2]! * p[2] + m[o + 3]!) * k, y = (m[o + 4]! * p[0] + m[o + 5]! * p[1] + m[o + 6]! * p[2] + m[o + 7]!) * k, z = (m[o + 8]! * p[0] + m[o + 9]! * p[1] + m[o + 10]! * p[2] + m[o + 11]!) * k;
    return out.copy(w.p).addScaledVector(h.dir, w.fall ? y * 0.4 + w.fall.air : y).addScaledVector(h.e, z * s - x * c).addScaledVector(h.n, z * c + x * s);
  }
  override bodies(cb: BodyCall, _fine = false) {
    for (const h of this.herds) for (const list of [h.list, h.fallen]) for (const w of list) {
      if (!w.seen || w.d > 700 || w.hide > 0.8 || !this.of.get(w)?.frame) continue;
      for (const [b, p, r, soft] of this.hitsAt) cb(this.spot(h, w, b, p, A).clone(), null, 0, r * w.s, (damage, dir) => this.hurt(h, w, damage * (w.fall ? 1 : soft ?? 1), dir), w);
    }
  }
  override skull(h: Herd, w: Beastie, out: THREE.Vector3) { const q = this.hitsAt[0]!; return this.of.get(w)?.frame ? this.spot(h, w, q[0], q[1], out) : super.skull(h, w, out); }
  override posts(w: Beastie, put: (x: number, z: number, r: number) => void) { if (!this.kin.solid || w.fall) return false; this.kin.solid(this.keep(w).S, this.genes, put); return true; }
  override height(w: Beastie) { return this.kin.tall && !w.fall ? this.kin.tall(this.keep(w).S, this.genes) * w.s : null; }
  override get rides() { return !!this.kin.saddle; }
}
void vq; void vx; void vy; void vz; void t3;
