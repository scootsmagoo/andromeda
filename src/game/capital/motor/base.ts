import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import type { CityTraffic, Dents } from '../../../render/citytraffic';
import { K, Kit, Signs } from '../../../render/stationkit';
import type { PlanetBody } from '../../../render/planet';
import { coatOf } from '../../../universe/capital/motor/garage';
import { vanSeed, type Van } from '../../../universe/vans';
import type { Act, Ctx, Sight } from '../../field';
import { Garage, motorOf } from '../../motor/garage';
import type { Soul } from '../../places/open';
import { PlotPlace, type PlotStead } from '../kit';
import { V } from '../../steads/kit';
import { Mile, type V3 } from './mile';

/** A vehicle that only stands there, patch metres; `y` is what it stands on. */
export interface Stood { x: number; y: number; z: number; turn: number; seed: number; coat?: number; on?: number; size?: number; d?: Dents | null; tip?: number; roll?: number; gone?: boolean; lift?: number }
export interface Person { soul: Soul; name: string; title: string; talk(): void; chat?: readonly string[]; /** One of several: not pointed at from afar. */ quiet?: boolean }
export type Opt = { label: string; note?: string; off?: string; pick(): void };
export { V, K, Kit, coatOf, vanSeed };
export type { Act, Ctx, PlotStead, PlanetBody, Rgb, V3, Van };
export const DARK: Rgb = [0.045, 0.047, 0.055], STEEL: Rgb = [0.24, 0.25, 0.27], PALE: Rgb = [0.58, 0.56, 0.52], WOOD: Rgb = [0.2, 0.1, 0.045], RUST: Rgb = [0.22, 0.085, 0.035], OCHRE: Rgb = [0.5, 0.29, 0.05], RED: Rgb = [0.42, 0.035, 0.025], RUBBER: Rgb = [0.022, 0.022, 0.025], TEAL: Rgb = [0.05, 0.24, 0.25], WARM: Rgb = [1, 0.72, 0.38], WHITE: Rgb = [1, 0.95, 0.86];

/** What the five plots of the Motor Mile have in common: floors laid over sloping ground, lettering, vehicles that stand about, and people who know their business. */
export abstract class MotorPlace extends PlotPlace {
  protected kit = new Kit(); protected signs = new Signs(1024, 512); readonly stood: Stood[] = []; readonly who: Person[] = []; private rank: ReturnType<CityTraffic['rank']> | null = null; private of: CityTraffic | null = null; private stale = 0; protected moving = false; private bark = 6;
  constructor(s: PlotStead, b: PlanetBody, c: Ctx, private rooms2 = 12) { super(s, b, c); this.most = 9; /* Swept, and mostly under a roof. */ this.cover.k = 0.03; this.recover(); this.bin.push(this.signs); this.u.uSign!.value = this.signs.tex; }
  get garage() { return Garage.here; } get mile() { return Mile.here; } get book() { return motorOf(this.c); } get purse() { return this.c.deals.p.credits; }
  protected pay(n: number) { this.c.deals.earn(n); this.c.audio.coin(); }
  protected shut = () => this.c.talk.close();
  /** The highest the ground gets inside a box. */
  protected top(x: number, z: number, hx: number, hz: number) { let h = -1e9; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) h = Math.max(h, this.ground(x + (hx * i) / 3, z + (hz * j) / 3)); return h; }
  /** A level floor over whatever the ground does, with a lower step round it. Returns its height. */
  protected pad(x: number, z: number, hx: number, hz: number, col: Rgb, kind: number = K.wall, y = this.top(x, z, hx, hz) + 0.06): number {
    const k = this.kit; let low = 0; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) low = Math.min(low, this.ground(x + a * hx, z + b * hz) - y); k.mat(col, kind).box(x, y + low - 0.5, z, hx * 2, 0.5 - low, hz * 2, 0.04); this.S.slab({ x, z, r: 0, hx, hz, y }); if (low < -0.5) { k.mat(DARK, K.wall).box(x, y + low - 0.6, z, hx * 2 + 1.1, 0.6 - low - 0.45, hz * 2 + 1.1, 0.03); this.S.slab({ x, z, r: 0, hx: hx + 0.55, hz: hz + 0.55, y: y - 0.45 }); } return y;
  }
  /** Something to bump into as well as to see. */
  protected block(x: number, y: number, z: number, sx: number, sy: number, sz: number, bevel = 0.03, top = false, r = 0) { this.kit.at(x, y, z, () => this.kit.box(0, 0, 0, sx, sy, sz, bevel), r); this.S.box({ x, z, r, hx: sx / 2, hz: sz / 2, y0: y, y1: y + sy, top }); }
  protected lamp(x: number, y: number, z: number, c: Rgb, p: number, r: number, far = false) { /* Big halls, and floors a long way down. */ this.lamps.push({ x, y, z, c, p: p * 3.4, r: r * 1.5, far }); }
  protected stand(s: Stood) { this.stood.push(s); this.stale = 0; return s; }
  protected van(v: Van, k: number, a: number, b: number): Pick<Stood, 'seed' | 'coat'> { return { seed: vanSeed(v, k), coat: coatOf(a, b) }; }
  protected fresh() { this.stale = 0; }
  protected person(name: string, title: string, x: number, z: number, turn: number, talk: () => void, o: Partial<Soul> & { chat?: readonly string[]; y?: number } = {}): Person {
    const { chat, y, ...rest } = o, soul = this.add({ pos: V(x, y ?? Math.max(this.ground(x, z), this.S.floor(x, this.ground(x, z) + 1.5, z)), z), face: V(Math.sin(turn), 0, Math.cos(turn)), seed: hash32(this.stead.seed, this.who.length, 0x3e), ...rest }), p = { soul, name, title, talk, chat }; this.who.push(p); return p;
  }
  protected tell(p: Person | { name: string; title: string; soul?: Soul }, line: string, options: Opt[], bye = 'Goodbye') { this.say({ name: p.name, title: p.title, css: '#ffb35c', at: p.soul?.pos ?? null }, line, options, bye); }
  /** People who have things to do, in cloth of their own. */
  protected hand(x: number, z: number, turn: number, pose: Soul['pose'], cloth: Rgb = [0.1, 0.14, 0.2], y?: number) { const g = y ?? Math.max(this.ground(x, z), this.S.floor(x, this.ground(x, z) + 1.5, z)); return this.add({ pos: V(x, g, z), face: V(Math.sin(turn), 0, Math.cos(turn)), seed: hash32(this.stead.seed, this.souls.length, 0x77), pose, cloth, curious: pose === 'stand', cast: 1 }); }
  tick(dt: number) {
    const c = this.c, T = c.city?.traffic ?? null; if (T !== this.of) { this.rank?.dispose(); if (this.rank) this.group.remove(this.rank.mesh); this.rank = null; this.of = T; }
    if (this.far < 620 && T && this.stood.length) {
      if (!this.rank) { this.rank = T.rank(this.rooms2); this.group.add(this.rank.mesh); this.stale = 0; } this.rank.mesh.visible = true;
      if (this.moving || (this.stale -= dt) <= 0) { this.stale = 0.6; for (const s of this.stood) { if (s.gone) continue; const t = s.tip ?? 0, ct = Math.cos(t), fx = Math.sin(s.turn), fz = Math.cos(s.turn), r = s.roll ?? 0, sr = Math.sin(r), cr = Math.cos(r), ux0 = -fx * Math.sin(t), uy0 = ct, uz0 = -fz * Math.sin(t); this.rank.put(s.x, s.y + (s.lift ?? 0), s.z, fx * ct, Math.sin(t), fz * ct, ux0 * cr + fz * sr, uy0 * cr, uz0 * cr - fx * sr, s.seed, s.on ?? 0, s.coat ?? 0, s.d ?? null, s.size ?? 1); } this.rank.show(); }
    } else if (this.rank) this.rank.mesh.visible = false;
    if (this.far < 120 && c.free && !c.talk.isOpen && (this.bark -= dt) < 0) { const near = this.who.filter((p) => p.chat && !p.soul.gone && Math.hypot(p.soul.pos.x - this.me.x, p.soul.pos.z - this.me.z) < 13); this.bark = near.length ? 15 + Math.random() * 14 : 2; if (near.length) { const p = near[Math.floor(Math.random() * near.length)]!; c.shout(p.name, p.chat![Math.floor(Math.random() * p.chat!.length)]!); } }
    /* Somebody else may be talking by now, a long way from here. */ if (!c.talk.isOpen) this.talking = null;
    if (this.talking && c.talk.isOpen && Math.hypot(this.talking.x - this.me.x, this.talking.z - this.me.z) > 7) c.talk.close();
    this.live(dt);
  }
  protected live(_dt: number) { /* Whatever moves. */ }
  acts(_feet: V3): Act[] {
    if (this.far > 110 || !this.ready || this.c.talk.isOpen) return []; const out: Act[] = []; for (const [i, p] of this.who.entries()) { const q = p.soul; if (!q.gone && q.hp > 0 && Math.hypot(q.pos.x - this.me.x, q.pos.z - this.me.z) < 4.5 && Math.abs(q.pos.y - this.me.y) < 2.5) out.push(this.act(`who${i}`, q.pos.x, q.pos.y, q.pos.z, 3, `Talk to ${p.name}`, () => p.talk())); } this.more(out); return out;
  }
  protected more(_out: Act[]) { /* Whatever else E does here. */ }
  /** Ways in, and whatever else one is meant to find, by name. `far` is from how many metres. */ protected doors: { x: number; y: number; z: number; label: string; sub?: string; far?: number; when?(): boolean }[] = [];
  sights(): Sight[] {
    if (this.far > 130 || this.c.room || this.c.cars.at) return []; const M = this.me, off = (x: number, z: number) => Math.hypot(x - M.x, z - M.z), all = this.doors.length ? this.doors.filter((d) => { const q = off(d.x, d.z); return q > 6 && q < (d.far ?? 120) && Math.abs(M.y - d.y) < 30 && (!d.when || d.when()); }).map((d): Sight => ({ key: `${this.site.id}/d${d.label}`, pos: this.seat.global(d.x, d.y, d.z, V()), label: d.label, sub: d.sub })) : [];
    if (this.far < 100) for (const p of this.who.filter((q) => !q.quiet && !q.soul.gone && q.soul.hp > 0 && Math.abs(q.soul.pos.y - M.y) < 14 && off(q.soul.pos.x, q.soul.pos.z) < 45 && off(q.soul.pos.x, q.soul.pos.z) > 4).sort((a, b) => off(a.soul.pos.x, a.soul.pos.z) - off(b.soul.pos.x, b.soul.pos.z)).slice(0, 5 - Math.min(2, all.length))) all.push({ key: `${this.site.id}/p${p.name}`, pos: this.seat.global(p.soul.pos.x, p.soul.pos.y + 2.25, p.soul.pos.z, V()), label: p.name, sub: p.title });
    return all;
  }
  /** A place on the street in front for something to be brought to, and the way it points. */
  kerbside(x = 0, z = 88): { pos: V3; fwd: V3 } { return { pos: this.seat.global(x, this.ground(x, z) + 0.1, z, V()), fwd: this.seat.dirGlobal(V(1, 0, 0), V()) }; }
  override dispose() { this.rank?.dispose(); this.rank = null; super.dispose(); }
}
export const turned = (k: Kit, x: number, y: number, z: number, fn: () => void, ry = 0) => k.at(x, y, z, fn, ry);
void THREE;
