import type { PlanetBody } from '../../../render/planet';
import { Rng, hash32 } from '../../../core/rng';
import type { Stead } from '../../../universe/steads';
import type { Ctx } from '../../field';

/**
 * What the harbour office has chalked up. Whoever sails ships (layers/ships or wherever they live) calls `setPortFeed` once with what it
 * knows; until then, or where it knows nothing, the office makes up a timetable from the roll that is the same for everybody and agrees with itself.
 */
export interface ShipCall { name: string; /** "three-masted barque", "ferry". */ sort: string; /** Where she lies or whence she is expected. */ note: string; here: boolean }
export interface Passage { to: Stead; ship: string; /** Local hour she sails, 0 to 24. */ hour: number; /** Kilometres by sea, near enough. */ km: number; fare: number; /** Takes the player aboard. Without it, the line is only for reading. */ book?(): void; /** Why not just now. */ off?: string | null; /** "in 20 minutes", if known. */ when?: string }
export interface BoatOffer { label: string; note: string; off?: string; take(): void }
export interface PortFeed { ships?(c: Ctx, s: Stead, b: PlanetBody): readonly ShipCall[]; passages?(c: Ctx, s: Stead, b: PlanetBody): readonly Passage[]; /** Boats to hire or to buy. */ boats?(c: Ctx, s: Stead, b: PlanetBody): readonly BoatOffer[] }
let feed: PortFeed | null = null;
export const setPortFeed = (f: PortFeed | null) => { feed = f; };

const SHIP = ['Obliging', 'Second Wind', 'Grey Aunt', 'Kettle’s On', 'Modest Ambition', 'Tern', 'Good Enough', 'Long Way Round', 'Late Again', 'Ninepence', 'Patience of Cod', 'Small Mercy', 'Seven Sisters', 'Merry Widow', 'Old Argument', 'Plain Sailing', 'Borrowed Time', 'Uncle', 'Salt and Ashes', 'Maybe'], SORT = ['ketch', 'mail packet', 'three-masted barque', 'coaster', 'fishing smack', 'steam ferry', 'lugger', 'grain barge'];
export const shipName = (r: Rng) => r.pick(SHIP);
/** Other ports of this world, nearest first. */
export const portsOf = (c: Ctx, s: Stead): Stead[] => c.steads().filter((q) => q.kind === 'harbour' && q.id !== s.id).sort((a, b) => a.dir.distanceToSquared(s.dir) - b.dir.distanceToSquared(s.dir));
/** How far somebody would have to sail. */
export const seaKm = (a: Stead, b: Stead, radius: number) => Math.max(1, Math.round((2 * Math.asin(Math.min(1, a.dir.distanceTo(b.dir) / 2)) * radius * 1.15) / 1e3));
export const clock = (h: number) => { const q = ((h % 24) + 24) % 24, a = Math.floor(q); return `${String(a).padStart(2, '0')}:${String(Math.floor((q - a) * 60)).padStart(2, '0')}`; };

export function shipsAt(c: Ctx, s: Stead, b: PlanetBody): readonly ShipCall[] {
  const l = feed?.ships?.(c, s, b); if (l?.length) return l; const ports = portsOf(c, s); if (!ports.length) return [];
  return Array.from({ length: 4 }, (_, i) => { const r = new Rng(hash32(s.seed, 0x54c4, i)), q = r.pick(ports); return { name: shipName(r), sort: r.pick(SORT), here: false, note: r.pick([`expected from ${q.name}`, `overdue from ${q.name}, as usual`, `cleared for ${q.name}`, `left for ${q.name} on the last tide`]) }; });
}
export function passagesFrom(c: Ctx, s: Stead, b: PlanetBody): readonly Passage[] {
  const l = feed?.passages?.(c, s, b); if (l?.length) return l;
  return portsOf(c, s).slice(0, 5).map((to, i) => { const r = new Rng(hash32(s.seed, to.seed, i)), km = seaKm(s, to, b.def.radius); return { to, ship: shipName(r), hour: r.int(10, 39) / 2, km, fare: 10 + Math.round(km * 0.25) }; });
}
export const boatsAt = (c: Ctx, s: Stead, b: PlanetBody): readonly BoatOffer[] => feed?.boats?.(c, s, b) ?? [];
