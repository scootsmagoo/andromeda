import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../core/math';
import type { Rng } from '../core/rng';
import type { Life } from './life';
import { BEAST_RIG, beastSkin, beastUniforms, type Dress } from './life-beast';
import { buildBeast, type Beast, type Genome } from './life-body';
import { Patch, Species, awake, turnTo, vp, vq, vx, vy, vz, type Hours, type Plan, type Swarm } from './life-core';
import { tangents, type Cell } from './life-mesh';

export type Habitat = 'open' | 'wood' | 'crag' | 'shore' | 'any';
export interface GroundSpec {
  plan: Plan; g: Genome; seed: number; dress: Dress;
  /** Metres per body unit, which is about hip height. */
  size: number;
  group: [number, number];
  /** Chance that a cell holds a group. */
  often: number;
  hours: Hours; habitat: Habitat;
  /** Metres it wants between itself and you. */
  shy: number;
  /** Top speed, as a multiple of a comfortable walk. */
  fast: number;
  curious: boolean; burrows: boolean; hops: boolean;
  /** Size of prey it can manage, or 0 for the peaceful. */
  hunts: number;
  voice: number;
}

interface Beastie {
  x: number; z: number; ox: number; oz: number; dx: number; dz: number; want: number;
  head: number; v: number; phase: number; stride: number; gait: number; graze: number; crouch: number; fold: number; hide: number; yaw: number; up: number;
  s: number; ph: number; shade: number; next: number; busy: boolean;
  sx: number; sz: number; h0: number; ge: number; gn: number; err: number; r: number; seen: boolean;
  p: THREE.Vector3; d: number;
  /** Where the poses are heading, set by `steer`. */
  tGraze: number; tCrouch: number; tYaw: number; tUp: number; tHide: number;
}
type Mood = 'graze' | 'drink' | 'rest' | 'flee' | 'visit' | 'stalk' | 'chase' | 'pant';
export interface Herd extends Patch { rng: Rng; list: Beastie[]; mood: Mood; until: number; gx: number; gz: number; tx: number; tz: number; bored: number; nearCity: boolean; cx: number; cz: number; d: number; prey: { h: Herd; w: Beastie } | null; spook: number }

const WALK = 0.2;

export class Ground extends Species {
  readonly size: number;
  readonly range: number;
  readonly beast: Beast;
  herds: Herd[] = [];
  private near: Swarm | null = null;
  private mid: Swarm | null = null;
  private far: Swarm | null = null;
  private turn = 0;
  private all: { h: Herd; w: Beastie }[] = [];
  private walk: number;
  private leg: number;
  private lod: number;
  constructor(life: Life, readonly spec: GroundSpec, note: string, salt: number) {
    super(life, spec.plan, note, spec.hours, salt);
    this.voice = spec.voice;
    const s = spec.size;
    this.range = clamp(s * 480 + 170, 240, 1700);
    this.size = this.range / 3.5;
    this.beast = buildBeast(spec.g, spec.seed);
    this.leg = spec.g.hip * s;
    // Froude: long legs walk faster, heavier worlds hurry everyone.
    this.walk = Math.sqrt(WALK * Math.max(2.5, life.body.def.gravity) * this.leg) * (spec.g.leg === 'arch' ? 1.2 : 1);
    this.lod = clamp(s * 24, 9, 75);
    const uniforms = beastUniforms(this.beast, life.time);
    const mat = beastSkin(this.beast, spec.dress, s, life.body.lit, life.world.tex.detail, uniforms);
    life.trash.push(mat);
    const depth = life.depthMat('beast', BEAST_RIG, uniforms);
    life.growWith(this.beast.far(), (g) => {
      this.far = life.swarm(g, mat, 130, null, false, 2);
      life.growWith(this.beast.mid(), (d) => {
        this.mid = life.swarm(d, mat, 28, null, false, 2);
        life.growWith(this.beast.near(1), (n) => (this.near = life.swarm(n, mat, 10, depth, false, 2)), () => 1000 + this.closest / this.lod);
      }, () => 500 + this.closest / this.lod);
    }, () => this.closest / this.range);
  }

  protected spawn(c: Cell, rng: Rng) {
    const { spec, life } = this;
    if (!rng.chance(spec.often)) return;
    const [e, n] = tangents(c.dir), R = life.R;
    let dir: THREE.Vector3 | null = null;
    for (let k = 0; k < 4 && !dir; k++) {
      const d = c.dir.clone().multiplyScalar(R).addScaledVector(e, rng.range(-0.42, 0.42) * this.size).addScaledVector(n, rng.range(-0.42, 0.42) * this.size).normalize();
      if (spec.habitat === 'shore') {
        const s = life.shore(d, e, n, rng, this.size * 0.5, rng.range(0.25, 1.1));
        if (s) dir = s;
        else if (k) return;
        continue;
      }
      const stand = life.stand(d);
      if (spec.habitat === 'open' ? stand > 0.42 : spec.habitat === 'wood' ? stand < 0.25 || stand > 0.85 : false) continue;
      const q = life.site(d);
      if (q.h < (life.sea ? 2.5 : -1e9) || q.urban > 0.05 || q.lava > 0.2) continue;
      if (spec.habitat === 'crag' ? q.slope < 0.28 || q.slope > 1.0 : q.slope > 0.42) continue;
      if (life.lush && rng.next() > 0.2 + q.green * 1.3) continue;
      dir = d;
    }
    if (!dir || life.urban(dir) > 0.05) return;
    const h = Object.assign(new Patch(c.key, dir, e, n, R), { rng, list: [] as Beastie[], mood: 'graze' as Mood, until: rng.range(5, 40), gx: 0, gz: 0, tx: 0, tz: 0, bored: 0, nearCity: life.nearCity(dir), cx: 0, cz: 0, d: 1e9, prey: null, spook: 0 });
    const count = rng.int(...spec.group), sp = this.leg * 1.6 + spec.size * spec.g.T * 1.4 + 0.3;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + rng.range(-0.6, 0.6), r = sp * Math.sqrt(i + 0.3) * rng.range(0.8, 1.35), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const young = i > 1 && spec.group[1] > 3 && rng.chance(0.24);
      h.list.push({
        x, z, ox: x, oz: z, dx: 0, dz: 1, want: 0, head: rng.range(0, TAU), v: 0, phase: rng.next(), stride: 0, gait: 0, graze: 0, crouch: 0, fold: 0, hide: 0, yaw: 0, up: 0,
        s: spec.size * (young ? rng.range(0.45, 0.65) : rng.range(0.88, 1.1)), ph: rng.next(), shade: rng.next(), next: rng.range(0, 9), busy: false,
        sx: 0, sz: 0, h0: 0, ge: 0, gn: 0, err: 0, r: 0, seen: false, p: new THREE.Vector3(), d: 1e9, tGraze: 0, tCrouch: 0, tYaw: 0, tUp: 0, tHide: 0,
      });
    }
    this.herds.push(h);
    this.relist();
  }
  protected drop(key: string) {
    this.herds = this.herds.filter((p) => p.key !== key);
    this.relist();
  }
  private relist() {
    this.all = this.herds.flatMap((h) => h.list.map((w) => ({ h, w })));
  }

  /** Fits a plane to the ground under those who have walked off their last one. */
  private feel() {
    const W = this.all, life = this.life;
    for (let k = 0; k < W.length && life.budget >= 3; k++) {
      this.turn = (this.turn + 1) % W.length;
      const { h, w } = W[this.turn]!;
      if (w.seen && Math.abs(w.x - w.sx) + Math.abs(w.z - w.sz) < w.r * 0.55) continue;
      const r = Math.max(w.s * 0.4, 0.12, w.v * 0.16, Math.min(w.d, 1500) * 0.004), old = this.ground(w);
      const x = w.x + Math.sin(w.head) * w.v * 0.12, z = w.z + Math.cos(w.head) * w.v * 0.12;
      const a = life.height(h.dirAt(x + r, z, vq)), b = life.height(h.dirAt(x - r * 0.5, z + r * 0.866, vq)), c = life.height(h.dirAt(x - r * 0.5, z - r * 0.866, vq));
      w.sx = x; w.sz = z; w.r = r;
      w.h0 = (a + b + c) / 3; w.ge = (a - (b + c) / 2) / (1.5 * r); w.gn = (b - c) / (1.732 * r);
      if (w.seen) w.err = clamp(old - (w.h0 + w.ge * (w.x - x) + w.gn * (w.z - z)), -w.s * 0.5, w.s * 0.5);
      w.seen = true;
    }
  }
  private ground(w: Beastie) {
    return w.h0 + w.ge * (w.x - w.sx) + w.gn * (w.z - w.sz) + w.err;
  }

  /** What the group as a whole has decided. A few times a second is plenty. */
  private think(h: Herd, dt: number) {
    const { spec, life } = this, me = life.player, rng = h.rng, on = awake(spec.hours, life.mu);
    let cx = 0, cz = 0;
    for (const w of h.list) { cx += w.x; cz += w.z; }
    h.cx = cx / h.list.length; h.cz = cz / h.list.length;
    const px = h.x(me.p), pz = h.z(me.p), lead = h.list[0]!;
    let near = 1e9;
    for (const w of h.list) near = Math.min(near, Math.hypot(w.x - px, w.z - pz));
    h.d = near;
    h.until -= dt; h.bored -= dt; h.spook -= dt;
    const low = Math.abs(me.r - life.R - lead.h0), flying = low > 5 + this.leg;
    // A ship is a very large, very loud bird of prey.
    const shy = low < 90 ? spec.shy * (flying ? 3 : 1) + Math.min(me.speed, 40) * (flying ? 1.6 : 0.5) : 0;
    const flee = (x: number, z: number, t: number) => {
      h.mood = 'flee'; h.tx = x; h.tz = z; h.until = t; h.prey = null;
    };
    if (spec.curious && !flying && me.speed < 4.5 && low < 12) {
      if (h.mood !== 'visit' && h.mood !== 'flee' && h.bored < 0 && near < 48 && on > 0.3) { h.mood = 'visit'; h.until = rng.range(18, 45); }
    } else if (near < shy) flee(px, pz, rng.range(2.5, 5));
    if (h.mood === 'visit') {
      h.gx = px; h.gz = pz;
      if (h.until < 0 || near > 70) { h.mood = 'graze'; h.bored = rng.range(35, 90); h.until = 0; }
    }
    // Something with better teeth.
    if (!spec.hunts) for (const k of life.hunters) {
      if (k.h.mood !== 'chase' && !(k.h.mood === 'stalk' && rng.chance(0.03))) continue;
      const x = h.x(k.w.p), z = h.z(k.w.p);
      if (Math.hypot(x - h.cx, z - h.cz) < 30 + spec.size * 12) flee(x, z, rng.range(3, 6));
    }
    if (h.mood === 'stalk' || h.mood === 'chase') {
      const q = h.prey, w = q && q.h.list.length ? q.w : null;
      if (!w || !w.seen) { h.mood = 'graze'; h.until = 5; h.prey = null; return; }
      h.gx = h.x(w.p); h.gz = h.z(w.p);
      const d = Math.hypot(h.gx - lead.x, h.gz - lead.z);
      if (h.mood === 'stalk' && (d < 9 + spec.size * 7 || q!.h.mood === 'flee')) { h.mood = 'chase'; h.until = rng.range(8, 13); }
      else if (h.mood === 'stalk' && (h.until < 0 || d > 260)) { h.mood = 'graze'; h.until = rng.range(8, 20); }
      else if (h.mood === 'chase' && (h.until < 0 || d < spec.size * 1.1)) { h.mood = 'pant'; h.until = rng.range(12, 26); h.gx = lead.x; h.gz = lead.z; }
      return;
    }
    if (h.until > 0) return;
    // Pick something to do next.
    if (on < 0.35) { h.mood = 'rest'; h.until = rng.range(10, 30); return; }
    if (spec.hunts && h.mood !== 'pant' && this.pickPrey(h)) { h.mood = 'stalk'; h.until = rng.range(40, 80); return; }
    if (h.mood === 'flee') { h.gx = h.cx; h.gz = h.cz; for (const w of h.list) w.next = Math.min(w.next, 2); }
    h.mood = 'graze';
    h.until = rng.range(14, 45);
    let a = rng.range(0, TAU), r = rng.chance(0.35) ? 0 : rng.range(0.1, 0.32) * this.size;
    // Thirst has a nose: look a little further afield for water.
    if (life.sea && lead.h0 < 30 && rng.chance(0.5)) for (let i = 0, b = a; i < 5; i++, b += 1.26) {
      const q = 0.5 * this.size;
      if (life.height(h.dirAt(h.cx + Math.cos(b) * q, h.cz + Math.sin(b) * q, vq)) < 0.5) { a = b; r = q; break; }
    }
    const gx = clamp(h.cx + Math.cos(a) * r, -this.size, this.size), gz = clamp(h.cz + Math.sin(a) * r, -this.size, this.size);
    h.dirAt(gx, gz, vq);
    if (h.nearCity && life.urban(vq) > 0.02) return;
    if (spec.habitat !== 'wood' && life.stand(vq) > 0.6) return;
    const y = life.height(vq);
    if (life.sea && y < 1.2 && spec.habitat !== 'shore') {
      // Found water. Walk to the edge and have some.
      let lo = 0, hi = 1;
      for (let i = 0; i < 7; i++) {
        const m = (lo + hi) / 2;
        if (life.height(h.dirAt(lerp(h.cx, gx, m), lerp(h.cz, gz, m), vq)) > 0.12) lo = m; else hi = m;
      }
      h.gx = lerp(h.cx, gx, lo); h.gz = lerp(h.cz, gz, lo);
      h.tx = gx; h.tz = gz;
      h.mood = 'drink'; h.until = rng.range(35, 60);
      return;
    }
    if (Math.abs(y - lead.h0) > (spec.habitat === 'crag' ? 0.9 : 0.4) * r + 2) return;
    h.gx = gx; h.gz = gz;
  }
  private pickPrey(h: Herd): boolean {
    let best = 190, got: Herd['prey'] = null;
    for (const s of this.life.grazers) {
      if (s === this || s.spec.size * s.spec.g.hip > this.spec.hunts || s.spec.size < this.spec.size * 0.25) continue;
      for (const k of s.herds) {
        const x = h.x(k.o) + k.cx, z = h.z(k.o) + k.cz, d = Math.hypot(x - h.cx, z - h.cz);
        if (d > best) continue;
        const w = k.list[k.list.length - 1]!;
        if (w.seen) { best = d; got = { h: k, w }; }
      }
    }
    h.prey = got;
    return !!got;
  }

  /** Where one animal wants to go, given the group's mood and its neighbours. */
  private steer(h: Herd, w: Beastie, dt: number) {
    const { spec, life, walk } = this, m = h.mood, rng = h.rng;
    let dx = 0, dz = 0, want = 0, down = 0, crouch = 0, look = 0, up = 0, hide = 0;
    const px = h.x(life.player.p) - w.x, pz = h.z(life.player.p) - w.z, pd = Math.hypot(px, pz) || 1;
    w.next -= dt;
    const seek = (x: number, z: number, stop: number, v: number) => {
      dx = x - w.x; dz = z - w.z;
      const d = Math.hypot(dx, dz) || 1;
      dx /= d; dz /= d;
      want = d > stop ? v * smoothstep(stop * 0.6, stop * 1.8 + v * 0.3, d) + v * 0.15 : 0;
      return d;
    };
    if (m === 'flee') {
      dx = w.x - h.tx; dz = w.z - h.tz;
      const d = Math.hypot(dx, dz) || 1;
      dx = dx / d + (h.cx - w.x) * 0.012; dz = dz / d + (h.cz - w.z) * 0.012;
      const wob = Math.sin(life.time.value * (0.8 + w.ph) + w.ph * 50) * 0.35;
      [dx, dz] = [dx - dz * wob, dz + dx * wob];
      want = walk * spec.fast * (0.82 + 0.18 * w.ph) * smoothstep(0, 1, 1.1 - w.ph * 0.4);
      w.busy = false;
      up = 0.4;
      if (spec.burrows && d < spec.shy * 0.9) hide = 1;
    } else if (m === 'chase') {
      // Spread out a little and aim ahead.
      const lead = h.prey ? Math.min(1, h.prey.w.v * 0.05) : 0, a = h.prey ? h.prey.w.head : 0;
      seek(h.gx + Math.sin(a) * lead * 6 + w.ox * 0.35, h.gz + Math.cos(a) * lead * 6 + w.oz * 0.35, w.s * 0.9, walk * spec.fast);
      want = Math.max(want, walk * spec.fast * 0.6);
    } else if (m === 'stalk') {
      const d = seek(h.gx + w.ox, h.gz + w.oz, w.s, walk * 0.62);
      const c = smoothstep(75, 28, d);
      want = lerp(walk * 0.95, walk * 0.42, c); crouch = 0.3 * c;
      // Freeze now and then, one paw at a time.
      if (c > 0.5 && Math.sin(life.time.value * 0.6 + w.ph * 9) > 0.72) want = 0;
      up = -0.5;
    } else if (m === 'visit') {
      const a = w.ph * TAU + Math.sin(life.time.value * 0.07 + w.ph * 20) * 0.8, r = 2.2 + w.s * 2.2 + w.ph * 2.5;
      const d = seek(h.gx + Math.cos(a) * r, h.gz + Math.sin(a) * r, 0.5 + w.s, walk * 1.05);
      if (d > 14) want = walk * 2.2;
      if (pd < 1.2 + w.s) { dx = -px / pd; dz = -pz / pd; want = walk; }
    } else if (m === 'rest') {
      crouch = Math.min(1, 0.85 + 0.3 * w.ph);
      if (spec.burrows) hide = 1;
    } else if (m === 'pant') {
      crouch = w.ph < 0.6 ? 0.92 : 0;
    } else if (m === 'drink') {
      const sx = h.tx - h.gx, sz = h.tz - h.gz, sl = Math.hypot(sx, sz) || 1, row = (w.ph - 0.5) * h.list.length * this.leg * 1.5;
      const d = seek(h.gx - (sz / sl) * row, h.gz + (sx / sl) * row, this.leg * 0.45, walk * 0.8);
      if (w.seen && this.ground(w) < 0.12 + this.leg * 0.04 || want < 0.01) {
        want = 0; dx = sx / sl; dz = sz / sl;
        if (Math.abs(turnTo(w.head, Math.atan2(dx, dz))) > 0.4) want = 0.02 * walk;
        else down = Math.sin(life.time.value * 0.19 + w.ph * 40) > -0.6 ? 1 : 0;
      } else if (d > 30) want *= 1.3;
    } else {
      if (w.next < 0) {
        w.busy = !w.busy || spec.group[1] === 1;
        w.next = w.busy ? rng.range(5, 18) : rng.range(2, 7);
        if (rng.chance(0.5)) {
          // Shuffle to a fresh patch of grass.
          const a = rng.range(0, TAU), r = (this.leg * 1.7 + 0.5) * Math.sqrt(h.list.length) * rng.range(0.4, 1.8);
          w.ox = Math.cos(a) * r; w.oz = Math.sin(a) * r;
        }
      }
      const d = seek(h.gx + w.ox, h.gz + w.oz, 0.35 * w.s + 0.15, walk * (0.5 + 0.25 * w.ph));
      if (d > this.size * 0.12) want = walk * 0.9;
      down = w.busy && want < walk * 0.2 && !spec.hunts ? 1 : 0;
      if (h.list.length > 2 && w.ph < 0.16 && want < 0.05 * walk) crouch = 0.95;
      if (spec.hunts && w.ph < 0.5 && want < 0.05 * walk) crouch = 0.95;
    }
    // Company, at a polite distance.
    const wide = spec.g.leg === 'arch' ? 0.8 : 0.35 + spec.g.T * 0.42, mine = w.s * wide;
    for (const q of h.list) {
      if (q === w) continue;
      const ax = w.x - q.x, az = w.z - q.z, r = mine + q.s * wide, d2 = ax * ax + az * az;
      if (d2 > r * r || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), k = (1 - d / r) * 2.4;
      dx += (ax / d) * k; dz += (az / d) * k;
      if (crouch < 0.5) want = Math.max(want, walk * 0.4 * (1 - d / r) + 0.05 * walk);
    }
    // Heads up when something is close, but not yet close enough to leave.
    const wary = m === 'visit' ? 1 : m === 'rest' || m === 'chase' || m === 'stalk' ? 0 : smoothstep(spec.shy * 2.6, spec.shy * 1.5, pd) * (Math.abs(life.player.r - life.R - w.h0) < 60 ? 1 : 0);
    if (wary > 0.3) { down = 0; up = Math.max(up, wary); if (crouch > 0.5 && pd < spec.shy * 1.5) crouch = 0; look = clamp(turnTo(w.head, Math.atan2(px, pz)), -1.15, 1.15) * wary; }
    // The lie of the land.
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const rise = dx * w.ge + dz * w.gn, g = Math.hypot(w.ge, w.gn), limit = spec.habitat === 'crag' ? 1.1 : 0.55, y = this.ground(w);
    if (want > 0 && g > limit) {
      // Too steep: follow the contour and drift downhill.
      const s = dx * -w.gn + dz * w.ge > 0 ? 1 : -1;
      dx = (-w.gn / g) * s - (w.ge / g) * 0.45; dz = (w.ge / g) * s - (w.gn / g) * 0.45;
    }
    want *= 1 - 0.5 * smoothstep(0.1, 0.8, Math.abs(rise));
    const wade = spec.habitat === 'shore' ? -0.3 : 0.02;
    if (life.sea && w.seen && y < wade - (m === 'flee' ? this.leg * 0.25 : 0)) { const k = g || 1; dx = w.ge / k + dx * 0.3; dz = w.gn / k + dz * 0.3; want = Math.max(want, walk * 0.7); down = 0; crouch = 0; }
    if (spec.habitat === 'shore' && y > 2.2 && m !== 'flee') { const k = g || 1; dx = -w.ge / k; dz = -w.gn / k; want = Math.max(want, walk * 0.5); }
    if (h.nearCity && want > 0) {
      h.dirAt(w.x + dx * 12, w.z + dz * 12, vq);
      if (life.urban(vq) > 0.05) { dx = -dx; dz = -dz; h.gx = h.cx; h.gz = h.cz; }
    }
    w.dx = dx; w.dz = dz; w.want = want;
    w.tGraze = down; w.tCrouch = want > 0.1 * walk && m !== 'stalk' ? 0 : crouch; w.tYaw = look; w.tUp = up; w.tHide = hide;
  }

  update(dt: number, _time: number, f: THREE.Vector3) {
    dt = Math.min(dt, 0.1);
    this.feel();
    const { spec, life, walk } = this, side = spec.g.leg === 'arch', frame = life.frame;
    let i = 0, j = 0, k = 0, id = 0, closest = 1e9;
    for (let q = 0; q < this.herds.length; q++) {
      const h = this.herds[q]!, every = h.d < 200 ? 6 : 14;
      if ((frame + q) % every === 0) this.think(h, dt * every);
      for (const w of h.list) {
        id++;
        if (!w.seen) continue;
        const step = w.d < 120 ? 3 : w.d < 400 ? 8 : 16;
        if ((frame + id) % step === 0) this.steer(h, w, dt * step);
        // Turn, then go: nobody walks sideways except those built for it.
        const go = w.want > 0.001, aim = Math.atan2(w.dx, w.dz) - (side ? (w.ph > 0.5 ? 1 : -1) * Math.PI / 2 : 0), da = go ? turnTo(w.head, aim) : 0;
        const rate = (1.5 + 1.6 * (w.v / walk) * 0.5) / Math.sqrt(0.4 + this.leg * 0.6), dh = clamp(da * 2.6, -rate, rate) * dt;
        w.head += dh;
        const vt = go ? w.want * (0.2 + 0.8 * Math.max(0, Math.cos(da))) * (w.crouch > 0.5 && spec.plan !== 'hunter' ? 0.1 : 1) : 0;
        w.v += clamp(vt - w.v, -walk * 4 * dt, walk * (w.want > walk * 1.5 ? 3.2 : 1.6) * dt);
        const way = w.head + (side ? (w.ph > 0.5 ? 1 : -1) * Math.PI / 2 : 0);
        w.x += Math.sin(way) * w.v * dt; w.z += Math.cos(way) * w.v * dt;
        // Stride grows with speed; cadence follows from it, so feet stay where they were put.
        const n = w.v / walk;
        const run = smoothstep(1.5, 2.3, n), full = this.beast.stride * (side ? 1 : lerp(0.92, spec.g.leg === 'column' ? 1.25 : 2.1, run));
        const stride = full * Math.min(1, Math.sqrt(n / lerp(0.75, spec.fast * 0.8, run)) + 0.04);
        const pivot = Math.abs(dh) / Math.max(dt, 1e-4) * 0.3 * (1 - Math.min(1, n * 3));
        w.stride += ((w.v > 0.02 * walk ? stride : pivot > 0.02 ? 0.12 : 0) - w.stride) * damp(9, dt);
        w.phase += dt * (w.v / (Math.max(w.stride, 0.08) * w.s) + pivot * 2.2) * (side && w.ph > 0.5 ? -1 : 1);
        w.gait += (run - w.gait) * damp(5, dt);
        w.graze += (w.tGraze * (n < 0.35 ? 1 : 0) - w.graze) * damp(w.tGraze ? 1.1 : 2.2, dt);
        w.crouch += (w.tCrouch - w.crouch) * damp(w.want > walk ? 5 : 1.1, dt);
        w.yaw += (w.tYaw - w.yaw) * damp(3, dt);
        w.up += (w.tUp - w.up) * damp(3, dt);
        w.hide += (w.tHide - w.hide) * damp(w.tHide ? 5 : 1.2, dt);
        w.err *= 1 - damp(6, dt);
        let y = this.ground(w);
        if (spec.hops) {
          const t = w.phase - Math.floor(w.phase), b = Math.max(0, Math.sin((t - 0.38) * TAU * 0.81)) * (t > 0.38 ? 1 : 0) * Math.min(1, w.stride * 1.2);
          y += b * w.s * (0.12 + 0.3 * run); w.fold = b * 0.8;
        }
        h.at(w.x, w.z, y - w.hide * w.s * (this.beast.top + 0.1), w.p);
        w.d = w.p.distanceTo(f);
        closest = Math.min(closest, w.d);
        const s = w.s * smoothstep(this.range, this.range * 0.88, w.d);
        if (s <= 0 || w.hide > 0.97) continue;
        // Instances are not culled for us. The margin is wide, as the camera may turn before the next update.
        if (w.d > 60 && vq.copy(w.p).sub(f).dot(life.gaze) < w.d * 0.3) continue;
        const sn = Math.sin(w.head), cs = Math.cos(w.head);
        vy.copy(w.p).normalize();
        vz.copy(h.e).multiplyScalar(sn).addScaledVector(h.n, cs);
        vx.crossVectors(vy, vz).normalize();
        vz.crossVectors(vx, vy);
        vp.copy(w.p);
        const near = this.near && w.d < this.lod && i < this.near.max ? this.near : this.mid && w.d < this.lod * 3.4 && k < this.mid.max ? this.mid : this.far;
        if (!near) continue;
        const at = near === this.near ? i++ : near === this.mid ? k++ : j++;
        if (at >= near.max) continue;
        life.put(near, at, s, w.phase % 1024, w.stride, clamp(w.graze, 0, 1), w.ph);
        // Model right is west of north when facing north.
        near.more[0]!.setXYZW(at, w.yaw, w.crouch, spec.hops ? Math.min(1, w.stride * 1.4) * 0.8 : w.gait, w.fold);
        near.more[1]!.setXYZW(at, clamp(w.gn * sn - w.ge * cs, -1, 1), clamp(w.ge * sn + w.gn * cs, -1, 1), w.up, w.shade);
      }
    }
    this.closest = closest;
    if (this.near) life.flush(this.near, i);
    if (this.mid) life.flush(this.mid, k);
    if (this.far) life.flush(this.far, j);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const { w } of this.all) if (w.seen && w.d < this.range * 0.9 && w.hide < 0.5) cb(w.p);
  }
}
