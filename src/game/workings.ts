import * as THREE from 'three';
import { TAU, clamp, damp, saturate, smoothstep } from '../core/math';
import { hash32 } from '../core/rng';
import { CrashFx, Puff } from '../render/crashfx';
import { tangents } from '../render/life-mesh';
import { patchLit, type LitUniforms } from '../render/lit';
import { LodeBed, castSlot, metalOf, paintOf, type RockPaint, type Slot } from '../render/lodebed';
import { growForms, hanging, lodeForm, type Form } from '../render/lodeform';
import type { PlanetBody } from '../render/planet';
import type { RoomDeck } from '../render/roomdeck';
import { ITEM } from '../universe/items';
import { SMALL_ARM } from '../universe/smallarms';
import { FORM_NAME, FORM_PIECES, type LodeSpec } from '../universe/lodes';
import { pops } from '../ui/pops';
import type { Act, Ctx, Sight } from './field';
import type { Blow, Quarry, Target } from './munitions';

/**
 * Ore in the ground, wherever the ground is. A `Workings` is one lot of deposits hung in one place: the outdoors of a planet has one
 * (`places/mining.ts`), and any `Room` can have its own. The wrist cutter (`cutter.ts`) finds every one there is by itself.
 *
 * In a room, all points in the deck's own axes:
 *
 *   const works = new Workings(c, inRoom(c, deck, planet), paintOf(planet));
 *   works.add({ ...anyLode(seed, planet, 2), id: 'a' }, pos, turnOf(up, angle), { gone: bits, onChange: (gone) => remember(gone) });
 *   works.add({ ...lodeOf(seed, 'lumen', 'crystal'), id: 'b' }, roofPoint, turnOf(down, 0));      // hanging from the roof is fine
 *
 * then from the room: `update(dt, c)` every frame, `acts(feet)` and `sights(feet)` into its own lists, `collide(p, r)` and `blocked(p)`
 * from the deck's, `quarry` as (or added to) the room's, and `dispose()` at the end, which also hands over any ore still in the air.
 * `gone` is a bit for each piece that has been taken; keep it somewhere and give it back, and what was mined stays mined.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Y = V(0, 1, 0), a = V(), b = V(), n0 = V(), q0 = new THREE.Quaternion();
const rnd = (lo: number, hi: number) => lo + (hi - lo) * Math.random();

/** The ground, as far as rocks care. */
export interface Bedrock {
  group: THREE.Object3D; lit: LitUniforms; /** Whose inside it is, or null out of doors. */ deck: RoomDeck | null;
  gravity: number; up(p: V3, out: V3): V3;
  /** Metres from `p` down to the floor under it. */ over(p: V3): number;
}
export const outdoors = (body: PlanetBody): Bedrock => ({
  group: body.group, lit: body.lit, deck: null, gravity: body.def.gravity, up: (p, out) => out.copy(p).normalize(),
  over: (p) => p.length() - body.def.radius - body.heightAt(b.copy(p).normalize()),
});
export const inRoom = (c: Ctx, deck: RoomDeck): Bedrock => ({ group: deck.group, lit: c.world.self, deck, gravity: 9.2, up: (_p, out) => out.copy(Y), over: (p) => p.y - (deck.floor(p.x, p.y, p.z) ?? p.y) });
/** Stood on a surface that faces `up`, and turned. */
export function turnOf(up: V3, angle: number) { const [e, f] = tangents(up); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, up, f.clone().negate())).multiply(q0.setFromAxisAngle(Y, angle)); }

type Kind = Pick<LodeSpec, 'id' | 'seed' | 'form' | 'ore' | 'units' | 'variant' | 'size' | 'tier'>;
export interface LodeKept { gone?: number; /** A piece has come off. */ onChange?(gone: number): void }
/** How a piece came away: carefully, or not. */
interface Off { /** More ore than there would have been. */ extra: number; from: V3; hard: number }

/** One deposit. */
export class Lode {
  readonly slot: Slot;
  /** What each piece can still take, in seconds of the plainest cutter, and what it started with. */
  readonly hp: number[]; readonly full: number;
  readonly up: V3;
  /** On the player's display until this time. */
  marked = 0;
  form: Form | null = null;
  readonly target: Target;
  private owed = 0;
  constructor(readonly spec: Kind, readonly works: Workings, slot: Slot, private kept: LodeKept) {
    this.slot = slot;
    const n = FORM_PIECES[spec.form], worth = ITEM[spec.ore]?.worth ?? 10;
    this.full = (spec.form === 'mother' ? 2.8 : 1.75) * spec.size * (1 + 0.25 * saturate(worth / 150));
    this.hp = Array.from({ length: n }, () => this.full);
    this.up = V(0, 1, 0).applyQuaternion(slot.quat);
    const self = this;
    this.target = { key: this, mid: slot.pos.clone().addScaledVector(this.up, 0.9 * slot.size), r: spec.form === 'mother' ? 4 : 1.7 * slot.size, dead: true, blow: (x) => self.blow(x) };
  }
  get name() { const n = ITEM[this.spec.ore]?.name ?? 'Rock', f = FORM_NAME[this.spec.form]; return f.startsWith('crystal') ? n.replace(/ crystal$/, '') + ' crystals' : `${n.replace(/ crystal$/, '')} ${f}`; }
  get gone() { return this.slot.gone; }
  get done() { return this.left === 0; }
  get left() { let n = 0; for (let i = 0; i < this.hp.length; i++) if (!(this.gone & (1 << i))) n++; return n; }
  get reach() { return (this.form?.reach ?? 2) * this.slot.size; }
  get high() { return (this.form?.high ?? 2) * this.slot.size; }
  /** Ore in one piece: the same every time, and the lot adds up. */
  units(i: number) { const n = this.hp.length, u = this.spec.units, k = hash32(this.spec.seed, 3) % n, at = (j: number) => Math.floor((u * ((j + k) % n + 1)) / n) - Math.floor((u * ((j + k) % n)) / n); return at(i); }

  /** First of it along a line, parent's axes. */
  ray(from: V3, dir: V3, max: number, normal: V3) {
    if (!this.form || this.done) return null;
    a.copy(this.slot.pos).addScaledVector(this.up, this.high * 0.45).sub(from);
    const t = a.dot(dir), r = this.reach + this.high * 0.6;
    if (t < -r || t > max + r || a.lengthSq() - t * t > r * r) return null;
    return castSlot(this.slot, this.form, from, dir, max, normal);
  }
  /** Middle of a piece, parent's axes. */
  mid(i: number, out: V3) { const p = this.form!.pieces[i]!; return out.set(p.x, (p.lo + p.hi) / 2, p.z).multiplyScalar(this.slot.size).applyQuaternion(this.slot.quat).add(this.slot.pos); }

  /** Eats into a piece. True if that was the end of it. */
  cut(i: number, hp: number, off: Off): boolean {
    if (this.gone & (1 << i) || !this.form || i >= this.hp.length) return false;
    if ((this.hp[i]! -= hp) > 0) return false;
    this.off(i, off);
    // Whatever leaned on it comes too, and is grateful.
    let loose = hanging(this.form, this.slot.gone);
    for (let j = 0; loose; j++, loose >>>= 1) if (loose & 1) this.off(j, { ...off, extra: off.extra * 0.5, hard: 0.2 });
    this.works.bed.dirty();
    this.kept.onChange?.(this.slot.gone);
    return true;
  }
  private off(i: number, o: Off) {
    this.slot.gone |= 1 << i;
    this.owed += this.units(i) * (1 + o.extra);
    const last = this.done, n = last ? Math.round(this.owed) : Math.floor(this.owed + 1e-6);
    this.owed -= n;
    this.works.burst(this, i, n, o, last);
  }
  private blow(x: Blow) {
    if (!this.form || x.how === 'pull' || x.how === 'lift' || x.damage <= 0) return;
    const wide = x.how === 'blast' ? 3.2 : 0, hp = x.damage / 45, o: Off = { extra: 0, from: x.at.clone().addScaledVector(x.dir, -1), hard: x.how === 'blast' ? 1 : 0.6 };
    if (wide) return this.blast(x.at, wide, hp * 2.4, o);
    const h = this.ray(a.copy(x.at).addScaledVector(x.dir, -1.5).clone(), x.dir, 4, n0);
    let i = h?.piece ?? -1;
    if (i < 0) { let d = Infinity; for (let j = 0; j < this.hp.length; j++) if (!(this.gone & (1 << j))) { const e = this.mid(j, a).distanceToSquared(x.at); if (e < d) { d = e; i = j; } } }
    if (i < 0) return;
    this.works.chip(this, x.at, h ? n0 : a.copy(x.dir).negate(), Math.min(1, hp));
    this.cut(i, hp, o);
  }
  /** Everything within `wide` of `at` gets some, those nearest most. */
  blast(at: V3, wide: number, hp: number, o: Off) {
    if (!this.form) return;
    for (let i = 0; i < this.hp.length; i++) { const p = this.form.pieces[i]!, d = Math.max(0, this.mid(i, a).distanceTo(at) - p.r * this.slot.size); if (d < wide) this.cut(i, hp * (1 - d / wide) ** 1.5, o); }
  }

  /** Feet at `p`, parent's axes. */
  collide(p: V3, r: number) {
    const f = this.form, s = this.slot;
    if (!f || p.distanceToSquared(s.pos) > (this.reach + r + this.high) ** 2) return;
    a.copy(p).sub(s.pos).applyQuaternion(q0.copy(s.quat).invert());
    let hit = false;
    f.pieces.forEach((q, i) => {
      if (s.gone & (1 << i) || a.y > q.hi * s.size - 0.45 || a.y + 1.7 < q.lo * s.size) return;
      const x = a.x - q.x * s.size, z = a.z - q.z * s.size, d = Math.hypot(x, z), w = q.r * s.size * 0.92 + r;
      if (d >= w) return;
      hit = true;
      if (d < 1e-3) a.x += w; else { a.x += (x / d) * (w - d); a.z += (z / d) * (w - d); }
    });
    if (hit) p.copy(a.applyQuaternion(s.quat).add(s.pos));
  }
  /** Top of whatever is under `p`, as metres above or below it, or -Infinity. */
  top(p: V3) {
    const f = this.form, s = this.slot;
    if (!f || p.distanceToSquared(s.pos) > (this.reach + this.high + 1) ** 2) return -Infinity;
    a.copy(p).sub(s.pos).applyQuaternion(q0.copy(s.quat).invert());
    let best = -Infinity;
    f.pieces.forEach((q, i) => { const up = q.hi * s.size - 0.12 - a.y; if (!(s.gone & (1 << i)) && up < 0.6 && up > best && Math.hypot(a.x - q.x * s.size, a.z - q.z * s.size) < q.r * s.size * 0.85) best = up; });
    return best;
  }
  blocked(p: V3) {
    const f = this.form, s = this.slot;
    if (!f || p.distanceToSquared(s.pos) > (this.reach + this.high) ** 2) return false;
    a.copy(p).sub(s.pos).applyQuaternion(q0.copy(s.quat).invert());
    return f.pieces.some((q, i) => !(s.gone & (1 << i)) && a.y < q.hi * s.size + 0.1 && a.y > q.lo * s.size - 0.1 && Math.hypot(a.x - q.x * s.size, a.z - q.z * s.size) < q.r * s.size + 0.12);
  }
}

/** Something broken off. */
interface Loose { bit: LodeBed['bits'][number]; vel: V3; spin: V3; age: number; life: number; size: number; /** How much of `bit.ore` is in it; none for plain rubble. */ n: number; still: boolean; pull: number; soft: number }
/** Somebody has set one of these, and should be further away. */
interface Fuse { pos: V3; quat: THREE.Quaternion; t: number; beep: number; mesh: THREE.Group; lamp: THREE.Mesh }
export const FUSE = 4.2, BLAST = 6.5;
/** How far ore will come to you by itself. */
const FETCH = 17;

const OPEN = new Set<Workings>();
/** Everything there is to cut in the room with `deck`, or out of doors. */
export const workingsIn = (deck: RoomDeck | null) => [...OPEN].filter((w) => w.rock.deck === deck);

export class Workings {
  readonly bed: LodeBed;
  readonly lodes = new Set<Lode>();
  readonly fx: CrashFx;
  /** Where `fx` is laid out. */
  private base = { pos: V(), inv: new THREE.Quaternion(), lode: null as Lode | null };
  private loose: Loose[] = [];
  private fuses: Fuse[] = [];
  private c: Ctx;

  constructor(c: Ctx, readonly rock: Bedrock, paint: RockPaint = paintOf(c.world.nearest.def)) {
    this.c = c;
    this.bed = new LodeBed(c.world, rock.group, rock.lit, paint);
    this.fx = new CrashFx(c.world, { lit: rock.lit, group: rock.deck?.group ?? rock.group } as unknown as PlanetBody);
    this.fx.dust.setRGB(...paint.rock).lerp(new THREE.Color(0.5, 0.47, 0.42), 0.35);
    OPEN.add(this);
  }
  add(spec: Kind, pos: V3, quat: THREE.Quaternion, kept: LodeKept = {}): Lode {
    const l = new Lode(spec, this, this.bed.add({ form: spec.form, variant: spec.variant, ore: spec.ore, seed: spec.seed }, pos, quat, spec.size, kept.gone ?? 0), kept);
    this.lodes.add(l);
    return l;
  }
  remove(l: Lode) { if (this.lodes.delete(l)) this.bed.remove(l.slot); if (this.base.lode === l) this.base.lode = null; }

  /** First deposit along a line, and which piece of it. */
  ray(from: V3, dir: V3, max: number): { lode: Lode; piece: number; d: number; normal: V3 } | null {
    let best: { lode: Lode; piece: number; d: number; normal: V3 } | null = null;
    const n = V();
    for (const l of this.lodes) { if (l.slot.far > max + 60) continue; const h = l.ray(from, dir, best?.d ?? max, n); if (h && h.d < (best?.d ?? max)) best = { lode: l, piece: h.piece, d: h.d, normal: n.clone() }; }
    return best;
  }
  readonly quarry: Quarry = {
    // Whoever asks may have been stopped short by `blocked`, which is rounder than the rock is.
    line: (from, dir, max) => { const h = this.ray(from, dir, max + (max > 3 ? 0.9 : 0.25)); return h && { d: Math.min(h.d, max - 0.01), head: false, t: h.lode.target }; },
    near: (at, r, out) => { for (const l of this.lodes) if (l.form && !l.done && l.target.mid.distanceTo(at) < r + l.target.r) out.push(l.target); },
  };
  collide(p: V3, r: number) { for (const l of this.lodes) l.collide(p, r); }
  /** Highest rock to stand on by `p`, as metres above or below it, or -Infinity. */
  top(p: V3) { let t = -Infinity; for (const l of this.lodes) t = Math.max(t, l.top(p)); return t; }
  blocked(p: V3) { for (const l of this.lodes) if (l.blocked(p)) return true; return false; }

  // ---- Coming apart

  /** Lays the dust and sparks out round one of them. Points go through `at` after. */
  private stage(l: Lode) {
    if (this.base.lode === l) return;
    this.base.lode = l; this.base.pos.copy(l.slot.pos);
    const q = turnOf(this.rock.up(l.slot.pos, a).clone(), 0);
    this.base.inv.copy(q).invert();
    this.fx.lay(l.slot.pos, q); this.fx.floor = -0.1;
  }
  private at(p: V3, out: V3) { return out.copy(p).sub(this.base.pos).applyQuaternion(this.base.inv); }
  /** Sparks and grit off a face. `k` 0 to 1. */
  chip(l: Lode, at: V3, normal: V3, k: number) {
    this.stage(l);
    const p = this.at(at, V()), n = V().copy(normal).applyQuaternion(this.base.inv);
    this.fx.burst(Puff.Spark, 2 + Math.round(6 * k), p.x, p.y, p.z, n.x * 3, n.y * 3 + 1, n.z * 3, 3.2);
    this.fx.put(Puff.Dust, p.x, p.y, p.z, n.x * 0.8, n.y * 0.8 + 0.3, n.z * 0.8, 0.5 + 0.6 * k, 0.8);
  }
  /** What a beam does to it: called every frame there is one. */
  sizzle(l: Lode, at: V3, normal: V3, dt: number, hot: boolean) {
    this.stage(l);
    const p = this.at(at, V()), n = V().copy(normal).applyQuaternion(this.base.inv);
    if (Math.random() < dt * (hot ? 75 : 42)) this.fx.burst(Puff.Spark, 1, p.x, p.y, p.z, n.x * 3.4, n.y * 3.4 + 1.6, n.z * 3.4, hot ? 4.2 : 2.8, hot ? 1.25 : 1, 1.3);
    if (Math.random() < dt * 9) this.fx.put(Puff.Dust, p.x, p.y, p.z, n.x * 1.1 + rnd(-0.3, 0.3), n.y * 1.1 + 0.4, n.z * 1.1 + rnd(-0.3, 0.3), rnd(0.35, 0.7), 0.9);
    if (Math.random() < dt * 3) this.fx.put(Puff.Smoke, p.x, p.y, p.z, n.x * 0.4, 0.5, n.z * 0.4, 0.28, 0.55);
    if (Math.random() < dt * 5) this.crumbs(l, at, normal, 1, 0.06);
  }
  private crumbs(l: Lode, at: V3, out: V3, n: number, size: number) { for (let i = 0; i < n; i++) this.throw(0, l.spec.ore, 0, at, V().copy(out).multiplyScalar(rnd(1, 3.4)).addScaledVector(l.up, rnd(0.4, 2.6)), size * rnd(0.6, 1.5), rnd(2, 5)); }
  private throw(shape: 0 | 1 | 2, ore: string, n: number, pos: V3, vel: V3, size: number, life: number) {
    if (this.loose.length > 150) { const i = this.loose.findIndex((x) => !x.n); if (i >= 0) this.drop(i); }
    const bit = { shape, pos: pos.clone().add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(size)), quat: new THREE.Quaternion().setFromAxisAngle(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), rnd(0, TAU)), size, ore };
    this.bed.bits.push(bit);
    this.loose.push({ bit, vel: vel.add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))), spin: V(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), age: 0, life, size, n, still: false, pull: 0, soft: rnd(0.75, 1.25) });
  }
  private drop(i: number) { const l = this.loose[i]!; this.bed.bits.splice(this.bed.bits.indexOf(l.bit), 1); this.loose.splice(i, 1); }

  /** A piece has come off with `n` ore in it. */
  burst(l: Lode, i: number, n: number, o: Off, last: boolean) {
    const p = l.form!.pieces[i]!, s = l.slot.size, mid = l.mid(i, V()), out = V().copy(mid).sub(l.slot.pos).addScaledVector(l.up, -a.copy(mid).sub(l.slot.pos).dot(l.up)), look = V().copy(o.from).sub(mid).normalize();
    if (out.lengthSq() < 0.02) out.copy(look); out.normalize().lerp(look, 0.45).normalize();
    const crystal = metalOf(l.spec.ore) === 0, hard = 0.55 + 0.9 * o.hard, wide = p.r * s, tall = (p.hi - p.lo) * s * 0.35;
    this.stage(l);
    const q = this.at(mid, V());
    for (let k = 0; k < 7 + 6 * wide; k++) this.fx.put(Puff.Dust, q.x + rnd(-1, 1) * wide * 0.7, q.y + rnd(-1, 1) * tall, q.z + rnd(-1, 1) * wide * 0.7, rnd(-1.6, 1.6) * hard, rnd(0.2, 1.7) * hard, rnd(-1.6, 1.6) * hard, rnd(0.8, 1.7) * (0.6 + wide * 0.6));
    this.fx.burst(Puff.Spark, 10, q.x, q.y, q.z, 0, 2.5, 0, 5);
    if (crystal) this.fx.burst(Puff.Glass, 12, q.x, q.y, q.z, 0, 2, 0, 4.5);
    const spot = () => V().copy(mid).addScaledVector(l.up, rnd(-tall, tall)).add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(wide * 0.45));
    for (let k = 0, m = Math.round(4 + 5 * wide); k < m; k++) this.throw(0, l.spec.ore, 0, spot(), V().copy(out).multiplyScalar(rnd(0.6, 3.2) * hard).addScaledVector(l.up, rnd(0.6, 3.6) * hard), rnd(0.1, 0.34) * (0.6 + 0.5 * wide), rnd(5, 9));
    const lumps = Math.min(n, 4);
    for (let k = 0; k < lumps; k++) { const each = Math.floor((n * (k + 1)) / lumps) - Math.floor((n * k) / lumps); this.throw(crystal ? 2 : 1, l.spec.ore, each, spot(), V().copy(out).multiplyScalar(rnd(1, 2.8) * hard).addScaledVector(l.up, rnd(2.2, 4.4) * hard), 0.15 + 0.05 * Math.min(3, each) + 0.02 * s, 60); }
    // Now and then there is something in there that nobody put there lately.
    if (last && hash32(l.spec.seed, 77) % 100 < (l.spec.form === 'mother' ? 60 : 5)) this.throw(2, 'shard', 1, spot(), V().copy(l.up).multiplyScalar(4), 0.28, 60);
    this.c.audio.crack(this.near(mid), crystal, p.r * s);
    this.c.shake((0.1 + 0.16 * p.r * s) * this.near(mid));
  }
  private near(p: V3) { const f = this.feet; return f ? 1 / (1 + f.distanceTo(p) / 14) : 0.05; }
  /** The player's, if they are here. */
  private get feet() { return this.c.feet && (this.c.room?.deck ?? null) === this.rock.deck ? this.c.feet : null; }

  // ---- Charges

  private place(l: Lode) {
    const c = this.c, f = this.feet;
    if (!f || !c.pack.take('bomb')) return;
    const up = this.rock.up(f, V()), from = V().copy(f).addScaledVector(up, 1.1), n = V(), to = V().copy(l.slot.pos).addScaledVector(l.up, Math.min(0.9, l.high * 0.4)).sub(from), h = l.ray(from, to.clone().normalize(), 9, n);
    const pos = h ? from.clone().addScaledVector(to.normalize(), h.d - 0.02) : from.add(to);
    const { group, lamp } = bombMesh(this.rock.lit);
    const quat = new THREE.Quaternion().setFromUnitVectors(Y, h ? n : up);
    group.position.copy(pos); group.quaternion.copy(quat);
    this.rock.group.add(group);
    this.fuses.push({ pos, quat, t: FUSE, beep: 0, mesh: group, lamp });
    c.audio.reload(undefined, true);
    c.say('Charge set', 'Get away from it.');
  }
  private burn(dt: number) {
    for (const f of [...this.fuses]) {
      f.t -= dt; f.beep -= dt;
      if (f.beep <= 0) { f.beep = clamp(f.t * 0.2, 0.07, 0.7); this.c.audio.fuse(this.near(f.pos), 1 - f.t / FUSE); (f.lamp.material as THREE.MeshBasicMaterial).color.setRGB(14, 1.4, 0.4); }
      else (f.lamp.material as THREE.MeshBasicMaterial).color.multiplyScalar(Math.exp(-dt * 11));
      if (f.t > 0) continue;
      this.fuses.splice(this.fuses.indexOf(f), 1);
      this.scrap(f);
      this.bang(f.pos);
    }
  }
  private scrap(f: Fuse) { f.mesh.removeFromParent(); f.mesh.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
  /** A blasting charge goes off at `at`. */
  bang(at: V3) {
    const c = this.c, near = this.near(at), up = this.rock.up(at, V());
    let close: Lode | null = null, cd = 30;
    for (const l of this.lodes) { const d = l.slot.pos.distanceTo(at); if (d < cd) { cd = d; close = l; } }
    if (close) {
      this.stage(close);
      const p = this.at(at, V());
      this.fx.burst(Puff.Fire, 26, p.x, p.y, p.z, 0, 3, 0, 6.5, 2.1, 0.9); this.fx.burst(Puff.Spark, 60, p.x, p.y, p.z, 0, 6, 0, 15, 1.6, 1.8); this.fx.burst(Puff.Smoke, 14, p.x, p.y, p.z, 0, 2, 0, 4, 1.7, 1.1); this.fx.burst(Puff.Dust, 30, p.x, 0.2, p.z, 0, 1.2, 0, 9, 2.4, 1.6);
    }
    for (const l of this.lodes) if (l.slot.pos.distanceTo(at) < BLAST + l.reach) l.blast(at, BLAST, 4, { extra: 0.4, from: at.clone().addScaledVector(up, -1), hard: 1.5 });
    c.audio.boom(26, near);
    c.shake(1.1 * near ** 0.6);
    const f = this.feet;
    if (f) {
      const d = f.distanceTo(at), k = saturate(1 - (d - 1.5) / BLAST);
      if (k > 0) { c.shove(V().copy(f).sub(at).normalize().multiplyScalar(4 + 9 * k).addScaledVector(up, 3 + 4 * k), 0.2 + 0.7 * k); c.hurt(12 + 50 * k); }
      // Out of doors the weapons have axes of their own, so whoever is standing there only gets a fright.
      if (this.rock.deck) { const out: Target[] = []; c.quarry.near(at, BLAST, out); for (const t of out) if (!(t.key instanceof Lode)) { const to = V().copy(t.mid).sub(at), r = to.length(); t.blow({ damage: 130 * (1 - r / (BLAST + t.r)), dir: to.normalize(), at: t.mid.clone(), punch: 9, how: 'blast', arm: SMALL_ARM.breacher }); } }
    }
  }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    this.c = c;
    // One of these does the growing for all of them.
    if (OPEN.values().next().value === this) growForms(2.5);
    const eye = this.feet ?? (this.rock.deck ? this.rock.deck.toLocal(c.cam, V()) : c.near);
    for (const l of this.lodes) if (!l.form && l.slot.far < 300) l.form = lodeForm(l.spec.form, l.spec.variant, l.slot.far);
    this.bed.update(dt, eye);
    this.burn(dt);
    this.fly(dt);
    this.fx.update(dt, this.rock.gravity);
  }
  private fly(dt: number) {
    const f = this.feet, g = this.rock.gravity, chest = f ? V().copy(f).addScaledVector(this.rock.up(f, a), 1.05) : null, up = V();
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const l = this.loose[i]!, p = l.bit.pos;
      l.age += dt;
      if (l.n) {
        const d = chest ? p.distanceTo(chest) : 1e9;
        if (l.age > 0.85 * l.soft && d < FETCH) {
          l.pull = Math.min(1, l.pull + dt * 1.4); l.still = false;
          const v = 3 + 15 * l.pull;
          l.vel.lerp(b.copy(chest!).sub(p).normalize().multiplyScalar(v), damp(3 + 9 * l.pull, dt));
          p.addScaledVector(l.vel, dt);
          l.bit.size = l.size * smoothstep(0.1, 1.6, d + 0.25);
          this.turn(l, dt);
          if (d < 0.65 || p.distanceTo(chest!) < 0.65 || (l.pull >= 1 && l.age > 9)) { this.keep(l); this.drop(i); }
          continue;
        }
        l.pull = 0;
        if (d > 60 || l.age > l.life) { this.keep(l); this.drop(i); continue; }
      } else if (l.age > l.life) { l.bit.size -= l.size * dt * 1.6; if (l.bit.size <= 0.01) { this.drop(i); continue; } }
      if (l.still) continue;
      this.rock.up(p, up);
      l.vel.addScaledVector(up, -g * dt);
      p.addScaledVector(l.vel, dt);
      this.turn(l, dt);
      const over = this.rock.over(p) - l.bit.size * 0.32;
      if (over < 0) {
        p.addScaledVector(up, -over);
        const v = l.vel.dot(up);
        if (v < 0) { l.vel.addScaledVector(up, -v * (v < -1 ? 1.38 : 1)).multiplyScalar(0.62); l.spin.multiplyScalar(0.55); if (v < -1.6 && l.bit.size > 0.12) this.c.audio.pebble(this.near(p) * saturate(-v / 7), l.bit.shape === 2); }
        if (l.vel.lengthSq() < 0.12) l.still = true;
      }
    }
  }
  private turn(l: Loose, dt: number) { const w = l.spin.length(); if (w > 0.05) l.bit.quat.premultiply(q0.setFromAxisAngle(n0.copy(l.spin).divideScalar(w), w * dt)); }
  private keep(l: Loose) {
    this.c.pack.add(l.bit.ore, l.n);
    pops.add(l.bit.ore, l.n);
    this.c.audio.pick(ITEM[l.bit.ore]?.worth ?? 10);
  }

  // ---- Offered to whoever is standing about

  acts(feet: V3): Act[] {
    const n = this.c.pack.count('bomb');
    if (!n || this.fuses.length > 3) return [];
    let best: Lode | null = null, bd = 2.2;
    for (const l of this.lodes) { if (!l.form || l.done) continue; const d = l.slot.pos.distanceTo(feet) - l.reach; if (d < bd) { bd = d; best = l; } }
    const l = best;
    return l ? [{ key: `bomb${l.spec.id}`, pos: feet.clone().lerp(l.slot.pos, 0.35), reach: 6, label: `Set a blasting charge (${n})`, hold: 0.7, do: () => this.place(l) }] : [];
  }
  /** Marks what is within `range`, and says so in a few words. */
  scan(feet: V3, range: number): string | null {
    let n = 0, best: Lode | null = null;
    for (const l of this.lodes) {
      if (l.done || l.slot.pos.distanceTo(feet) > range * (l.spec.form === 'mother' ? 1.7 : 1)) continue;
      l.marked = this.c.time + 100; n++;
      if (!best || worthOf(l) > worthOf(best)) best = l;
    }
    return best ? `${n === 1 ? 'One deposit' : `${n} deposits`} near, the best of them ${ITEM[best.spec.ore]!.name.toLowerCase()}` : null;
  }
  sights(feet: V3): Sight[] {
    const out: Sight[] = [];
    for (const f of this.fuses) out.push({ key: 'fuse', pos: f.pos.clone().addScaledVector(this.rock.up(f.pos, a), 0.6), label: f.pos.distanceTo(feet) < BLAST + 1.5 ? 'Too close' : 'Blasting charge', sub: `${Math.max(0, f.t).toFixed(1)} s`, edge: true });
    const near = [...this.lodes].filter((l) => l.marked > this.c.time && !l.done).map((l) => ({ l, d: l.slot.pos.distanceTo(feet) })).filter((x) => x.d > 9).sort((x, y) => x.d - y.d).slice(0, 7);
    for (const { l, d } of near) out.push({ key: `lode${l.spec.id}`, pos: V().copy(l.slot.pos).addScaledVector(l.up, l.high + 0.7 + d * 0.012), label: l.name, sub: `${l.spec.tier > 1 && l.spec.form !== 'mother' ? 'large, ' : ''}${Math.round(d)} m` });
    return out;
  }

  dispose() {
    for (const l of this.loose) if (l.n) { this.c.pack.add(l.bit.ore, l.n); pops.add(l.bit.ore, l.n); }
    this.loose.length = 0;
    // Left behind: gone off without anybody to admire it.
    for (const f of this.fuses) this.scrap(f);
    this.fuses.length = 0;
    this.lodes.clear();
    this.bed.dispose(); this.fx.dispose();
    OPEN.delete(this);
  }
}
const worthOf = (l: Lode) => (ITEM[l.spec.ore]?.worth ?? 1) * l.spec.units;

/** A tin with a lamp on it and two bands round it. */
function bombMesh(lit: LitUniforms) {
  const group = new THREE.Group(), m = (g: THREE.BufferGeometry, hex: number, y: number, metal = 0.2) => { const x = new THREE.Mesh(g, patchLit(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55, metalness: metal }), lit, { key: 'tin' })); x.position.y = y; x.castShadow = true; group.add(x); return x; };
  m(new THREE.CylinderGeometry(0.13, 0.15, 0.16, 14), 0x8f2310, 0.08); m(new THREE.CylinderGeometry(0.158, 0.158, 0.035, 14), 0x2a2a2c, 0.03, 0.7); m(new THREE.CylinderGeometry(0.142, 0.142, 0.03, 14), 0xb8a040, 0.11, 0.5); m(new THREE.CylinderGeometry(0.05, 0.06, 0.05, 10), 0x2a2a2c, 0.185, 0.7);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), new THREE.MeshBasicMaterial({ color: 0x300400 }));
  lamp.position.y = 0.22; group.add(lamp);
  return { group, lamp };
}
