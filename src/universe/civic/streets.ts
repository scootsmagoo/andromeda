import { STREET as G } from './granary';
import { STREET as P0 } from './pilgrim';
import { STREET as P1 } from './pleasure';
import { STREET as S0 } from './signal';
import { STREET as S1 } from './spa';
import { STREET as U } from './university';
import { purposeOf, type Purpose } from '../character';
import type { CityLook } from '../citylook';
import type { Block } from '../cityvol';
import type { FitKind } from '../streetplan';

/**
 * What a town is for, on its ordinary pavements and in its yards: one thing in seven or so. The things are drawn by render/fits/
 * under the same names. As in streetplan's own table: how often, half length, half depth, height, whether it stops a walker, narrowest pavement.
 */
export type Kerb = readonly [kind: FitKind, weight: number, hx: number, hz: number, t: number, solid: boolean, pave: number];
interface Habit { /** Along the kerb. */ kerb?: readonly Kerb[]; /** Behind the houses, tries a block. Bigger. */ yard?: readonly Kerb[]; tries?: number }
export const HABITS: Record<Purpose, Habit> = {
  harbour: {
    kerb: [['x:handtruck', 1.1, 0.75, 0.5, 1.4, true, 0], ['x:pallet', 1, 0.85, 0.6, 1.3, true, 0], ['x:capstan', 0.9, 0.45, 0.45, 0.9, true, 0], ['x:lashings', 0.6, 0.7, 0.45, 0.6, false, 0]],
    yard: [['x:boxes', 1, 3.2, 1.35, 5.4, true, 0]], tries: 9,
  },
  bazaar: {
    kerb: [['x:barrow', 1.3, 1.15, 0.6, 1.9, true, 0], ['x:rugrack', 0.9, 1.2, 0.4, 2, true, 0], ['x:jars', 1, 0.9, 0.5, 1.1, true, 0], ['x:brazier', 0.6, 0.4, 0.4, 1.2, true, 0]],
    yard: [['x:awning', 1, 3, 2.6, 3.2, false, 0]], tries: 7,
  },
  forge: {
    kerb: [['x:steampipe', 1.2, 1.7, 0.35, 2.2, true, 0], ['x:ingots', 1, 0.9, 0.5, 0.8, true, 0], ['x:quench', 0.8, 0.7, 0.5, 1.1, true, 0], ['x:anvil', 0.6, 0.45, 0.35, 1, true, 0]],
    yard: [['x:flue', 1, 1.2, 1.2, 17, true, 0]], tries: 6,
  },
  breakers: {
    kerb: [['x:plate', 1.4, 1.5, 0.3, 2.2, true, 0], ['x:nozzle', 0.8, 0.75, 0.6, 1.3, true, 0], ['x:cutbin', 0.9, 0.95, 0.55, 1.2, true, 0], ['x:portholes', 0.7, 0.9, 0.4, 1.3, true, 0]],
    yard: [['x:rib', 1, 3, 1.1, 6.5, true, 0]], tries: 9,
  },
  court: {
    kerb: [['x:flagpole', 1.2, 0.25, 0.25, 7, true, 0], ['x:clipped', 1.6, 1.4, 0.4, 1.2, true, 0], ['x:standard', 0.7, 0.4, 0.4, 2.6, true, 0], ['x:edict', 0.4, 0.8, 0.25, 2.1, true, 4]],
    yard: [['x:parterre', 1, 2.6, 2.6, 1.3, true, 0]], tries: 5,
  },
  observatory: {
    kerb: [['x:globe', 1.1, 0.55, 0.55, 1.9, true, 0], ['x:spyglass', 0.8, 0.45, 0.45, 1.6, true, 0], ['x:sundial', 0.7, 0.5, 0.5, 1.1, true, 0], ['x:starseat', 1, 1, 0.45, 0.6, false, 0]],
    yard: [['x:smalldome', 1, 2.2, 2.2, 4.6, true, 0]], tries: 5,
  },
  granary: {}, spa: {}, pleasure: {}, signal: {}, pilgrim: {}, university: {},
};
/** Six of them keep theirs beside their buildings. Read when first asked for, since those files and the street plan know each other. */
const own = (P: Purpose) => { const t = { granary: G, pilgrim: P0, pleasure: P1, signal: S0, spa: S1, university: U }[P as 'granary']; return t?.map((f): Kerb => [f.k as FitKind, f.weight * 0.3, f.hx, f.hz, f.t, f.solid, f.hz > 0.6 ? (2 * f.hz + 1.05) / 0.58 : 0]); };
/** What the town a look belongs to is for: the same answer as its scheme gives, from anywhere in it. */
export const purposeBy = (look: CityLook): Purpose => purposeOf(look.temper, look.seed);
export const habit = (look: CityLook): Habit => { const P = purposeBy(look), h = HABITS[P]; h.kerb ??= own(P); return h; };

/** Those whose great buildings bring all their own trimmings: nobody hangs washing on them or lets them out as shops, but for walls of `Skin.Shop`. */
const DRESSED: ReadonlySet<Purpose> = new Set<Purpose>(['harbour', 'bazaar', 'forge', 'breakers', 'court', 'observatory']);
export const dressed = (o: Block) => (o.zone?.civic === 'great' || o.zone?.civic === 'lesser') && DRESSED.has(o.scheme!.purpose);
/** Those built of the palest stone the town could get, as its landmark is. Not where it would be black by Thursday. */
const PALE: ReadonlySet<Purpose> = new Set<Purpose>(['harbour', 'court', 'observatory']);
export const pale = (o: Block) => (o.zone?.civic === 'great' || o.zone?.civic === 'lesser') && PALE.has(o.scheme!.purpose);
