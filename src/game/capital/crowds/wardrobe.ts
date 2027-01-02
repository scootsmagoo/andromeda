import { clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { SHAPES, shapeOf } from '../../../render/capital/crowds-bank';
import { THING, type ThingId } from '../../../render/capital/crowds-things';
import type { ClipId } from '../../../render/capital/crowds-bank';
import { kinDress, kinSelf, kinTall } from '../../../render/kin';
import type { CityLook } from '../../../universe/citylook';
import { OTHERS, umbrella, type Kind } from '../../../universe/capital/crowds/plan';
import { PEOPLE_IDS, type PeopleId } from '../../../universe/peoples';

/** What somebody looks like, what they have with them and how they get about: all of it from a seed and where they are. */
export interface Dress { shape: number; top: Rgb; low: Rgb; skin: Rgb; hair: Rgb; trim: Rgb; uniform: number; size: number; has1: number; has2: number; walk: ClipId; pace: number; kin: number }
export interface Air { rain: number; night: number; /** 0 to 100. */ grip: number; look: CityLook; /** Whose streets these are, if anybody's. */ whose: PeopleId | null }
const S = (...n: string[]) => n.map(shapeOf), M = { suit: S('m-suit', 'm-double', 'm-jacket'), any: S('m-jacket', 'm-tee', 'm-vest', 'm-work', 'm-stout', 'm-tall'), work: S('m-work', 'm-vest', 'm-stout'), old: S('m-jacket', 'm-vest', 'm-robe', 'm-stout'), gay: S('m-double', 'm-tee', 'm-vest', 'm-jacket') }, F = { suit: S('f-suit', 'f-skirt', 'f-midi'), any: S('f-tee', 'f-skirt', 'f-midi', 'f-work', 'f-stout', 'f-tall'), work: S('f-work', 'f-tee', 'f-stout'), old: S('f-midi', 'f-robe', 'f-stout', 'f-skirt'), gay: S('f-flapper', 'f-skirt', 'f-midi', 'f-flapper') };
const CLOTH: Rgb[] = [[0.075, 0.07, 0.062], [0.13, 0.115, 0.09], [0.19, 0.155, 0.11], [0.055, 0.07, 0.085], [0.1, 0.115, 0.1], [0.14, 0.083, 0.06], [0.24, 0.21, 0.17], [0.085, 0.055, 0.055], [0.12, 0.13, 0.145], [0.17, 0.135, 0.085], [0.045, 0.045, 0.05], [0.09, 0.1, 0.07]];
const GAY: Rgb[] = [[0.302, 0.072, 0.036], [0.036, 0.122, 0.202], [0.259, 0.158, 0.022], [0.043, 0.144, 0.072], [0.202, 0.043, 0.115], [0.245, 0.216, 0.158], [0.101, 0.058, 0.187], [0.029, 0.158, 0.158], [0.317, 0.173, 0.086]];
const NIGHT: Rgb[] = [[0.02, 0.02, 0.028], [0.3, 0.02, 0.07], [0.12, 0.03, 0.2], [0.03, 0.14, 0.18], [0.36, 0.26, 0.1], [0.05, 0.05, 0.06]], SUIT: Rgb[] = [[0.045, 0.048, 0.058], [0.07, 0.07, 0.075], [0.035, 0.04, 0.06], [0.1, 0.095, 0.09], [0.06, 0.045, 0.04]];
const LOW: Rgb[] = [[0.05, 0.048, 0.046], [0.08, 0.075, 0.068], [0.05, 0.06, 0.08], [0.11, 0.09, 0.07], [0.07, 0.075, 0.06]], LIGHT: Rgb[] = [[0.46, 0.31, 0.235], [0.34, 0.21, 0.145], [0.4, 0.27, 0.19], [0.25, 0.155, 0.1]], DEEP: Rgb[] = [[0.12, 0.07, 0.048], [0.075, 0.045, 0.032], [0.16, 0.095, 0.062]], HAIR: Rgb[] = [[0.012, 0.01, 0.009], [0.03, 0.019, 0.012], [0.07, 0.04, 0.02], [0.16, 0.09, 0.04], [0.3, 0.19, 0.09], [0.17, 0.05, 0.02]], GREY: Rgb[] = [[0.3, 0.3, 0.3], [0.5, 0.49, 0.47]];
const HIS: Rgb = [0.2, 0.018, 0.022], BRASS: Rgb = [0.42, 0.27, 0.08], VIS: Rgb[] = [[0.42, 0.15, 0.04], [0.38, 0.3, 0.07]];
const DEEPS = new Set(S('m-work', 'f-suit', 'm-vest', 'f-tee').map((n) => n));
const T = (k: ThingId | null) => (k ? THING[k] : 0);

export function dressOf(kind: Kind, seed: number, air: Air, shapes: readonly ({ dark: boolean; woman: boolean; size: number } | null)[]): Dress {
  const r = new Rng(seed), woman = r.chance(0.5), G = woman ? F : M, g = air.grip / 100, vary = (c: Rgb, v = 0.25, k = 1): Rgb => { const m = k * (1 + r.range(-v, v)); return [c[0] * m, c[1] * m, c[2] * m]; };
  // What people dare to wear goes by who has the ward: everybody is a little greyer where he can see them.
  const own = (): Rgb => { const c = r.chance(0.34 * (1.25 - g)) ? r.pick(GAY) : r.chance(0.3) ? vary(r.pick(air.look.cloth), 0.2, 0.5) : r.pick(CLOTH), w = clamp(0.1 + 0.5 * g, 0, 1) * 0.6, q = (c[0] + c[1] + c[2]) / 3; return vary([c[0] * (1 - w) + q * w, c[1] * (1 - w) + q * w, c[2] * (1 - w) + q * w]); };
  let kin = -1; if (kind === 'folk') kin = PEOPLE_IDS.indexOf(air.whose && r.chance(0.82) ? air.whose : r.pick(OTHERS)); else if (kind !== 'warden' && kind !== 'suit' && r.chance(0.1 * (1.2 - g))) kin = PEOPLE_IDS.indexOf(r.pick(OTHERS));
  const d: Dress = { shape: 0, top: own(), low: vary(r.pick(LOW)), skin: [0.3, 0.2, 0.14], hair: [0.05, 0.03, 0.02], trim: vary(r.pick(GAY), 0.2), uniform: 0.35, size: 1 + clamp(r.gauss(), -1.8, 1.8) * 0.04, has1: 0, has2: 0, walk: r.chance(0.3) ? 'stroll' : 'walk', pace: r.range(1.05, 1.5), kin };
  const some = (...l: readonly (readonly [ThingId | null, number])[]) => T(r.weighted(l)); let old = false;
  switch (kind) {
    case 'suit': d.shape = r.pick(G.suit); d.top = vary(r.pick(SUIT)); d.low = vary(d.top, 0.1); d.trim = vary(r.chance(0.3 + g * 0.5) ? HIS : r.pick(GAY)); d.uniform = 0.7; d.has1 = some(['bowler', woman ? 0.4 : 3], ['topper', woman ? 0 : 0.25], [null, 3]); d.has2 = some(['brief', 4], ['paper', 0.8], ['slate', 1], [null, 2]); d.pace = r.range(1.45, 1.85); break;
    case 'clerk': d.shape = r.pick(G.suit); d.top = vary(r.pick(CLOTH), 0.2, 0.9); d.has1 = some(['cap', 1], ['bowler', 0.7], ['scarf', woman ? 0.8 : 0], [null, 4]); d.has2 = some(['satchel', 3], ['brief', 1], ['slate', 1], [null, 2]); d.pace = r.range(1.3, 1.65); break;
    case 'worker': d.shape = r.pick(G.work); d.top = r.chance(0.3) ? vary(r.pick(VIS)) : vary(r.pick(CLOTH)); d.has1 = some(['cap', 3], ['hard', 2], ['wool', 1], ['scarf', woman ? 2 : 0], [null, 1.5]); d.has2 = some(['satchel', 1.5], ['pack', 1], [null, 3]); d.trim = vary(r.pick(VIS), 0.2); break;
    case 'family': d.shape = r.pick(G.any); d.has1 = some(['wool', 0.6], ['scarf', woman ? 1.5 : 0], ['cap', 1], [null, 4]); d.has2 = some(['shopping', 2.5], ['bag', 2], [null, 2]); d.pace = r.range(0.85, 1.15); break;
    case 'child': d.shape = r.pick(G.any.slice(0, 3)); d.size = r.range(0.56, 0.76); d.top = vary(r.pick(GAY)); d.has1 = some(['wool', 2], ['cap', 1], [null, 3]); d.has2 = some(['balloon', 0.5 + (1 - g)], ['satchel', 1], [null, 5]); d.pace = r.range(1.1, 1.9); break;
    case 'tourist': d.shape = r.pick(G.any); d.top = vary(r.pick(GAY)); d.has1 = some(['brim', 4], ['cap', 1], [null, 2]); d.has2 = some(['satchel', 1], ['pack', 2], ['slate', 1.5], ['parasol', air.night < 0.3 && air.rain < 0.1 ? 1 : 0], ['bag', 1]); d.pace = r.range(0.7, 1.05); d.walk = 'stroll'; break;
    case 'night': d.shape = r.pick(G.gay); d.top = vary(r.pick(NIGHT)); d.low = vary(r.pick(NIGHT)); d.trim = vary(r.pick(GAY), 0.2, 1.3); d.has1 = some(['topper', woman ? 0.15 : 0.8], ['bowler', woman ? 0 : 0.6], ['brim', woman ? 0.5 : 0], [null, 4]); d.has2 = some(['bag', woman ? 2 : 0], ['flower', 0.35], ['slate', 0.5], [null, 3]); d.pace = r.range(0.85, 1.25); break;
    case 'elder': old = true; d.shape = r.pick(G.old); d.has1 = some(['cap', woman ? 0 : 3], ['scarf', woman ? 3 : 0], ['brim', 0.6], [null, 2]); d.has2 = some(['shopping', 2], ['bag', 1], ['trolley', 0.6], [null, 2]); d.pace = r.range(0.6, 0.85); d.walk = 'stroll'; break;
    case 'porter': d.shape = r.pick(G.work); d.top = vary(r.pick(CLOTH)); d.has1 = some(['cap', 3], ['hard', 0.7], [null, 1]); d.has2 = some(['trolley', 3], ['crate', 3]); d.trim = vary(r.pick([...VIS, ...GAY]), 0.2); d.pace = r.range(1.1, 1.35); break;
    case 'vendor': d.shape = r.pick(G.work); d.top = vary(r.pick(GAY)); d.has1 = some(['brim', 1], ['cap', 2], ['scarf', woman ? 2 : 0]); d.has2 = T('tray'); d.pace = 0.7; break;
    case 'sweeper': d.shape = r.pick(G.work); d.top = vary(VIS[0]!, 0.1); d.has1 = T('cap'); d.has2 = T('broom'); break;
    case 'student': d.shape = r.pick(G.any.slice(0, 4)); d.top = vary(r.pick(GAY)); d.has1 = some(['wool', 1.5], ['cap', 0.6], [null, 4]); d.has2 = some(['pack', 4], ['slate', 1], ['satchel', 1]); d.pace = r.range(1.15, 1.7); break;
    case 'warden': d.shape = r.pick(woman ? S('f-suit') : S('m-jacket', 'm-suit')); d.top = vary(HIS, 0.06); d.low = [0.03, 0.028, 0.032]; d.trim = BRASS; d.uniform = 0.9; d.has1 = T('cap'); d.has2 = some(['sash', 0], ['wand', 0.4], [null, 3]); d.size = 1.02; d.pace = 1.25; break;
    case 'folk': case 'plain': d.shape = r.pick(G.any); d.has1 = some(['cap', 1], ['wool', 0.7], ['bowler', woman ? 0 : 0.4], ['scarf', woman ? 0.8 : 0], ['brim', 0.3], [null, 5]); d.has2 = some(['bag', 1.5], ['shopping', 1.3], ['satchel', 1], ['pack', 0.7], ['slate', 1], ['paper', 0.4], [null, 4]); break;
  }
  const sh = shapes[d.shape]; d.skin = vary(r.pick(sh?.dark || DEEPS.has(d.shape) && sh?.dark ? DEEP : LIGHT), 0.12); d.hair = vary(old ? r.pick(GREY) : r.pick(HAIR), 0.2); d.size *= sh?.size ?? 1;
  if (kin >= 0) { const t = kinDress(kin, r), k = shapes[SHAPES + kin]; d.shape = SHAPES + kin; d.top = t.slice(0, 3) as unknown as Rgb; d.low = t.slice(3, 6) as unknown as Rgb; d.skin = t.slice(6, 9) as unknown as Rgb; d.trim = t.slice(9, 12) as unknown as Rgb; d.hair = kinSelf(kin, seed).second; d.size = kinTall(kin) * (k?.size ?? 1) * (1 + clamp(r.gauss(), -1.6, 1.6) * 0.045) * (kind === 'child' ? 0.68 : 1); d.has1 = 0; if (d.has2 === THING.pack || d.has2 === THING.satchel) d.has2 = T('bag'); }
  // Some of them are on the telephone. It is always the same conversation.
  if (!d.has2 && kind !== 'warden' && kind !== 'child' && r.chance(0.16)) { d.has2 = T('slate'); d.walk = 'ear'; }
  if (kind !== 'warden' && kind !== 'porter' && kind !== 'vendor' && kind !== 'sweeper' && d.has2 !== THING.trolley && umbrella(seed, air.rain)) { d.has2 = T('umbrella'); if (kind !== 'suit') d.trim = vary(r.pick(GAY), 0.2); else d.trim = [0.03, 0.03, 0.035]; }
  if (air.night > 0.6 && kind === 'folk' && r.chance(0.16)) d.has2 = T('lantern');
  const h = d.has2; if (h === THING.umbrella || h === THING.parasol || h === THING.lantern || h === THING.flower || h === THING.balloon) d.walk = 'held'; else if (h === THING.trolley) d.walk = 'push'; else if (h === THING.tray || h === THING.crate) d.walk = 'tray'; return d;
}
/** Somebody for a part, with what the part asks for put over what they would have worn. */
export const castOf = (kind: Kind, seed: number, air: Air, shapes: Parameters<typeof dressOf>[3], over: Partial<Omit<Dress, 'has1' | 'has2'>> & { has1?: ThingId | null; has2?: ThingId | null }): Dress => { const d = dressOf(kind, hash32(seed, 0xca57), { ...air, rain: 0, grip: 100 }, shapes), { has1, has2, ...o } = over; if (o.shape !== undefined && o.shape !== d.shape) d.size = (shapes[o.shape]?.size ?? 1) * (d.size / (shapes[d.shape]?.size ?? 1)); Object.assign(d, o); if (has1 !== undefined) d.has1 = T(has1); if (has2 !== undefined) d.has2 = T(has2); return d; };
export { HIS, BRASS, GAY };
