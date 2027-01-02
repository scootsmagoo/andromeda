import { hash32 } from '../core/rng';
import type { Temper } from './citylook';

/**
 * What a town is for. Its temper says how it looks; this says why anybody is there at all: what it makes, who comes,
 * and the two great buildings that go with it, which stand near the landmark (see zoning.ts, civicforms.ts, towns/civics.ts).
 */
export type Purpose = 'harbour' | 'bazaar' | 'granary' | 'spa' | 'forge' | 'breakers' | 'pleasure' | 'signal' | 'pilgrim' | 'university' | 'court' | 'observatory';
export interface PurposeDef {
  id: Purpose; /** "The town is a ..." */ label: string; /** Plain words for menus and the arrival title. */ line: string; about: string;
  /** The great building and the lesser one. */ great: string; lesser: string;
  /** What is cheap here and what is wanted, by goods id where trade has one. */ makes: readonly string[];
  /** How hard the law is here: 0 easy-going to 1 strict. */ order: number;
}
export const PURPOSES: Record<Purpose, PurposeDef> = {
  harbour: { id: 'harbour', label: 'Freight harbour', line: 'Everything on this world passes through here', about: 'Cranes, stacked containers and an auction floor where whole cargoes change hands before breakfast. Everybody is on the way to somewhere else.', great: 'Cargo Exchange', lesser: 'Container docks', makes: ['parts', 'ore'], order: 0.5 },
  bazaar: { id: 'bazaar', label: 'Market city', line: 'A city built round one enormous market', about: 'The covered market came first and the city grew round it. Four thousand stalls, one roof, and streets named for what was sold there.', great: 'Grand Bazaar', lesser: 'Caravan court', makes: ['cloth', 'spice'], order: 0.35 },
  granary: { id: 'granary', label: 'Garden city', line: 'Feeds half the system from its glasshouses', about: 'Glasshouse terraces, seed vaults and orchards on the roofs. Most of what the system eats was planted by somebody who lives here.', great: 'Glasshouse Terraces', lesser: 'Seed Vault', makes: ['food', 'seeds'], order: 0.4 },
  spa: { id: 'spa', label: 'Healing city', line: 'People cross the arm for the waters', about: 'Hot springs under white halls. The sick come to be well, the well come to be fussed over, and nobody raises their voice.', great: 'The Baths', lesser: 'House of Rest', makes: ['medicine'], order: 0.65 },
  forge: { id: 'forge', label: 'Foundry city', line: 'Hulls and engines are cast here, day and night', about: 'The furnaces have not been out in two hundred years. The sky is orange, the work is hard and the wages are the best on the planet.', great: 'The Great Foundry', lesser: 'Casting yard', makes: ['alloys', 'parts'], order: 0.55 },
  breakers: { id: 'breakers', label: 'Shipbreaking city', line: 'Where old ships come to be taken apart', about: 'Dead hulls lie across the edge of town and half the houses are made of them. If a part exists, it is here, under something.', great: 'The Breaking Yard', lesser: 'Salvage halls', makes: ['scrap', 'parts'], order: 0.15 },
  pleasure: { id: 'pleasure', label: 'Pleasure city', line: 'Open all night, every night', about: 'Casinos, an arena, theatres and rooftop bars. Money comes here on purpose and leaves by accident.', great: 'The Arena', lesser: 'Casino Royale', makes: ['luxuries'], order: 0.45 },
  signal: { id: 'signal', label: 'Signal city', line: 'The voice and memory of the system', about: 'Every message for forty light years is relayed from its masts, and every one of them is on file. It never switches off.', great: 'The Relay', lesser: 'Memory Hall', makes: ['electronics'], order: 0.7 },
  pilgrim: { id: 'pilgrim', label: 'Holy city', line: 'Pilgrims have climbed its stairs for a thousand years', about: 'A temple on a mountain of steps, and a city that lives by looking after whoever comes to climb them. Every people has a chapel here.', great: 'The Thousand Steps', lesser: 'Pilgrims’ Hospice', makes: ['relics'], order: 0.5 },
  university: { id: 'university', label: 'University city', line: 'A library with a city round it', about: 'Quadrangles, reading rooms and arguments. A third of the people here are students and another third are avoiding their own examinations.', great: 'The Great Library', lesser: 'Old Quadrangle', makes: ['books', 'data'], order: 0.4 },
  court: { id: 'court', label: 'Capital', line: 'Where the laws are made, and kept', about: 'Parliament, embassies, wide avenues and more police than anywhere else on the planet. Behave.', great: 'The Assembly House', lesser: 'Embassy Row', makes: ['luxuries'], order: 1 },
  observatory: { id: 'observatory', label: 'Observatory city', line: 'Built round the largest telescope in the sector', about: 'Street lamps are hooded so as not to spoil the dark. Astronomers, navigators and mapmakers work by night, and the museum of worlds is free.', great: 'The Great Eye', lesser: 'Museum of Worlds', makes: ['charts', 'data'], order: 0.6 },
};
const OF: Record<Temper, readonly [Purpose, Purpose]> = {
  market: ['harbour', 'bazaar'], garden: ['granary', 'spa'], works: ['forge', 'breakers'], neon: ['pleasure', 'signal'], old: ['pilgrim', 'university'], grand: ['court', 'observatory'],
};
/** What a town with this temper and seed is for. */
export const purposeOf = (temper: Temper, seed: number): Purpose => OF[temper][hash32(seed, 0x9c4) & 1]!;
/** The other way about: which temper goes with a purpose. */
export const temperOf = (p: Purpose): Temper => (Object.keys(OF) as Temper[]).find((t) => OF[t].includes(p))!;
