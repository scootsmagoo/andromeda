import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../core/math';
import type { Rng } from '../core/rng';
import { lifeOf, massOf, scared, soft, type Nature } from '../universe/temperament';
import type { Life } from './life';
import { BEAST_RIG, beastSkin, beastUniforms, type Dress } from './life-beast';
import { buildBeast, type Beast, type Genome } from './life-body';
import { Patch, Species, awake, turnTo, vp, vq, vx, vy, vz, type BodyCall, type Hours, type Plan, type Swarm, type Wound } from './life-core';
import { tangents, type Cell } from './life-mesh';
import type { OddSpec } from './life-plans/kit/plan';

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
  /** What it is like. Those written down before anybody asked have none, and do as they always did. */ nature?: Nature;
  /** A body plan of its own (life-plans/), whether there are young about, and how high over the sea a shore one stays, metres. */ odd?: OddSpec; young?: boolean; wade?: [number, number];
}

/** Somebody else has its attention: `Ground` still walks it about and draws it, but this says where, in the group's own map. */
export interface Rein { dx: number; dz: number; want: number; down: number; crouch: number; look: number; up: number; /** 0 to 1, into the ground. */ hide?: number }
export interface Beastie {
  x: number; z: number; ox: number; oz: number; dx: number; dz: number; want: number;
  head: number; v: number; phase: number; stride: number; gait: number; graze: number; crouch: number; fold: number; hide: number; yaw: number; up: number;
  s: number; ph: number; shade: number; next: number; busy: boolean;
  sx: number; sz: number; h0: number; ge: number; gn: number; err: number; r: number; seen: boolean;
  p: THREE.Vector3; d: number;
  /** Where the poses are heading, set by `steer`. */
  tGraze: number; tCrouch: number; tYaw: number; tUp: number; tHide: number;
  /** Busy showing somebody the way: not to be held, fed or climbed on. */ led?: boolean;
  hp: number; /** Fades after a hit. */ flinch: number;
  /** Dead, and still subject to physics. */
  fall: Tumble | null;
  rein?: Rein | null;
  /** Kilograms. */ mass: number;
  /** Feet off the ground on purpose, metres; and nose up, radians. */ lift: number; tip: number;
  /** Seconds of walking badly left. */ lame: number;
}
/** A carcass on its way to lying still: speeds along the map and up, height off the ground, and how far it has rolled. */
interface Tumble { t: number; x: number; z: number; up: number; air: number; roll: number; spin: number; /** Turning on the spot, and end over end. */ yaw: number; pitch: number; nod: number; /** Only knocked down: gets up again after so many seconds. */ wake: number }
type Mood = 'charge' | 'graze' | 'drink' | 'rest' | 'flee' | 'visit' | 'stalk' | 'chase' | 'pant';
export interface Herd extends Patch { owner: Ground; rng: Rng; list: Beastie[]; /** Those who will not be getting up. */ fallen: Beastie[]; /** Seconds until it may bite again. */ bite: number; mood: Mood; until: number; gx: number; gz: number; tx: number; tz: number; bored: number; nearCity: boolean; cx: number; cz: number; d: number; prey: { h: Herd; w: Beastie } | null; spook: number; /** Seconds for which it will not mind the player. */ calm?: number;
  /** Seconds for which it remembers having been hurt; how frightened it is; seconds of having had enough; and whether game/fauna.ts has hold of it. */ wrath: number; fright: number; tired: number; hot: boolean;
  /** When it began to run, and how far off the first of them was from what they are running from. */ ran: number; first: number;
  /** Metres from its middle to the furthest of them, and how near the nearest was, both when last looked at. */ wide: number; near: number }

const WALK = 0.2;
const tE = new THREE.Vector3(), tH = new THREE.Vector3();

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
    // Those with a body plan of their own see to their own looks.
    if (spec.odd) return;
    const uniforms = beastUniforms(this.beast, life.time);
    const mat = beastSkin(this.beast, spec.dress, s, life.body.lit, life.world.tex.detail, uniforms);
    life.trash.push(mat);
    const depth = life.depthMat('beast', BEAST_RIG, uniforms);
    life.growWith(this.beast.far(), (g) => {
      this.far = life.swarm(g, mat, 130, null, false, 2);
      life.growWith(this.beast.mid(), (d) => {
        this.mid = life.swarm(d, mat, 28, null, false, 2);
        life.growWith(this.beast.near(1), (n) => (this.near = life.swarm(n, mat, 10, depth, false, 2)), () => this.within(this.lod * 2 + 15, 1000 + this.closest / this.lod));
      }, () => this.within(this.lod * 4.2 + 20, 500 + this.closest / this.lod));
    }, () => this.within(this.range * 1.1, this.closest / this.range));
  }

  protected spawn(c: Cell, rng: Rng) {
    const { spec, life } = this;
    if (!rng.chance(spec.often)) return;
    const [e, n] = tangents(c.dir), R = life.R;
    let dir: THREE.Vector3 | null = null;
    for (let k = 0; k < 4 && !dir; k++) {
      const d = c.dir.clone().multiplyScalar(R).addScaledVector(e, rng.range(-0.42, 0.42) * this.size).addScaledVector(n, rng.range(-0.42, 0.42) * this.size).normalize();
      if (spec.habitat === 'shore') {
        const s = life.shore(d, e, n, rng, this.size * 0.5, rng.range(...(spec.wade ?? [0.25, 1.1])));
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
    // Nobody builds a city where the neighbours bite, or not for long.
    if (spec.nature?.bold && life.tame(dir)) return;
    const h = Object.assign(new Patch(c.key, dir, e, n, R), { owner: this as Ground, rng, list: [] as Beastie[], fallen: [] as Beastie[], bite: 0, mood: 'graze' as Mood, until: rng.range(5, 40), gx: 0, gz: 0, tx: 0, tz: 0, bored: 0, nearCity: life.nearCity(dir), cx: 0, cz: 0, d: 1e9, prey: null, spook: 0, wrath: 0, fright: 0, tired: 0, hot: false, ran: -99, first: 0, wide: 0, near: 1e9 });
    const count = rng.int(...spec.group), sp = this.leg * 1.6 + spec.size * spec.g.T * 1.4 + 0.3;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + rng.range(-0.6, 0.6), r = sp * Math.sqrt(i + 0.3) * rng.range(0.8, 1.35), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const young = i > 1 && spec.group[1] > 3 && rng.chance(0.24) && (!spec.odd || !!spec.young);
      h.list.push({
        x, z, ox: x, oz: z, dx: 0, dz: 1, want: 0, head: rng.range(0, TAU), v: 0, phase: rng.next(), stride: 0, gait: 0, graze: 0, crouch: 0, fold: 0, hide: 0, yaw: 0, up: 0,
        s: spec.size * (young ? rng.range(0.45, 0.65) : rng.range(0.88, 1.1)), ph: rng.next(), shade: rng.next(), next: rng.range(0, 9), busy: false,
        sx: 0, sz: 0, h0: 0, ge: 0, gn: 0, err: 0, r: 0, seen: false, p: new THREE.Vector3(), d: 1e9, tGraze: 0, tCrouch: 0, tYaw: 0, tUp: 0, tHide: 0, hp: 0, flinch: 0, fall: null, mass: 0, lift: 0, tip: 0, lame: 0,
      });
      const w = h.list[h.list.length - 1]!;
      w.hp = lifeOf(w.s); w.mass = massOf(spec.g, w.s);
    }
    this.herds.push(h);
    this.relist();
  }
  protected drop(key: string) {
    this.herds = this.herds.filter((p) => p.key !== key);
    this.relist();
  }
  private relist() {
    this.all = this.herds.flatMap((h) => [...h.list, ...h.fallen].map((w) => ({ h, w })));
  }

  // ---- being shot at, which nobody here had planned for

  bodies(cb: BodyCall, fine = false) {
    const { g } = this.spec;
    for (const { h, w } of this.all) {
      if (!w.seen || w.d > 700 || w.hide > 0.5) continue;
      const lie = w.fall ? Math.abs(Math.sin(w.fall.roll)) : 0, mid = w.s * lerp(g.hip * 0.95, g.T * 0.5, lie) * (1 - 0.35 * w.crouch) + (w.fall?.air ?? 0);
      vq.copy(w.p).addScaledVector(h.dir, mid);
      tE.copy(h.e).multiplyScalar(Math.sin(w.head)).addScaledVector(h.n, Math.cos(w.head));
      const hit = (damage: number, dir: THREE.Vector3, at: THREE.Vector3) => this.hurt(h, w, damage * (w.fall ? 1 : this.weak(h, w, at)), dir);
      cb(vq, tE, w.s * 0.42, w.s * (g.T * 0.5 + 0.1), hit, w);
      // The head is worth aiming at, and sticks out. Only while it is where it is usually kept.
      if (fine && !w.fall && w.graze < 0.3 && w.d < 160) cb(this.skull(h, w, vq), null, 0, w.s * (g.head.r * 1.5 + 0.05), hit, w);
    }
  }
  /** Middle of its head, standing. */
  skull(h: Herd, w: Beastie, out: THREE.Vector3) { const H = this.beast.head; return out.copy(w.p).addScaledVector(h.dir, w.s * (H.y - this.beast.lie * w.crouch * 0.8)).addScaledVector(h.e, Math.sin(w.head) * H.z * w.s).addScaledVector(h.n, Math.cos(w.head) * H.z * w.s); }
  private weak(h: Herd, w: Beastie, at: THREE.Vector3) {
    const g = this.spec.g, head = this.skull(h, w, tH).distanceTo(at) < w.s * (g.head.r * 1.6 + 0.12);
    return soft(g, ((h.x(at) - w.x) * Math.sin(w.head) + (h.z(at) - w.z) * Math.cos(w.head)) / (w.s * g.T * 0.5), head);
  }
  /** Run into by something heavy: sent off at `v` metres a second (planet axes) with so much of its life gone. Down it goes if it was hit hard enough. */
  ram(h: Herd, w: Beastie, v: THREE.Vector3, harm: number, down: boolean): Wound {
    const x = v.dot(h.e), z = v.dot(h.n), up = Math.max(0, v.dot(h.dir)), sp = Math.hypot(x, z), big = 1 / Math.sqrt(Math.max(0.3, w.s)), wound = { name: this.name, size: w.s * this.spec.g.T, down: false };
    if (w.fall) { const f = w.fall; f.x += x * 0.8; f.z += z * 0.8; if (up > 0.5) { f.up = Math.max(f.up, up); f.air = Math.max(f.air, 0.01); } f.spin += (h.rng.next() - 0.5) * sp * big; f.yaw += (h.rng.next() - 0.5) * sp * 0.6 * big; if (f.wake) { f.wake = Math.max(f.wake, f.t + 1.5); w.hp -= harm; if (w.hp <= 0) { f.wake = 0; f.t = 0; this.bury(h, w); wound.down = true; } } return wound; }
    w.flinch = 1; w.hp -= harm; this.anger(h);
    if (w.hp <= 0) { this.kill(h, w, x, z, up); wound.down = true; }
    else if (down) { this.trip(h, w, x, z, up, 1.4 + Math.min(4, sp * 0.3) + w.ph); w.lame = 18 + 20 * w.ph; }
    if (w.fall) { const f = w.fall as Tumble; f.yaw = (h.rng.next() - 0.5) * sp * 0.9 * big; f.nod = sp > 9 ? (h.rng.next() < 0.7 ? 1 : -1) * (sp - 6) * 0.35 * big : 0; }
    return wound;
  }
  /** What the rest of them make of that. */
  private anger(h: Herd) {
    const N = this.spec.nature, me = this.life.player.p; h.wrath = 14; h.tired = 0;
    if (!N || N.kind === 'docile' || N.kind === 'skittish' || N.kind === 'scavenger' || h.d > 90) { h.until = 0; this.run(h, h.x(me), h.z(me), h.rng.range(7, 11)); }
  }
  protected hurt(h: Herd, w: Beastie, damage: number, dir: THREE.Vector3): Wound {
    // Anything that goes looking for trouble has the hide for it.
    if (this.spec.nature?.bold) damage /= 1.8;
    const { spec, life } = this, rng = h.rng, x = dir.dot(h.e), z = dir.dot(h.n), up = dir.dot(h.dir), wound = { name: this.name, size: w.s * spec.g.T, down: false }, push = clamp((damage * 0.11) / Math.pow(w.s, 1.3), 0.3, 12);
    w.hp -= damage;
    w.flinch = 1;
    if (w.fall?.wake && w.hp <= 0) { w.fall.wake = 0; w.fall.t = 0; this.bury(h, w); wound.down = true; }
    if (w.fall) {
      // Unkind, but physics does not take sides.
      w.fall.x += x * push * 0.7; w.fall.z += z * push * 0.7; w.fall.up = Math.max(w.fall.up, push * (0.25 + Math.max(0, up))); w.fall.spin += (rng.next() - 0.5) * push;
      return wound;
    }
    const px = h.x(life.player.p), pz = h.z(life.player.p);
    if (spec.nature) {
      this.anger(h);
      if (w.hp > 0) { w.v *= 0.35; if (damage > lifeOf(w.s) * 0.4 && w.mass < 900) this.trip(h, w, x * push, z * push, push * 0.2, 1 + w.ph); return wound; }
      this.kill(h, w, x * push, z * push, push * (0.32 + Math.max(0, up))); wound.down = true;
      return wound;
    }
    if (w.hp > 0) {
      w.v *= 0.35;
      // Teeth, or a great deal of weight, are both reasons to come and discuss it.
      if ((spec.hunts || spec.size > 2.4) && h.mood !== 'charge' && rng.chance(0.75)) { h.mood = 'charge'; h.until = rng.range(9, 16); }
      else if (h.mood !== 'charge') { h.mood = 'flee'; h.tx = px; h.tz = pz; h.until = rng.range(5, 9); }
      return wound;
    }
    this.kill(h, w, x * push, z * push, push * (0.32 + Math.max(0, up)) );
    if (h.mood !== 'charge') { h.mood = 'flee'; h.tx = px; h.tz = pz; h.until = rng.range(6, 11); }
    wound.down = true;
    return wound;
  }
  // ---- for anybody who would rather be friends

  /** Everybody on their feet within `r` metres. */
  wild(at: THREE.Vector3, r: number, cb: (h: Herd, w: Beastie) => void) { for (const h of this.herds) if (h.d < r + 80 || h.d > 1e8) for (const w of h.list) if (w.seen && w.hide < 0.4 && w.p.distanceTo(at) < r) cb(h, w); }
  /** A comfortable walk, metres a second. */
  get pace() { return this.walk; }
  /** Whether there is anything to see of them yet. */
  get drawn() { return !!(this.near || this.mid || this.far); }
  /** The good mesh, if it has been grown yet. */
  get mesh(): THREE.BufferGeometry | null { return this.near?.mesh.geometry ?? null; }
  /** Out of the group, and into somebody else's hands. */
  take(h: Herd, w: Beastie) { h.list = h.list.filter((q) => q !== w); this.relist(); }
  /** And back, wherever it is now, if its group is still about. */
  give(h: Herd, w: Beastie, p: THREE.Vector3, head: number) { if (!this.herds.includes(h) || h.list.includes(w)) return; w.rein = null; w.x = h.x(p); w.z = h.z(p); w.head = head; w.seen = false; w.crouch = w.graze = 0; h.list.push(w); this.relist(); }
  /** Off, all of them, away from a point. */
  bolt(h: Herd, at: THREE.Vector3, secs: number) { h.calm = 0; this.run(h, h.x(at), h.z(at), secs); }
  /** The nearest go first, and the rest take their word for it. */
  private run(h: Herd, x: number, z: number, secs: number) { if (h.mood !== 'flee') { h.ran = this.life.time.value; h.first = 1e9; for (const w of h.list) h.first = Math.min(h.first, Math.hypot(w.x - x, w.z - z)); } h.mood = 'flee'; h.tx = x; h.tz = z; h.until = secs; h.prey = null; }
  /** Caught by something. */
  fell(h: Herd, w: Beastie) { this.kill(h, w, Math.sin(w.head) * 1.5, Math.cos(w.head) * 1.5, 0.8); }
  private kill(h: Herd, w: Beastie, x: number, z: number, up: number) { this.trip(h, w, x, z, up, 0); this.bury(h, w); }
  /** Off its feet, for `wake` seconds or for good. */
  private trip(h: Herd, w: Beastie, x: number, z: number, up: number, wake: number) {
    // Whatever it was doing with its legs, it carries on the way it was going.
    const side = x * Math.cos(w.head) - z * Math.sin(w.head) > 0 ? 1 : -1, v = Math.hypot(x, z);
    w.fall = { t: 0, x: x + Math.sin(w.head) * w.v * 0.8, z: z + Math.cos(w.head) * w.v * 0.8, up, air: Math.max(0.01, w.lift), roll: 0, spin: side * (1.2 + v * 0.5) / Math.sqrt(w.s), yaw: 0, pitch: 0, nod: 0, wake };
    w.lift = w.tip = 0; void h;
  }
  private bury(h: Herd, w: Beastie) {
    w.rein = null;
    h.list = h.list.filter((q) => q !== w);
    h.fallen.push(w);
    if (h.fallen.length > 12) h.fallen.shift();
    this.relist();
  }
  /** A loud noise. Everybody within `r` metres has somewhere else to be. */
  startle(at: THREE.Vector3, r: number, by: 'gun' | 'horn' = 'gun') {
    const N = this.spec.nature, tough = N && N.kind !== 'docile' && N.kind !== 'skittish' && N.kind !== 'scavenger';
    for (const h of this.herds) {
      // Some would sooner know what made it.
      if (tough && h.d < 900) { const d = Math.hypot(h.x(at) - h.cx, h.z(at) - h.cz); if (d < r * 1.5) h.fright = Math.min(1, h.fright + scared(N, by, 1 - d / (r * 1.5)) * (by === 'horn' ? 0.9 : 0.4)); continue; }
      const x = h.x(at), z = h.z(at);
      if (h.mood === 'charge' || h.mood === 'flee' || h.d > 900 || Math.hypot(x - h.cx, z - h.cz) > r) continue;
      this.run(h, x, z, h.rng.range(4, 8));
    }
  }
  /** One step of falling over. Returns how high the feet are off the ground. */
  private topple(h: Herd, w: Beastie, f: Tumble, dt: number) {
    const g = Math.max(2, this.life.body.def.gravity);
    f.t += dt;
    w.x += f.x * dt; w.z += f.z * dt;
    if (f.air > 0 || f.up > 0) {
      f.up -= g * dt; f.air += f.up * dt;
      if (f.air <= 0) {
        f.air = 0;
        if (f.up < -1.2) { f.up *= -0.28; f.spin *= 0.7; this.life.dust(w.p, w.s * 0.5, this.life.R); } else f.up = 0;
      }
    } else {
      // Hide against grass holds up to a point, and past it the hill decides. Broadside on, it rolls, which holds a good deal less.
      const sn = Math.sin(w.head), cs = Math.cos(w.head), lat = f.x * cs - f.z * sn, v = Math.hypot(f.x, f.z), broad = v > 0.3 ? Math.abs(lat) / v : 0, thick = w.s * this.spec.g.T * 0.4, over = broad * Math.min(1, v / 3);
      f.x -= w.ge * g * 0.8 * dt; f.z -= w.gn * g * 0.8 * dt;
      const hold = g * lerp(0.42, 0.2, over) * dt, v1 = Math.hypot(f.x, f.z), k = v1 > hold ? 1 - hold / v1 : 0; f.x *= k; f.z *= k;
      if (over > 0.35 && !(f.wake && f.t > f.wake)) f.spin += (lat / thick - f.spin) * damp(5, dt);
      else {
        // Over onto whichever side is nearer.
        const flat = (Math.floor(f.roll / Math.PI) + 0.5) * Math.PI, q = (g * 2.6) / w.s;
        f.spin += ((flat - f.roll) * q - f.spin * 1.9 * Math.sqrt(q) * 0.62) * dt;
      }
      f.nod += ((Math.round(f.pitch / Math.PI) * Math.PI - f.pitch) * 14 - f.nod * 5) * dt; f.yaw *= Math.exp(-dt * 3.5);
      if (f.wake && f.t > f.wake && v1 < 1.5) {
        // Gets up again, front end first, and has a word with itself.
        f.roll -= Math.round(f.roll / TAU) * TAU; f.pitch = 0; f.nod = 0; f.spin = 0; f.roll *= 1 - damp(3.2, dt);
        if (Math.abs(f.roll) < 0.05) { w.fall = null; w.v = 0; return; }
      }
    }
    f.roll += f.spin * dt; f.pitch += f.nod * dt; w.head += f.yaw * dt;
    // The legs have not all heard yet.
    const kick = Math.exp(-f.t * 0.9) * Math.sin(f.t * 11 + w.ph * 20);
    w.v = 0; w.stride += (0.25 * Math.abs(kick) - w.stride) * damp(8, dt); w.phase += dt * 1.6 * Math.exp(-f.t * 0.8);
    w.fold += (0.42 + 0.3 * kick - w.fold) * damp(6, dt);
    w.gait = 0; w.graze *= 1 - damp(4, dt); w.crouch *= 1 - damp(4, dt);
    w.up += (-0.7 - w.up) * damp(3, dt); w.yaw += ((w.ph - 0.5) * 1.4 - w.yaw) * damp(2, dt);
    // The ground takes them back in the end.
    if (f.wake) return;
    w.hide = smoothstep(75, 88, f.t);
    if (f.t > 90) { h.fallen = h.fallen.filter((q) => q !== w); this.relist(); }
  }

  /** Fits a plane to the ground under those who have walked off their last one. */
  private feel() {
    const W = this.all, life = this.life;
    // So many a frame: they get round to everybody soon enough, and there may be hundreds.
    for (let k = Math.min(W.length, life.frame < 90 ? 200 : 30); k > 0 && life.budget >= 3; k--) {
      this.turn = (this.turn + 1) % W.length;
      const { h, w } = W[this.turn]!;
      if (w.seen && Math.abs(w.x - w.sx) + Math.abs(w.z - w.sz) < w.r * (h.near > this.range ? 6 : 0.55)) continue;
      const r = Math.max(w.s * 0.4, 0.12, w.v * 0.16, Math.min(w.d, 1500) * (w.d > 90 ? 0.011 : 0.004)), old = this.ground(w);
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
  protected think(h: Herd, dt: number) {
    const { spec, life } = this, me = life.player, rng = h.rng, on = awake(spec.hours, life.mu);
    if (!h.list.length) { h.d = Math.hypot(h.cx - h.x(me.p), h.cz - h.z(me.p)); return; }
    let cx = 0, cz = 0;
    for (const w of h.list) { cx += w.x; cz += w.z; }
    h.cx = cx / h.list.length; h.cz = cz / h.list.length; h.wide = 0;
    const px = h.x(me.p), pz = h.z(me.p), lead = h.list[0]!;
    let near = 1e9;
    for (const w of h.list) { near = Math.min(near, Math.hypot(w.x - px, w.z - pz)); h.wide = Math.max(h.wide, Math.hypot(w.x - h.cx, w.z - h.cz)); }
    h.d = near;
    h.wrath = Math.max(0, h.wrath - dt); h.tired = Math.max(0, h.tired - dt); h.fright = Math.max(0, h.fright - dt * 0.12);
    h.until -= dt; h.bored -= dt; h.spook -= dt; h.bite -= dt;
    const low = Math.abs(me.r - life.R - lead.h0), flying = low > 5 + this.leg;
    // A ship is a very large, very loud bird of prey.
    if (h.calm) h.calm = Math.max(0, h.calm - dt);
    // Who minds what. A stare is enough for some, and others have to be driven at.
    const kind = spec.nature?.kind, mind = flying || !kind ? 1 : kind === 'skittish' ? 1.5 : kind === 'docile' || kind === 'scavenger' ? 0.2 : 0;
    const shy = h.calm || (h.hot && !flying) ? 0 : low < 90 ? mind * spec.shy * (flying ? 3 : 1) + Math.min(me.speed, 40) * (flying ? 1.6 : kind && !mind ? 0 : 0.5) : 0;
    const flee = (x: number, z: number, t: number) => {
      this.run(h, x, z, t);
    };
    if (h.mood === 'charge') {
      h.gx = px; h.gz = pz;
      if (h.until < 0 || flying || near > 140) { h.mood = flying ? 'flee' : 'graze'; h.tx = px; h.tz = pz; h.until = 5; }
      return;
    }
    if (spec.curious && !h.calm && !flying && me.speed < 4.5 && low < 12) {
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
      const q = h.prey, w = q && q.h.list.includes(q.w) ? q.w : null;
      if (!w || !w.seen) { h.mood = 'graze'; h.until = 5; h.prey = null; return; }
      h.gx = h.x(w.p); h.gz = h.z(w.p);
      const d = Math.hypot(h.gx - lead.x, h.gz - lead.z);
      if (h.mood === 'stalk' && (d < 9 + spec.size * 7 || q!.h.mood === 'flee')) { h.mood = 'chase'; h.until = rng.range(8, 13); }
      else if (h.mood === 'stalk' && (h.until < 0 || d > 260)) { h.mood = 'graze'; h.until = rng.range(8, 20); }
      else if (h.mood === 'chase' && (h.until < 0 || d < spec.size * 1.1)) { 
        // Sometimes the hunt works. It has to, now and then, or there would be no hunters.
        if (d < spec.size * 1.1 && rng.chance(0.45)) { q!.h.owner.fell(q!.h, w); life.splat(w.p, w.s * 0.5); }
        h.mood = 'pant'; h.until = rng.range(12, 26); h.gx = lead.x; h.gz = lead.z;
      }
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
        if (!k.list.length) continue;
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
  protected steer(h: Herd, w: Beastie, dt: number) {
    if (w.rein) { const r = w.rein; w.dx = r.dx; w.dz = r.dz; w.want = r.want; w.tGraze = r.down; w.tCrouch = r.crouch; w.tYaw = r.look; w.tUp = r.up; w.tHide = r.hide ?? 0; return; }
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
      if (life.time.value - h.ran < (d - h.first) / 17 && d > 4) { want = 0; up = 1; look = clamp(turnTo(w.head, Math.atan2(h.tx - w.x, h.tz - w.z)), -1.15, 1.15); }
      if (spec.burrows && d < spec.shy * 0.9) hide = 1;
    } else if (m === 'charge') {
      // Heads down, and straight at whoever did that.
      const d = seek(px + w.x + w.ox * 0.12, pz + w.z + w.oz * 0.12, w.s * 0.4, walk * spec.fast);
      want = d > w.s ? walk * spec.fast * (0.9 + 0.2 * w.ph) : walk;
      up = spec.hunts ? 0.1 : -0.7;
      if (pd < w.s * 0.75 + 0.9 && h.bite < 0) { h.bite = 1.1; w.flinch = 0.6; life.onMaul(6 + spec.size * 9, vq.copy(h.e).multiplyScalar(px / pd).addScaledVector(h.n, pz / pd), 2.5 + spec.size * 2.2); }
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
    const wary = m === 'visit' ? 1 : m === 'charge' || m === 'rest' || m === 'chase' || m === 'stalk' ? 0 : smoothstep(spec.shy * 2.6, spec.shy * 1.5, pd) * (spec.nature?.kind === 'docile' ? 0.35 : 1) * (Math.abs(life.player.r - life.R - w.h0) < 60 ? 1 : 0);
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
    const wade = spec.wade ? spec.wade[0] - 0.25 : spec.habitat === 'shore' ? -0.3 : 0.02;
    if (life.sea && w.seen && y < wade - (m === 'flee' ? this.leg * 0.25 : 0)) { const k = g || 1; dx = w.ge / k + dx * 0.3; dz = w.gn / k + dz * 0.3; want = Math.max(want, walk * 0.7); down = 0; crouch = 0; }
    if (spec.habitat === 'shore' && y > (spec.wade ? spec.wade[1] + 0.25 : 2.2) && m !== 'flee') { const k = g || 1; dx = -w.ge / k; dz = -w.gn / k; want = Math.max(want, walk * 0.5); }
    if (h.nearCity && want > 0) {
      h.dirAt(w.x + dx * 12, w.z + dz * 12, vq);
      if (life.urban(vq) > 0.05) { dx = -dx; dz = -dz; h.gx = h.cx; h.gz = h.cz; }
    }
    w.dx = dx; w.dz = dz; w.want = want;
    w.tGraze = down; w.tCrouch = want > 0.1 * walk && m !== 'stalk' ? 0 : crouch; w.tYaw = look; w.tUp = up; w.tHide = hide;
  }

  /** Seconds owed since the last step, times there has been one, and where the picture was hung then. */
  private owed = 0; private ticks = 0; private hung = -1;
  /** A kind whose nearest is a speck takes its steps every second, third or fourth frame, by that many frames' worth, and keeps its picture in between. */
  update(dt: number, time: number, f: THREE.Vector3) {
    this.owed += Math.min(dt, 0.1); const c = this.closest, every = c < 170 || this.life.frame < 90 ? 1 : c < 350 ? 2 : c < 700 ? 3 : 4, life = this.life;
    if (every > 1 && life.anchors === this.hung && (life.frame + this.salt) % every) return;
    const owed = Math.min(this.owed, 0.2); this.owed = 0; this.hung = life.anchors; this.step(owed, time, f, every);
  }
  /** Out of sight altogether, however quickly the camera turns: behind it with room to spare, or too far off to be drawn. The same margin as for one of them, below. */
  private hidden(h: Herd, f: THREE.Vector3) {
    if (h.hot || h.near < 70 || !h.list.length) return 1; if (h.near > this.range * 1.05) return 12;
    vq.copy(h.o).addScaledVector(h.e, h.cx).addScaledVector(h.n, h.cz).sub(f); return vq.dot(this.life.gaze) + h.wide * 1.3 + 8 < (vq.length() - h.wide * 1.3 - 8) * 0.3 ? 4 : 1;
  }
  protected step(dt: number, _time: number, f: THREE.Vector3, every: number) {
    this.feel();
    const { spec, life, walk } = this, side = spec.g.leg === 'arch', frame = this.ticks++, owed = dt;
    let i = 0, j = 0, k = 0, id = 0, closest = 1e9;
    for (let q = 0; q < this.herds.length; q++) {
      const h = this.herds[q]!, wait = Math.max(1, Math.round((h.d < 200 ? 6 : h.d < 500 ? 14 : 28) / every));
      if ((frame + q) % wait === 0) this.think(h, owed * wait);
      // Nobody looking: the whole group takes its steps together, now and then, and its steps are longer.
      const skip = Math.ceil(this.hidden(h, f) / every); if (skip > 1 && (frame + q) % skip) { closest = Math.min(closest, h.near); id += h.list.length + h.fallen.length; continue; }
      const full = owed * skip, turn = skip > 1 ? Math.floor(frame / skip) : frame, pace = every * skip; let nigh = 1e9;
      for (let n = 0; n < h.list.length + h.fallen.length; n++) {
        const w = h.list[n] ?? h.fallen[n - h.list.length]!, fall = w.fall;
        id++;
        if (!w.seen) continue;
        // Far off and in no hurry, or behind one's back: moved one frame in four, by four frames' worth.
        const idly = pace < 4 && !fall && !w.rein && !w.lift && !w.tip && (w.d > 160 ? w.v < 2.5 : w.d > 70 && vq.copy(w.p).sub(f).dot(life.gaze) < 0) ? Math.ceil(4 / pace) : 1; dt = full * idly;
        const beat = Math.max(1, Math.round((w.d < 120 ? 3 : w.d < 400 ? 8 : 16) / pace)); if (!fall && (turn + id) % beat === 0) this.steer(h, w, full * beat);
        if (idly === 1 || (turn + id) % idly === 0) {
        w.flinch *= 1 - damp(4, dt);
        if (fall) { this.topple(h, w, fall, dt); w.lift = w.tip = 0; }
        else {
        // Turn, then go: nobody walks sideways except those built for it.
        const go = w.want > 0.001, aim = Math.atan2(w.dx, w.dz) - (side ? (w.ph > 0.5 ? 1 : -1) * Math.PI / 2 : 0), da = go ? turnTo(w.head, aim) : 0;
        const rate = (1.5 + 1.6 * (w.v / walk) * 0.5) / Math.sqrt(0.4 + this.leg * 0.6), dh = clamp(da * 2.6, -rate, rate) * dt;
        w.head += dh;
        const vt = go ? w.want * (0.2 + 0.8 * Math.max(0, Math.cos(da))) * (w.crouch > 0.5 && spec.plan !== 'hunter' ? 0.1 : 1) * (w.lame > 0 ? 0.55 : 1) : 0;
        if (w.lame > 0) w.lame -= dt;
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
        }
        w.err *= 1 - damp(6, dt);
        let y = this.ground(w);
        if (spec.hops && !fall) {
          const run = w.gait, t = w.phase - Math.floor(w.phase), b = Math.max(0, Math.sin((t - 0.38) * TAU * 0.81)) * (t > 0.38 ? 1 : 0) * Math.min(1, w.stride * 1.2);
          y += b * w.s * (0.12 + 0.3 * run); w.fold = b * 0.8;
        }
        // One foot it would rather not put down.
        if (w.lame > 0 && !fall && w.v > 0.2) y -= w.s * 0.05 * Math.max(0, Math.sin(w.phase * TAU));
        y += w.lift;
        h.at(w.x, w.z, y - w.hide * w.s * (this.beast.top + 0.1), w.p);
        }
        w.d = w.p.distanceTo(f);
        nigh = Math.min(nigh, w.d);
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
        if (fall) {
          // Round the middle of the body, which comes down to rest on its own ribs.
          const c = Math.cos(fall.roll), sr = Math.sin(fall.roll), mid = w.s * spec.g.hip * 0.95, rest = w.s * spec.g.T * 0.46;
          const flat = fall.air > 0.05 ? 0 : 1 - Math.abs(c);
          vp.addScaledVector(vy, fall.air + rest + (mid - rest) * Math.max(0, c));
          // Lies as the ground does.
          if (flat > 0.05) { vy.addScaledVector(h.e, -w.ge * flat).addScaledVector(h.n, -w.gn * flat).normalize(); vx.crossVectors(vy, vz).normalize(); vz.crossVectors(vx, vy); }
          if (fall.pitch) { const cp = Math.cos(fall.pitch), sp = Math.sin(fall.pitch); vq.copy(vz).multiplyScalar(cp).addScaledVector(vy, sp); vy.multiplyScalar(cp).addScaledVector(vz, -sp); vz.copy(vq); }
          vq.copy(vx).multiplyScalar(c).addScaledVector(vy, sr); vy.multiplyScalar(c).addScaledVector(vx, -sr); vx.copy(vq);
          vp.addScaledVector(vy, -mid);
        } else if (w.tip) {
          // Up on the back feet, or down on the front ones.
          const b = w.s * spec.g.T * (w.tip > 0 ? 0.5 : -0.5), ct = Math.cos(w.tip), st = Math.sin(w.tip); vp.addScaledVector(vz, -b);
          vq.copy(vz).multiplyScalar(ct).addScaledVector(vy, st); vy.multiplyScalar(ct).addScaledVector(vz, -st); vz.copy(vq); vp.addScaledVector(vz, b);
        }
        if (spec.odd && this.show(h, w, s)) continue;
        const near = this.near && w.d < this.lod && i < this.near.max ? this.near : this.mid && w.d < this.lod * 3.4 && k < this.mid.max ? this.mid : this.far;
        if (!near) continue;
        const at = near === this.near ? i++ : near === this.mid ? k++ : j++;
        if (at >= near.max) continue;
        life.put(near, at, s, w.phase % 1024, w.stride, clamp(w.graze, 0, 1), w.ph);
        // Model right is west of north when facing north.
        near.more[0]!.setXYZW(at, w.yaw + w.flinch * Math.sin(w.ph * 90 + w.flinch * 14) * 0.7, clamp(w.crouch + (fall ? 0 : w.flinch * 0.35), 0, 1), spec.hops ? Math.min(1, w.stride * 1.4) * 0.8 : w.gait, w.fold);
        near.more[1]!.setXYZW(at, fall ? 0 : clamp(w.gn * sn - w.ge * cs, -1, 1), fall ? 0 : clamp(w.ge * sn + w.gn * cs, -1, 1), w.up - w.flinch * 0.6, w.shade);
      }
      h.near = nigh; closest = Math.min(closest, nigh);
    }
    this.closest = closest;
    if (this.near) life.flush(this.near, i);
    if (this.mid) life.flush(this.mid, k);
    if (this.far) life.flush(this.far, j);
  }
  // ---- for body plans that are no beast's: see life-plans/kit/odd.ts

  /** Draws it some other way, from the shared basis, if it has one. */
  protected show(_h: Herd, _w: Beastie, _s: number): boolean { return false; }
  /** The upright parts of it there are to walk into, own axes, body units; false if it is the usual barrel on legs. */
  posts(_w: Beastie, _put: (x: number, z: number, r: number) => void): boolean { return false; }
  /** Metres it stands, if that is not what its barrel says. */
  height(_w: Beastie): number | null { return null; }
  /** Whether its back will take a saddle, size permitting. */
  get rides() { return true; }

  /** Everybody here near enough to matter, up or down. */
  closeTo(out: { h: Herd; w: Beastie }[], r: number) { for (const x of this.all) if (x.w.seen && x.w.d < r && x.w.hide < 0.5) out.push(x); }
  each(cb: (p: THREE.Vector3) => void) {
    for (const { w } of this.all) if (w.seen && !(w.fall && !w.fall.wake) && w.d < this.range * 0.9 && w.hide < 0.5) cb(w.p);
  }
}
