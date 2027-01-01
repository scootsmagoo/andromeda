import { hsl, mixRgb, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetDef } from '../../universe/types';
import type { Life } from '../life';
import type { Coat } from '../life-core';
import { Odd, draft, hideOf } from './kit/odd';
import type { Birthplace, LifePlan } from './kit/plan';

const FOUND = import.meta.glob<{ default: LifePlan }>('./*.ts', { eager: true });
/** Every body plan there is, by name. */
export const PLANS: ReadonlyMap<string, LifePlan> = new Map(Object.values(FOUND).map((m) => m.default).filter((p) => p?.id).sort((a, b) => (a.id < b.id ? -1 : 1)).map((p) => [p.id, p]));

/** How many of these a world has, at least and at most. Worlds not listed have as many as there are plans that want them, up to two. */
const HAND: Partial<Record<string, [number, number]>> = { terran: [6, 8], ocean: [6, 8], exotic: [7, 9] };
const ROLES: LifePlan['role'][] = ['big', 'herd', 'small', 'air', 'shore'];

/** Sorts of world with a people of their own, made for there and found nowhere else: after everybody else, all of them, in an order of its own. */
export const NATIVE: ReadonlySet<string> = new Set([...PLANS.values()].flatMap((p) => (p.native ? Object.keys(p.homes) : [])));
export const natives = (d: Pick<PlanetDef, 'seed' | 'type'>, plans: Iterable<LifePlan> = PLANS.values()): LifePlan[] => [...plans].filter((p) => p.native && (p.homes[d.type] ?? 0) > 0).map((p) => ({ p, k: hash32(d.seed, 0x4a11, ...[...p.id].map((c) => c.charCodeAt(0))) })).sort((a, b) => a.k - b.k).map((q) => q.p);
/** Which plans live on a world, in the order they are made. One of each role first, then whoever else wanted in the most. */
export function deal(d: Pick<PlanetDef, 'seed' | 'type' | 'ocean'>, plans: Iterable<LifePlan> = PLANS.values()): LifePlan[] {
  const [lo, hi] = HAND[d.type] ?? [1, 2], n = new Rng(hash32(d.seed, 0x0dd)).int(lo, hi);
  const all = [...plans].filter((p) => !p.native && (p.homes[d.type] ?? 0) > 0 && (!p.sea || d.ocean)).map((p) => ({ p, k: Math.pow(new Rng(hash32(d.seed, ...[...p.id].map((c) => c.charCodeAt(0)))).next(), 1 / p.homes[d.type]!) })).sort((a, b) => b.k - a.k), out: LifePlan[] = [];
  for (const r of ROLES) { const q = all.find((a) => a.p.role === r); if (q && out.length < n) out.push(q.p); }
  for (const { p } of all) if (out.length < n && !out.includes(p)) out.push(p);
  return out;
}

/** Coats a shade bolder than the old families': these are meant to be looked at. */
const COATS: [Rgb, Rgb, Rgb][] = [
  [[0.3, 0.16, 0.07], [0.62, 0.42, 0.2], [0.62, 0.52, 0.38]], [[0.1, 0.2, 0.2], [0.5, 0.56, 0.4], [0.5, 0.56, 0.5]], [[0.42, 0.12, 0.05], [0.06, 0.03, 0.03], [0.66, 0.5, 0.34]], [[0.16, 0.13, 0.24], [0.5, 0.36, 0.44], [0.46, 0.42, 0.5]],
  [[0.46, 0.38, 0.24], [0.1, 0.07, 0.05], [0.7, 0.64, 0.5]], [[0.12, 0.19, 0.08], [0.45, 0.42, 0.12], [0.5, 0.5, 0.32]], [[0.2, 0.22, 0.26], [0.58, 0.57, 0.52], [0.55, 0.57, 0.58]], [[0.36, 0.2, 0.18], [0.1, 0.16, 0.18], [0.62, 0.48, 0.42]], [[0.5, 0.3, 0.06], [0.12, 0.06, 0.03], [0.68, 0.56, 0.32]],
];
export function birthplace(d: PlanetDef, r: Rng): Birthplace {
  const P = d.palette, hue = new Rng(hash32(d.seed, 0x91)).next(), glow = hsl(new Rng(hash32(d.seed, 0x92)).pick([0.48, 0.55, 0.09, 0.95, 0.74, 0.13, 0.33]) + r.range(-0.04, 0.04), 0.8, 0.55), leaf = (d.flora?.leaf ?? [0.1, 0.16, 0.05]) as Rgb, c = r.pick(COATS), k = r.range(0.6, 0.85);
  let a = mixRgb(c[0], P.rock as Rgb, r.range(0, 0.14)), b = c[1]; if (d.type === 'exotic') { a = mixRgb(a, hsl(hue + r.range(-0.1, 0.1), 0.55, 0.36), r.range(0.15, 0.55)); b = mixRgb(b, hsl(hue + 0.5, 0.6, 0.45), r.range(0, 0.5)); }
  if (d.type !== 'exotic') { const grey = (c: Rgb): Rgb => mixRgb(c, [0.3, 0.27, 0.22].map((q) => q * (c[0] + c[1] + c[2]) * 1.25) as Rgb, 0.3); a = grey(a); b = grey(b); }
  const coat: Coat = { a: [a[0] * k, a[1] * k, a[2] * k], b: [b[0] * 0.85, b[1] * 0.85, b[2] * 0.85], belly: mixRgb(a, c[2], 0.65), glow }, grav = Math.pow(9.8 / Math.max(2.5, d.gravity), 0.18);
  return { type: d.type, coat, hide: hideOf(r, coat), glow, flora: leaf, rock: P.rock as Rgb, sand: P.sand as Rgb, gravity: d.gravity, size: (x, y) => x * Math.pow(y / x, r.next()) * grav };
}

/** Lets them in, after everybody who was there first. */
export function settle(life: Life) {
  const d = life.body.def; let first = true;
  for (const p of [...deal(d), ...natives(d)]) { const seed = hash32(d.seed, ...[...p.id].map((c) => c.charCodeAt(0)), 7), w = birthplace(d, new Rng(seed)), q = draft(p, seed, w, life.danger, life.lush, first); first = false; life.admit((salt) => new Odd(life, p, q.spec, q.genes, q.note, salt, q.most)); }
}
/** One made to order, for whoever wants a particular one on a particular world: tools, lairs, zoos. */
export function summon(life: Life, id: string, seed = 1) { const p = PLANS.get(id)!, w = birthplace(life.body.def, new Rng(seed)), q = draft(p, seed, w, life.danger, life.lush, false); let got!: Odd; life.admit((salt) => (got = new Odd(life, p, q.spec, q.genes, q.note, salt, q.most))); return got; }
export { Odd };
export type { LifePlan };
