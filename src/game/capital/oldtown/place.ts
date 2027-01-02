import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { Kit, K } from '../../../render/stationkit';
import { BRASS, IRON, swag } from '../../../render/capital/folk';
import { HONEY, ROSE, WARM, cat, dress, front, garden, glowworm, moon, paveCourt, paveLane, table, washing, type P3 } from '../../../render/capital/oldtown';
import { css } from '../../../render/steads/nightlife-room';
import { WARDS } from '../../../universe/capital';
import { along, longOf, nearest, type House, type Lane, type Town } from '../../../universe/capital/oldtown/lanes';
import { townOf, type OldId } from '../../../universe/capital/oldtown/plots';
import { freshOld, mendOld, type OldSave } from '../../../universe/capital/oldtown/save';
import type { TalkOption } from '../../../ui/talk';
import type { Act, Ctx, Sight } from '../../field';
import type { Soul } from '../../places/open';
import { sky } from '../../shelter';
import { PlotPlace, type PlotStead } from '../kit';
import { reignOf } from '../reign';
import { enterShop, shutWhy, type ShopDef } from '../shop';
import { SHOUTS, STREET } from './words';
import { Voice } from './voice';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mended = new WeakSet<object>();
export function oldSave(c: Pick<Ctx, 'bag'>): OldSave { const b = c.bag<OldSave>('prime-oldtown', freshOld); if (!mended.has(b)) { mendOld(b); mended.add(b); } return b; }
/** A deed of the street's: counted, felt, paid for and said, and worth less every time. */
export function deed(c: Ctx, word: string, pay: number, title: string, sub: string, why: string): number {
  const R = reignOf(c), d = WARDS.oldtown.deeds!.find((q) => q.key === `oldtown.${word}`)!, n = R.do(d.key), k = 1 / (1 + 0.9 * (n - 1)); R.sway('oldtown', Math.round(d.sway * k * 10) / 10, why); const got = Math.round(pay * (n > 1 ? 0.3 : 1)); if (got) { c.deals.earn(got); c.audio.coin(); } if (n === 1) c.audio.discover(); else c.audio.confirm();
  c.announce(title, `${sub}${got ? ` ${got} cr.` : ''}`, 7); c.keep(); return n;
}
/** What one knows, as far as anybody here can tell. */
export const note = (c: Ctx, l: 'papers' | 'tune' | 'seen' | 'boxes', w: string) => { const s = oldSave(c); if (s[l].includes(w)) return false; s[l].push(w); c.keep(); return true; };

interface Spot { key: string; x: number; y: number; z: number; reach: number; label: string | (() => string | null); run(): void; hold?: number; off?: () => string | null; first?: boolean }
export interface Who { id: string; name?: string; title?: string; x: number; z: number; y?: number; to?: readonly [number, number]; pose?: Soul['pose']; act?: Soul['act']; cast?: number; cloth?: Rgb; trim?: Rgb; hat?: number; scale?: number; child?: boolean; meet?(): void; lines?: readonly string[]; reach?: number; when?(): boolean }
interface Stroll { s: Soul; l: Lane; long: number; at: number; dir: number; u: number; v: number; rest: number; night: boolean; dry: boolean }
interface Cat { m: THREE.Mesh[]; at: P3; to: P3 | null; face: number; wait: number; t: number }
const COATS: readonly Rgb[] = [[0.3, 0.1, 0.06], [0.1, 0.18, 0.22], [0.34, 0.26, 0.12], [0.16, 0.2, 0.1], [0.3, 0.16, 0.2], [0.12, 0.11, 0.16], [0.42, 0.34, 0.24]], FUR: readonly Rgb[] = [[0.28, 0.13, 0.04], [0.035, 0.035, 0.04], [0.36, 0.33, 0.28], [0.15, 0.13, 0.11]];

/** One of the five blocks of the street: paved, hung with lanterns, lived in. What is particular to each is put there in `furnish`, and what it does, in `live`. */
export abstract class OldPlace extends PlotPlace {
  protected k = new Kit(); readonly T: Town; readonly r: Rng; readonly voice: Voice; protected spots: Spot[] = []; protected signs: { key: string; x: number; y: number; z: number; label: string; sub?: string; far: number; job?: () => boolean }[] = []; protected settled = false;
  private walks: Stroll[] = []; private cats: Cat[] = []; private near: THREE.Object3D[] = []; private hisM: THREE.Mesh | null = null; private freeM: THREE.Mesh | null = null; private held = -1; private greeted = false; private talked = 0; protected t2 = 0;
  constructor(s: PlotStead, b: PlanetBody, c: Ctx, readonly id: OldId) { super(s, b, c); this.T = townOf(id); this.r = new Rng(hash32(s.seed, 0x01dd)); this.voice = new Voice(c); this.bin.push(this.voice); }
  get save() { return oldSave(this.c); }
  get night() { const h = this.hour; return h < 5.6 || h > 18.3; }
  protected furnish(): Generator<void, void> | void { /* Some are content. */ }
  protected live(_dt: number): void { /* As it was. */ }
  protected hello(): readonly [string, string] | null { return null; }
  protected bareOf(_h: House): boolean { return false; }

  begin(): this {
    const least = this.c.world.least; this.most = least ? 9 : this.c.world.pipe.spec.shadow > 1024 ? 24 : 16; const g = this.build(), step = () => { if (!g.next().done) this.soon(step); }; this.later(step); this.later(() => { for (const l of this.lamps) l.p *= 3.2; }); this.finish(this.k, 0.05);
    this.later(() => { this.near.push(this.group.children[this.group.children.length - 1]!); this.settled = true; this.feel(); }); return this;
  }
  private *build(): Generator<void, void> {
    const k = this.k, T = this.T, g = this.ground, ways = T.lanes.filter((l) => !l.water && !l.road), r = this.r, lean = this.c.world.lean < 1 || this.c.world.least;
    for (const [i, l] of ways.entries()) yield* paveLane(k, l, g, hash32(this.stead.seed, i)); for (const [i, c] of T.courts.entries()) if (c.r < 20 && !c.bare) yield* paveCourt(k, c, g, hash32(this.stead.seed, 99, i)); for (const [i, q] of T.gardens.entries()) { garden(k, q, g, hash32(this.stead.seed, 7, i)); if (i % 6 === 5) yield; } yield;
    const inner = (h: House) => ways.some((l) => l.pts.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < l.half + Math.max(h.hx, h.hz) + 2.5)) || T.courts.some((c) => Math.hypot(c.x - h.x, c.z - h.z) < c.r + h.hz + 2);
    let n = 0; for (const h of T.houses) { if (!h.front || this.bareOf(h)) continue; dress(k, h, g, this.lamps, { sign: true, lean: lean || !inner(h) }); if (++n % 4 === 0) yield; }
    // Over the lanes: lanterns on a line, washing on the next, by turns, wherever there is a wall on either side to tie it to.
    for (const l of ways) { if (l.snicket) continue; const long = longOf(l); let i = r.int(0, 1); for (let s = 7; s < long - 5; s += r.range(6.5, 10), i++) { const p = along(l, s / long), e = l.half + 0.3, y = g(p.x, p.z), a: P3 = [p.x - p.dz * e, y + r.range(4.6, 6.2), p.z + p.dx * e], b: P3 = [p.x + p.dz * e + p.dx, y + r.range(4.6, 6.2), p.z - p.dx * e + p.dz]; if (this.wall(a) + this.wall(b) < 2) continue; if (i % 2) washing(k, a, b, r); else { swag(k, a, b, 0.7, 3, (q, j) => glowworm(k, q[0], q[1], q[2], j === 2 ? 0.27 : 0.2, j % 2 ? WARM : HONEY, 3.8, r.range(-0.1, 0.1))); this.lamps.push({ x: (a[0] + b[0]) / 2, y: y + 4, z: (a[2] + b[2]) / 2, c: WARM, p: 8.5, r: 15, far: true }); } } yield; }
    for (const c of T.courts) if (c.r >= 5.5 && c.r <= 12) for (let i = 0; i < 2; i++) { const a = r.range(0, 6.2), q = c.r * 0.62, x = c.x + Math.sin(a) * q, z = c.z + Math.cos(a) * q; table(k, r, this.lamps, [x, g(x, z) + 0.03, z]); this.S.box({ x, z, r: 0, hx: 0.45, hz: 0.45, y0: g(x, z) - 0.5, y1: g(x, z) + 0.75 }); } yield;
    const more = this.furnish(); if (more) yield* more; this.people2(ways); this.catsIn(ways); yield; this.ruled(ways); yield;
    for (const h of T.houses) if (r.chance(0.035)) this.fires.push({ x: h.x, y: h.h + 4, z: h.z, size: 0, smoke: 0.24 });
  }
  /** 1 if there is a house just behind a spot on the edge of a lane. */
  protected wall(p: P3): number { for (const h of this.T.houses) { const dx = p[0] - h.x, dz = p[2] - h.z, c = Math.cos(h.r), s = Math.sin(h.r); if (h.h > p[1] - 0.5 && Math.abs(c * dx - s * dz) < h.hx + 0.3 && Math.abs(s * dx + c * dz) < h.hz + 1) return 1; } return 0; }
  private people2(ways: readonly Lane[]) { const L = ways.filter((l) => !l.snicket), n = this.c.world.least ? 5 : this.c.world.lean < 1 ? 9 : 15; for (let i = 0; i < n; i++) { const l = L[Math.min(L.length - 1, Math.floor(this.r.next() ** 1.5 * L.length))]!, at = this.r.next(), child = i % 7 === 6, p = along(l, at), s = this.person({ id: `st${i}`, x: p.x, z: p.z, child, cast: this.r.int(0, 2), cloth: this.r.pick(COATS), hat: this.r.chance(0.3) ? 1 : 0, scale: this.r.range(0.93, 1.05), lines: child ? SHOUTS.child : [] }); s.curious = false; this.walks.push({ s, l, long: longOf(l), at, dir: this.r.chance(0.5) ? 1 : -1, u: this.r.range(-0.6, 0.6) * l.half, v: child ? 1.9 : this.r.range(0.7, 1.3), rest: 0, night: this.r.chance(0.55), dry: this.r.chance(0.6) }); } }
  /** Lines for whoever is walking about, by how things are. */
  private word(child: boolean) { const g = this.grip, L = child ? SHOUTS.child : this.save.n.fest! > this.c.deals.p.clock ? SHOUTS.fest : sky.cover ? SHOUTS.rain : g >= 60 ? STREET.his : g < 25 ? STREET.free : this.night ? STREET.night : STREET.day; return L[(this.talked++ * 7 + this.stead.seed) % L.length]!; }
  private stroll(dt: number) { const wet = sky.cover, shut = this.grip >= 85; for (const w of this.walks) { const s = w.s; if (s.hp <= 0) continue; const gone = (wet && !w.dry) || (this.night && !w.night && !wet) || (shut && w.night === w.dry); if (gone !== !!s.gone) s.gone = gone; if (gone) continue; const close = Math.hypot(s.pos.x - this.me.x, s.pos.z - this.me.z); if (close < 1.5 && !w.rest) w.rest = 1.6; if (w.rest > 0) { w.rest = Math.max(0, w.rest - dt); s.march = 0; if (close < 3) s.face.lerp(V(this.me.x - s.pos.x, 0, this.me.z - s.pos.z).normalize(), Math.min(1, dt * 5)).normalize(); continue; } const v = w.v * (wet ? 2.1 : 1); w.at += (w.dir * v * dt) / w.long; if (w.at < 0.01 || w.at > 0.99) { w.dir = -w.dir; w.at = clamp(w.at, 0.011, 0.989); w.rest = 2; } else if (Math.random() < dt * 0.02) w.rest = 2 + Math.random() * 6; const p = along(w.l, w.at); s.pos.set(p.x - p.dz * w.u, 0, p.z + p.dx * w.u); s.pos.y = Math.max(this.ground(s.pos.x, s.pos.z) + 0.05, this.S.floor(s.pos.x, this.ground(s.pos.x, s.pos.z) + 2.6, s.pos.z)); s.face.lerp(V(p.dx * w.dir, 0, p.dz * w.dir), Math.min(1, dt * 6)).normalize(); s.march = v; } }
  // ---- Cats, or what passes for them
  private catsIn(ways: readonly Lane[]) { const n = this.c.world.least ? 2 : this.c.world.lean < 1 ? 3 : 6, M = this.many(); for (let i = 0; i < n; i++) { const f = this.r.pick(FUR), a = cat(f, true), b = cat(f, false), l = this.r.pick(ways), p = this.perch(l, this.r.next()); this.cats.push({ m: [this.mesh(a, undefined, M, false), this.mesh(b, undefined, M, false)], at: p, to: null, face: this.r.range(0, 6), wait: 0, t: this.r.range(0, 9) }); this.near.push(...this.cats[i]!.m); const q = this.cats[i]!; const sp = this.spot(`cat${i}`, 0, 0, 0, () => (q.to ? null : 'Say hello to the cat'), () => { this.voice.meow(1); this.c.say('It looks at you', this.r.pick(SHOUTS.cat)); note(this.c, 'seen', `cat${this.id}${i}`); q.wait = 14; }, { reach: 1.5 }); Object.defineProperties(sp, { x: { get: () => q.at[0] }, y: { get: () => q.at[1] }, z: { get: () => q.at[2] } }); } }
  private perch(l: Lane, at: number): P3 { const p = along(l, at), e = l.half * 0.86 * (this.r.chance(0.5) ? 1 : -1), x = p.x - p.dz * e, z = p.z + p.dx * e; return [x, this.ground(x, z) + 0.08, z]; }
  private prowl(dt: number) { const near = this.far < 120; for (const q of this.cats) { const [A, B] = q.m as [THREE.Mesh, THREE.Mesh]; A.visible = near && !q.to; B.visible = near && !!q.to; if (!near) continue; q.t += dt; q.wait -= dt; const dx = this.me.x - q.at[0], dz = this.me.z - q.at[2], d = Math.hypot(dx, dz); if (!q.to) { A.position.set(...q.at); A.rotation.y = d < 7 ? Math.atan2(dx, dz) : q.face; A.scale.y = 1 + 0.02 * Math.sin(q.t * 2); const fast = this.c.walker ? this.c.walker.vel.length() : 0; if (((d < 3.4 && fast > 4.4) || (q.wait < -40 && Math.random() < dt * 0.05)) && q.wait < 0) { let best: P3 | null = null; for (const l of this.T.lanes) { if (l.water || l.road) continue; const n = nearest(l, q.at[0], q.at[2]); if (n.d < l.half + 1) { best = this.perch(l, clamp(n.at + (this.r.chance(0.5) ? 1 : -1) * (14 / longOf(l)), 0.02, 0.98)); break; } } if (best) { q.to = best; if (d < 4) this.voice.meow(0.8); } q.wait = 0; } } else { const ex = q.to[0] - q.at[0], ez = q.to[2] - q.at[2], l = Math.hypot(ex, ez), v = d < 8 ? 5.5 : 1.2; if (l < 0.2) { q.to = null; q.wait = 0; q.face = this.r.range(0, 6); } else { q.at[0] += (ex / l) * Math.min(l, v * dt); q.at[2] += (ez / l) * Math.min(l, v * dt); q.at[1] = this.ground(q.at[0], q.at[2]) + 0.07; B.position.set(q.at[0], q.at[1] + Math.abs(Math.sin(q.t * v * 2.4)) * 0.05, q.at[2]); B.rotation.set(Math.sin(q.t * v * 2.4) * 0.09, Math.atan2(ex, ez), 0); } } } }

  // ---- Whose street it is
  private ruled(ways: readonly Lane[]) {
    const H = new Kit(), F = new Kit(), g = this.ground, r = this.r, main = ways.filter((l) => !l.snicket); for (const l of main) { const long = longOf(l); let i = 0; for (let s = 5; s < long - 4; s += 11, i++) { const p = along(l, s / long), y = g(p.x, p.z), e = l.half + 0.1, sd = i % 2 ? 1 : -1, x = p.x - p.dz * e * sd, z = p.z + p.dx * e * sd;
      // His: a straight line of chalk down the middle of everything, and his banner on a pole that is plumb.
      if (i % 3 === 0) { H.mat([0.1, 0.1, 0.11]).rod([x, y, z], [x, y + 4.4, z], 0.035, 6); H.at(x, y + 4.3, z, () => { H.mat([0.34, 0.015, 0.02], K.leaf); for (const a of [0, 1]) { const q = a ? -0.01 : 0.01, P: P3[] = [[0.05, 0, q], [0.85, 0, q], [0.85, -1.9, q], [0.05, -1.9, q]]; if (a) H.quad(P[0]!, P[1]!, P[2]!, P[3]!); else H.quad(P[3]!, P[2]!, P[1]!, P[0]!); } H.mat(BRASS); for (const a of [-1, 1]) { const v = a * 0.025, D: P3[] = [[0.45, -0.45, v], [0.72, -0.8, v], [0.45, -1.15, v], [0.18, -0.8, v]]; for (let j = 0; j < 4; j++) H.bar(D[j]!, D[(j + 1) % 4]!, 0.035, 0.02); for (const q of [0, 0.16]) { H.bar([0.33, -0.92 + q, v], [0.45, -0.78 + q, v], 0.035, 0.02); H.bar([0.45, -0.78 + q, v], [0.57, -0.92 + q, v], 0.035, 0.02); } } }, Math.atan2(p.dx, p.dz) + Math.PI / 2); }
      const a: P3 = [p.x - p.dz * e, y + 4.3, p.z + p.dx * e], b: P3 = [p.x + p.dz * e, y + 4.5, p.z - p.dx * e]; if (this.wall(a) + this.wall(b) === 2) { const t = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), cx = Math.cos(t) * 0.17, sz = -Math.sin(t) * 0.17; swag(F, a, b, 0.5, 13, (q, j) => { if (j % 5 === 3) return moon(F, q[0], q[1], q[2], 0.2, [HONEY, ROSE, WARM][(i + j) % 3]!, 2.4); F.mat(([[0.6, 0.1, 0.07], [0.68, 0.45, 0.08], [0.12, 0.34, 0.36], [0.64, 0.58, 0.46], [0.2, 0.36, 0.14]] as Rgb[])[(i + j) % 5]!, K.leaf); F.tri([q[0] - cx, q[1], q[2] - sz], [q[0] + cx, q[1], q[2] + sz], [q[0], q[1] - 0.42, q[2]]); F.tri([q[0] + cx, q[1], q[2] + sz], [q[0] - cx, q[1], q[2] - sz], [q[0], q[1] - 0.42, q[2]]); }); } } const c = new Kit(); void c; for (let s = 1; s < long - 1; s += 2.2) { const p = along(l, s / long), q = along(l, Math.min(1, (s + 1.5) / long)); H.mat([0.7, 0.7, 0.68], K.leaf); const w = 0.05; H.quad([p.x - w, g(p.x, p.z) + 0.1, p.z], [q.x - w, g(q.x, q.z) + 0.1, q.z], [q.x + w, g(q.x, q.z) + 0.1, q.z], [p.x + w, g(p.x, p.z) + 0.1, p.z]); } }
    void r; const M = this.many(); this.hisM = this.mesh(H, undefined, M); this.freeM = this.mesh(F, undefined, M);
  }
  private feel() { const g = this.grip, fest = this.feast; const k = g + (fest ? 1000 : 0); if (k === this.held) return; this.held = k; if (this.hisM) this.hisM.visible = g >= 60; if (this.freeM) this.freeM.visible = g < 25 || fest; this.turned(g); }
  protected turned(_g: number) { /* Flags are seen to. */ }
  /** The hidden night is on: for so many seconds of play after the bell. */ get feast() { return (this.save.n.fest ?? 0) > this.c.deals.p.clock; }

  // ---- People, and things to do
  protected person(o: Who): Soul {
    const seed = hash32(this.stead.seed, [...o.id].reduce((n, q) => (n * 31 + q.charCodeAt(0)) | 0, 7)) >>> 0, r = new Rng(seed), y = o.y ?? Math.max(this.ground(o.x, o.z) + 0.05, this.S.floor(o.x, this.ground(o.x, o.z) + 1.5, o.z)), to = o.to ?? [0, 0], f = V(to[0] - o.x, 0, to[1] - o.z); if (f.lengthSq() < 0.01) f.set(0, 0, 1); f.normalize();
    const s = this.add({ pos: V(o.x, y, o.z), face: f, seed, cast: o.cast ?? seed % 3, cloth: o.cloth ?? r.pick(COATS), trim: o.trim ?? r.pick(COATS), scale: o.child ? 0.6 : o.scale ?? 1, spared: o.child, hat: o.hat ?? 0, pose: o.pose ?? 'stand', act: o.act ?? null, curious: !o.act }); let n = seed % 5;
    if (o.meet || o.lines) { const name = o.name ?? (o.child ? 'A child' : 'Somebody from the street'), sp = this.spot(`who${o.id}`, 0, 0, 0, () => (s.gone || s.hp <= 0 || (o.when && !o.when()) ? null : o.name ? `Talk to ${o.name}` : o.child ? 'Talk to the child' : 'Talk'), () => { if (o.meet) return o.meet(); this.c.audio.blip(); this.c.shout(name, o.lines!.length && !o.child ? o.lines![n++ % o.lines!.length]! : this.word(!!o.child)); }, { reach: o.reach ?? 2.5 }); const live = { x: { get: () => s.pos.x }, y: { get: () => s.pos.y }, z: { get: () => s.pos.z } }; Object.defineProperties(sp, live); if (o.title) this.signs.push(Object.defineProperties({ key: `n${o.id}`, x: 0, y: 0, z: 0, label: name, sub: o.title, far: 15, job: undefined }, { ...live, y: { get: () => (s.gone ? -99 : s.pos.y + 2.1) } })); }
    return s;
  }
  protected spot(key: string, x: number, y: number, z: number, label: Spot['label'], run: () => void, o: Partial<Pick<Spot, 'reach' | 'hold' | 'off' | 'first'>> = {}) { const s: Spot = { key, x, y, z, label, run, reach: o.reach ?? 2.2, hold: o.hold, off: o.off, first: o.first }; this.spots.push(s); return s; }
  protected sign(key: string, x: number, y: number, z: number, label: string, sub?: string, far = 40, job?: () => boolean) { this.signs.push({ key, x, y, z, label, sub, far, job }); }
  /** In front of a house's door. */
  protected porch(h: House, off = 1.1): { x: number; y: number; z: number; a: number } { const { p, a } = front(h, 0, 0.4, off); return { x: p[0], y: this.ground(p[0], p[2]), z: p[2], a }; }
  /** A door of a shop that is open to anybody. */
  protected shop(h: House, def: ShopDef, sub: string) { const q = this.porch(h); this.spot(`door${def.id}`, q.x, q.y, q.z, `Go into ${def.name}`, () => { enterShop(this.c, def, { pos: this.seat.global(q.x, q.y, q.z, V()), town: 'Old Crook Street' }); }, { reach: 2.5, first: true, off: () => shutWhy(this.c, def, this.hour) }); this.sign(`door${def.id}`, q.x, q.y + 3.6, q.z, def.name, sub, 30); return q; }
  /** Anybody here talking. */
  ask(name: string, title: string, line: string, o: TalkOption[], bye = 'I should go', c: Rgb = WARM) { this.c.audio.blip(); this.say({ name, title, css: css(c) }, line, o, bye); }
  tell(name: string, title: string, line: string, back: (() => void) | null, bye = 'I see') { this.ask(name, title, line, back ? [{ label: 'Something else', pick: back }] : [], bye); }
  protected shut() { this.c.talk.close(); }
  private out: Act[] = [];
  acts(): Act[] { const o = this.out; o.length = 0; if (this.far > 130 || !this.settled || !this.c.feet) return o; const m = this.me; for (const s of this.spots) { const dx = s.x - m.x, dz = s.z - m.z; if (dx * dx + dz * dz > 26 || Math.abs(s.y - m.y) > 2.4) continue; const l = typeof s.label === 'string' ? s.label : s.label(); if (l) o.push({ ...this.act(s.key, s.x, s.y, s.z, s.reach, l, s.run, { hold: s.hold, off: s.off?.() ?? null }), first: s.first }); } return o; }
  sights(): Sight[] { if (this.far > 150 || !this.settled) return []; const m = this.me; return this.signs.filter((s) => { if (s.y < -50 || (s.job && !s.job())) return false; const d = Math.hypot(s.x - m.x, s.z - m.z); return s.job ? d > 3 && d < 180 : d > 4 && d < s.far && Math.abs(s.y - m.y) < 14; }).map((s) => ({ key: `${this.site.id}/${s.key}`, pos: this.seat.global(s.x, s.y, s.z, V()), label: s.label, sub: s.sub, job: !!s.job, edge: !!s.job })); }
  /** Feet put down somewhere of the patch. */
  protected put(x: number, y: number, z: number) { const w = this.c.walker; if (!w) return; this.seat.global(x, y, z, w.pos); w.vel.set(0, 0, 0); }

  tick(dt: number) {
    const see = this.far < 270 && !this.c.room; for (const m of this.near) m.visible = see; if (!this.settled || this.far > 300) return; if ((this.t2 -= dt) < 0) { this.t2 = 0.5; this.feel(); if (this.hisM && !see) this.hisM.visible = this.freeM!.visible = false; else if (this.hisM && this.held >= 0) { const g = this.grip; this.hisM.visible = g >= 60; this.freeM!.visible = g < 25 || this.feast; } }
    if (this.c.room || this.far > 130) return; this.stroll(dt); this.prowl(dt); this.live(dt);
    if (!this.greeted && this.far < 80 && this.c.feet && !this.c.talk.isOpen) { this.greeted = true; const h = this.hello(); if (h && this.hail()) this.c.shout(h[0], h[1]); }
  }
}
export { IRON, BRASS };
