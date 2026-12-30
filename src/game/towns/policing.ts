import type { Rgb } from '../../core/math';
import { PURPOSES, type Purpose } from '../../universe/character';
import type { Crime } from '../law';

/** What a drawn weapon is in this town: nobody's business, a matter for a polite word, a fine if it stays out, or something to come running for. */
export type GunRule = 'shrug' | 'ask' | 'fine' | 'alarm';
/** How one sort of town keeps order. `PURPOSES[...].order` says how hard; this says about what, with whom, and in what sort of mood. */
export interface Manner {
  /** How much more or less than anywhere else it minds each thing. 1 where nothing is said. */ minds: Partial<Record<Crime, number>>;
  gun: GunRule;
  /** Pairs walking about when nothing is wrong. */ pairs: number;
  /** On their feet at once, by level; and cars after somebody at once. */ many: readonly number[]; cars: readonly number[];
  /** Against the usual: how fast they come, and how long they go on looking. */ haste: number; patience: number;
  /** Chance out of 1 that money changes a mind, and that an argument does. */ bribe: number; argue: number;
  /** Drones by level, and the level at which something heavier is sent. */ drones: readonly number[]; heavy: number;
  /** Cars standing in the yard behind the precinct. */ yard: number;
  /** Over the house's own uniform: a colour for the coat, how much of it, and one for the facings. */ dye?: { cloth: Rgb; k: number; trim?: Rgb };
  /** Asked how things are; asked what they mind; and what is said to somebody with a weapon out. */ about: string; rules: string; put: readonly string[];
}
const MANY = [0, 2, 4, 6, 8, 10], CARS = [0, 1, 2, 3, 4, 4], DRONES = [0, 0, 1, 2, 3, 3];
const usual = { minds: {}, gun: 'ask', pairs: 2, many: MANY, cars: CARS, haste: 1, patience: 1, bribe: 0.25, argue: 0.3, drones: DRONES, heavy: 4, yard: 4, put: ['Put that away in town, please.', 'Is that loaded? Put it away before I have to ask.'] } satisfies Partial<Manner>;

export const MANNERS: Record<Purpose, Manner> = {
  // Everything here belongs to somebody who is not here to look after it.
  harbour: { ...usual, minds: { theft: 1.7, trespass: 1.5, vehicle: 1.2, assault: 0.8, fare: 0.6 }, bribe: 0.4, dye: { cloth: [0.3, 0.12, 0.02], k: 0.35, trim: [0.75, 0.55, 0.08] },
    about: 'Busy. Four thousand crates came in this morning and I am told that all of them left again.', rules: 'Theft, mostly. A dock where things go missing is a dock nobody uses. A scuffle on pay day we can live with.' },
  // They walk slowly, know everybody, and would like to be bought lunch.
  bazaar: { ...usual, minds: { theft: 1.8, reckless: 1.4, assault: 0.9, fare: 0.7 }, pairs: 3, haste: 0.92, bribe: 0.7, argue: 0.45, dye: { cloth: [0.4, 0.12, 0.03], k: 0.3, trim: [0.7, 0.45, 0.1] },
    about: 'Loud, which is how it should be. When the market goes quiet I put my lunch down.', rules: 'Do not take what you have not paid for, and do not drive through the stalls. Everything else can be discussed.' },
  granary: { ...usual, minds: { wreckage: 1.5, reckless: 1.3, theft: 0.7, fare: 0.6 }, pairs: 1, many: [0, 2, 4, 4, 6, 8], cars: [0, 1, 1, 2, 3, 3], haste: 0.94, argue: 0.5, yard: 2, dye: { cloth: [0.12, 0.2, 0.05], k: 0.35 },
    about: 'Quiet. Somebody left a gate open on Tuesday. We are still talking about it.', rules: 'Mind the glass. Half the system eats what grows behind it. Take an apple if you are hungry, nobody will chase you for an apple.' },
  // Nobody raises their voice. That includes whoever arrests you.
  spa: { ...usual, minds: { assault: 1.5, reckless: 1.5, murder: 1.2, theft: 0.9 }, gun: 'fine', haste: 0.95, patience: 1.1, drones: [0, 0, 0, 1, 2, 2], dye: { cloth: [0.75, 0.78, 0.76], k: 0.75, trim: [0.1, 0.42, 0.42] },
    about: 'Peaceful, thank you. People come a very long way for that.', rules: 'Noise, chiefly. No weapons in the street, no racing, no fighting. People here have been told by a doctor not to be startled.', put: ['No weapons in the street here, please. It is posted, very quietly.', 'Would you put that away? You are raising everybody’s heart rate.'] },
  // Everybody here lifts things for a living, and the officers were hired from among them.
  forge: { ...usual, minds: { assault: 0.55, wreckage: 1.7, theft: 1.1, reckless: 0.8 }, haste: 1.02, bribe: 0.2, dye: { cloth: [0.05, 0.045, 0.04], k: 0.7, trim: [0.9, 0.3, 0.03] },
    about: 'Hot. A fight at the change of shift, one broken nose, everybody went to supper together.', rules: 'Fists are your own affair. Touch the works, or anything that keeps the furnaces lit, and you will see how many of us there are.' },
  // Two of them, and it has been a long week.
  breakers: { ...usual, minds: { theft: 0.35, vehicle: 0.5, reckless: 0.4, assault: 0.6, trespass: 0.2, fare: 0.2, wreckage: 0.5 }, gun: 'shrug', pairs: 1, many: [0, 2, 2, 4, 6, 6], cars: [0, 0, 1, 1, 2, 2], haste: 0.82, patience: 0.5, bribe: 0.85, argue: 0.6, drones: [0, 0, 0, 0, 1, 1], heavy: 9, yard: 1, dye: { cloth: [0.13, 0.085, 0.05], k: 0.6 },
    about: 'There are two of us. There were three, and then there was a pension. If nobody is bleeding, we call it a good day.', rules: 'Do not kill anybody. The rest is mostly salvage. If something was yours this morning, you should have written your name on it.', put: ['Nice. Does it work? No, do not show me.'] },
  // Money comes here on purpose. A gun frightens it.
  pleasure: { ...usual, minds: { theft: 0.4, fare: 0.3, reckless: 0.7, trespass: 0.4, vehicle: 0.7, assault: 1.1, weapon: 1.6 }, gun: 'alarm', pairs: 3, bribe: 0.65, argue: 0.4, dye: { cloth: [0.28, 0.02, 0.12], k: 0.6, trim: [0.85, 0.6, 0.18] },
    about: 'Everybody is having a lovely time, and two of them have lost their trousers.', rules: 'A gun in the street, more than anything. People stop spending. Picked pockets we file under entertainment.', put: ['Gun! Put it away, now! There are people dancing!', 'Not here. Weapon away, this moment.'] },
  // Every lamp post has been listening the whole time.
  signal: { ...usual, minds: { trespass: 1.5, vehicle: 1.2, wreckage: 1.3 }, pairs: 1, many: [0, 2, 4, 4, 6, 8], cars: [0, 1, 1, 2, 3, 3], patience: 1.35, bribe: 0.05, argue: 0.15, drones: [0, 1, 2, 3, 4, 4], dye: { cloth: [0.03, 0.06, 0.12], k: 0.5, trim: [0.1, 0.7, 0.75] },
    about: 'All recorded. This, too. Say something nice.', rules: 'It does not matter what I mind. The drones have already seen it, and they do not take money. Believe me, I have asked on behalf of others.' },
  // They would much rather you were sorry.
  pilgrim: { ...usual, minds: { theft: 1.2, murder: 1.4, assault: 1.3, reckless: 1.2, fare: 0.2 }, gun: 'fine', haste: 0.88, patience: 0.9, bribe: 0.1, argue: 0.75, drones: [0, 0, 0, 1, 2, 2], dye: { cloth: [0.42, 0.26, 0.07], k: 0.55, trim: [0.5, 0.06, 0.03] },
    about: 'A good number on the steps today. One of them turned round at the top and went down to fetch a friend.', rules: 'Nobody carries a weapon on the way to the Steps. If you have done something, say so. You would be surprised how far that goes here.', put: ['Not on this road, friend. Put it away and walk with the rest.', 'A thousand years without a drawn weapon on these streets. Nearly.'] },
  // Somebody will want to know what you meant by it.
  university: { ...usual, minds: { theft: 1.1, fare: 0.4, trespass: 0.6, reckless: 0.8 }, haste: 0.95, bribe: 0.15, argue: 0.85, dye: { cloth: [0.05, 0.02, 0.09], k: 0.45, trim: [0.55, 0.5, 0.35] },
    about: 'An argument about commas got as far as the fountain. Nobody drowned.', rules: 'Late books, officially. Otherwise the usual things. If you think that you were in the right, do say so. We have a form, and I have an hour.' },
  // Behave.
  court: { ...usual, minds: { trespass: 1.4, fare: 1.6, vehicle: 1.1 }, gun: 'fine', pairs: 4, haste: 1.08, patience: 1.25, bribe: 0, argue: 0.05, yard: 5, dye: { cloth: [0.012, 0.012, 0.02], k: 0.6, trim: [0.8, 0.62, 0.2] },
    about: 'In order. We would like it to go on being in order.', rules: 'All of it. It is written down on the wall of the Assembly House in letters as tall as I am. No drawn weapons, no riding without a ticket, and keep to the road.', put: ['Weapons are not carried drawn in the capital. Put it away, or it is a fine.', 'Holster that. I shall not ask a second time.'] },
  // They work in the dark, and would thank you to leave it as it is.
  observatory: { ...usual, minds: { reckless: 1.5, wreckage: 1.4, theft: 0.9 }, pairs: 1, patience: 1.2, argue: 0.4, drones: [0, 0, 1, 2, 2, 2], dye: { cloth: [0.02, 0.025, 0.07], k: 0.65, trim: [0.45, 0.12, 0.08] },
    about: 'Clear skies, so nobody has looked down all night.', rules: 'Lamps, explosions, anything bright. The Great Eye is open for six hours and it has waited four years for tonight.' },
};
/** How long somebody has to put a weapon away after being asked, seconds. */
export const GRACE: Record<GunRule, number> = { shrug: Infinity, ask: Infinity, fine: 6, alarm: 3 };
export const mannerOf = (p: Purpose): Manner => MANNERS[p];
export const orderOf = (p: Purpose) => PURPOSES[p].order;
