import { PURPOSES, purposeOf, type PurposeDef } from '../character';
import { FACTIONS } from '../civ';
import { cityLook } from '../citylook';
import type { CitySite } from '../terrain';

/** What a town is for, for those who have only heard of it: the same answer as its plan gives, without having to lay the plan out. */
export const knownFor = (c: Pick<CitySite, 'seed' | 'faction'>): PurposeDef => PURPOSES[purposeOf(cityLook(c.seed, FACTIONS[c.faction]!.style).temper, c.seed)];
