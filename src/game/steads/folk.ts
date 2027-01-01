import type { Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { PeopleId } from '../../universe/peoples';
import { PEOPLES, PEOPLE_IDS, kinCast } from '../../universe/peoples';
import { properName } from '../../universe/names';
import type { Soul } from '../places/open';
import { V } from '../places/open';
import { sky } from '../shelter';

/** Somewhere people go in the course of a day: patch metres, which way they face there, and what they look like doing it. */
export interface Haunt { x: number; y?: number; z: number; r?: number; pose?: Soul['pose']; /** Or something of their own: see `Soul.act`. */ act?: Soul['act']; /** Nobody sees them here: they are indoors. */ in?: boolean }
export interface Day { /** Where they sleep, work, and go of an evening. */ home: Haunt; work: Haunt; eve: Haunt; /** When they get up and when they turn in, hours. */ up: number; bed: number; /** Anything more particular than the three: what they are doing from each hour on, earliest first. Counts between getting up and turning in. */ plan?: readonly { from: number; at: Haunt }[] }
export interface Villager { soul: Soul; day: Day; name: string; people: PeopleId | null; trade: string; rng: Rng; at: Haunt | null; way: { x: number; y?: number; z: number }[]; wait: number; /** Somewhere they have been asked to be instead, whatever the hour. */ stay?: Haunt | null; to?: Haunt }
/** Places one can walk between in a straight line, by index. */
export interface Lanes { at: readonly { x: number; y?: number; z: number }[]; to: readonly (readonly number[])[] }

/** The shortest way along the lanes from one spot to another. Without lanes, straight there. */
export function route(L: Lanes | null, a: { x: number; y?: number; z: number }, b: { x: number; y?: number; z: number }): { x: number; y?: number; z: number }[] {
  const up = (p: { y?: number }, q: { y?: number }) => (p.y === undefined || q.y === undefined ? 0 : Math.abs(p.y - q.y)); if (!L?.at.length || (Math.hypot(a.x - b.x, a.z - b.z) < 7 && up(a, b) < 0.6)) return [b];
  // Something overhead is not near, however close it looks on a map.
  const gap = (p: { x: number; y?: number; z: number }, q: { x: number; y?: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z) + up(p, q) * 6, near = (p: { x: number; y?: number; z: number }) => L.at.reduce((k, q, i) => (gap(p, q) < gap(p, L.at[k]!) ? i : k), 0), s = near(a), e = near(b), far = new Map([[s, 0]]), from = new Map<number, number>(), open = [s];
  while (open.length) { let m = 0; for (let i = 1; i < open.length; i++) if (far.get(open[i]!)! < far.get(open[m]!)!) m = i; const u = open.splice(m, 1)[0]!; if (u === e) break; for (const v of L.to[u]!) { const d = far.get(u)! + Math.hypot(L.at[u]!.x - L.at[v]!.x, L.at[u]!.z - L.at[v]!.z); if (d < (far.get(v) ?? 1e9)) { far.set(v, d); from.set(v, u); if (!open.includes(v)) open.push(v); } } }
  const out = [b]; if (far.has(e)) for (let u: number | undefined = e; u !== undefined; u = from.get(u)) out.unshift({ ...L.at[u]! }); return out;
}

/**
 * People who live somewhere: up in the morning, out to work, somewhere for the evening, home to bed, by the local clock, along the lanes.
 * Made by a `SteadPlace`, which lends it `add`. Whoever owns the place says who does what where, and what they say.
 */
export class Folk {
  readonly all: Villager[] = []; private settled = false;
  constructor(private h: { add(s: Partial<Soul> & { pos: ReturnType<typeof V>; seed: number }): Soul; ground(x: number, z: number): number; readonly hour: number }, private seed: number, private lanes: Lanes | null = null) {}
  /** One more of them. `people` null picks anybody. */
  join(day: Day, trade: string, people: PeopleId | null, o: Partial<Soul> & { child?: boolean } = {}): Villager {
    const n = this.all.length, rng = new Rng(hash32(this.seed, 0xf01c, n)), kin = people && rng.chance(0.85) ? people : rng.chance(0.25) ? rng.pick(PEOPLE_IDS) : null, P = kin ? PEOPLES[kin] : null, { child, ...rest } = o;
    const soul = this.h.add({ pos: V(day.home.x, 0, day.home.z), seed: rng.seed(), ...(kin ? { cast: kinCast(kin) } : {}), ...(P ? { cloth: rng.pick(P.cloth) as Rgb, trim: rng.pick(P.cloth) as Rgb } : {}), scale: (child ? 0.62 : 1) * rng.range(0.94, 1.06), pace: child ? 1.9 : rng.range(1.1, 1.5), ...rest });
    const v: Villager = { soul, day, name: properName(rng), people: kin, trade, rng, at: null, way: [], wait: 0 }; this.all.push(v); return v;
  }
  /** Where somebody ought to be at an hour. */
  static due(d: Day, hour: number): Haunt { const awake = d.up < d.bed ? hour >= d.up && hour < d.bed : hour >= d.up || hour < d.bed; if (!awake) return d.home; if (d.plan?.length) { const t = (hour - d.up + 24) % 24; let at = d.home; for (const p of d.plan) if ((p.from - d.up + 24) % 24 <= t) at = p.at; return at; } const len = (d.bed - d.up + 24) % 24, t = (hour - d.up + 24) % 24; return t < 1 ? d.home : t < len * 0.62 ? d.work : d.eve; }
  private arrive(v: Villager, h: Haunt) { const s = v.soul; v.at = h; v.way = []; s.goal = null; s.pos.set(h.x, h.y ?? this.h.ground(h.x, h.z), h.z); s.pose = h.pose ?? 'stand'; s.act = h.act ?? null; if (h.r !== undefined) s.face.set(Math.sin(h.r), 0, Math.cos(h.r)); s.gone = !!h.in; }
  /** Call from `tick`. */
  update(dt: number) {
    const hour = this.h.hour;
    if (!this.settled) { this.settled = true; for (const v of this.all) this.arrive(v, Folk.due(v.day, hour)); return; }
    for (const v of this.all) {
      const s = v.soul; if (s.hp <= 0) continue; const to = v.stay ?? (sky.cover ? v.day.home : Folk.due(v.day, hour)); if (v.at === to) continue; if (v.to !== to) { v.to = to; if (v.way.length || s.goal) { v.way = []; s.goal = null; v.wait = 0; } }
      if (!v.way.length) { if ((v.wait -= dt) > 0) continue; if (v.at) { v.at = null; v.wait = v.stay ? 0.2 : sky.cover ? v.rng.range(0, 3) : v.rng.range(0, 25); continue; } s.gone = false; s.pose = 'stand'; s.act = null; v.way = route(this.lanes, { x: s.pos.x, y: s.pos.y, z: s.pos.z }, { ...to, y: to.y ?? this.h.ground(to.x, to.z) }); }
      if (!s.goal) { const p = v.way.shift(); if (!p) continue; const last = !v.way.length; s.goal = V(p.x, p.y ?? this.h.ground(p.x, p.z), p.z); s.there = last ? () => this.arrive(v, to) : undefined; v.wait = Math.hypot(p.x - s.pos.x, p.z - s.pos.z) / (s.pace ?? 1.4) * 2 + 4; }
      // Stuck behind something for twice as long as it should take, or too far off for anybody to watch them walk: they know a back way.
      else if ((v.wait -= dt) < 0) { s.pos.copy(s.goal); s.goal = null; v.wait = 5; s.there?.(); }
    }
  }
  /** Whoever is awake and close enough to talk to. */
  nearest(x: number, z: number, within = 2.2): Villager | null { let best: Villager | null = null, d = within; for (const v of this.all) { if (v.soul.gone || v.soul.hp <= 0) continue; const q = Math.hypot(v.soul.pos.x - x, v.soul.pos.z - z); if (q < d) { d = q; best = v; } } return best; }
}
