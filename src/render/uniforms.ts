import type { Rgb } from '../core/math';
import { hash32 } from '../core/rng';
import type { HullStyle } from '../universe/civ';
import { kinCast, type PeopleId } from '../universe/peoples';
import { STATURE } from './crowd';
import type { Dress } from './guards';

/** What sort of officer: on a beat, sent for, behind a shield, or the ones nobody wants to have sent for. */
export type Post = 'beat' | 'desk' | 'call' | 'shield' | 'elite';
export interface Livery { /** What the town calls them, one and several. */ one: string; many: string; cloth: Rgb; trim: Rgb; hat: number; /** Armour, for the last two sorts. */ plate: Rgb; bodies: readonly number[] }
/** One for each way of building. Colours are linear. Bodies are the crowd's: 0 coat, 1 work suit; the others come in frocks. */
export const LIVERY: Record<HullStyle, Livery> = {
  brass: { one: 'Warden', many: 'Wardens', cloth: [0.018, 0.045, 0.16], trim: [0.62, 0.38, 0.08], hat: 4, plate: [0.02, 0.035, 0.09], bodies: [0, 0, 1] },
  clean: { one: 'Constable', many: 'Constables', cloth: [0.62, 0.64, 0.63], trim: [0.01, 0.27, 0.32], hat: 5, plate: [0.3, 0.33, 0.34], bodies: [1, 0, 0] },
  patched: { one: 'Marshal', many: 'Marshals', cloth: [0.42, 0.13, 0.018], trim: [0.55, 0.42, 0.12], hat: 6, plate: [0.16, 0.07, 0.03], bodies: [1, 1, 0] },
  crystal: { one: 'Listener', many: 'Listeners', cloth: [0.075, 0.03, 0.15], trim: [0.55, 0.62, 0.72], hat: 7, plate: [0.05, 0.03, 0.09], bodies: [0] },
  organic: { one: 'Ranger', many: 'Rangers', cloth: [0.028, 0.105, 0.035], trim: [0.5, 0.36, 0.13], hat: 8, plate: [0.03, 0.055, 0.02], bodies: [0, 1, 1] },
  iron: { one: 'Enforcer', many: 'Enforcers', cloth: [0.016, 0.016, 0.018], trim: [0.46, 0.01, 0.016], hat: 4, plate: [0.012, 0.012, 0.014], bodies: [0] },
};
/** `dye` is what the town makes of the house's colours: towns/policing.ts. Everybody joins: one in three is of whichever people has a quarter here, where there are bodies for them. */
export function dressed(style: HullStyle, post: Post, seed: number, peoples: readonly PeopleId[], dye?: { cloth: Rgb; k: number; trim?: Rgb }): Dress {
  const L = LIVERY[style], h = hash32(seed, 0x9011), kin = peoples.length && h % 3 === 0 ? kinCast(peoples[(h >>> 4) % peoples.length]!) : -1, own = L.bodies[(h >>> 8) % L.bodies.length]!;
  const heavy = post === 'shield' || post === 'elite', cast = heavy ? 1 : kin >= 0 && STATURE[kin] ? kin : own;
  return { cast, scale: post === 'shield' ? 1.14 : post === 'elite' ? 1.05 : 1, cloth: heavy ? L.plate : dye ? [0, 1, 2].map((i) => L.cloth[i]! + (dye.cloth[i]! - L.cloth[i]!) * dye.k) as unknown as Rgb : L.cloth, trim: dye?.trim ?? L.trim, hat: heavy ? 2 : L.hat };
}
