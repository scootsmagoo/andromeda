import type { BeltKind } from '../../../render/wilds/belt-shape';

/** Who lives out here. The first is whoever the player meets first, wherever that is. */
export const FOLK = ['Nan Tuffet', 'Corrigan Sprat', 'Peg Ballast', 'Dunmore Flint', 'The Widow Quarles'] as const;
export const HELLO = ['You there, in the shiny one. Mind the rocks. They were here first.', 'If one of them glows, shoot it. If one of them says hello, that is me.'];
export const WELCOME = ['New face. Or an old face, I have stopped cleaning the window.', 'Another belt, another idiot. I mean that as one idiot to another.'];
export const BURST = ['That is how you do it. My late husband used a hammer.', 'Lovely. You will have been heard, of course.', 'Pick it up before somebody else does.'];
export const JUMPERS = ['Lights on, lads. Thank you for digging that up for us.', 'We were here all along. We were being a rock.', 'That is our ore. We have been sitting next to it for a week.'];
export const JUMPED = 'Well! They will not be claiming anything for a bit. Come and see me. I have something to tell you, and I do not like shouting it.';
/** What is dug up, and what it goes by over a counter: goods by the ton, and things that fit in a pocket. */
export const ORE: Record<BeltKind, { goods: readonly string[]; items: readonly string[]; label: string }> = {
  ice: { goods: ['ice', 'ice', 'he3'], items: ['frost', 'lumen', 'cobalt'], label: 'Deep ice' }, iron: { goods: ['ore', 'ore', 'ore'], items: ['titanium', 'gold', 'copper'], label: 'Iron ore' },
  carbon: { goods: ['ore', 'he3', 'he3'], items: ['uranium', 'titanium', 'gold'], label: 'Black ore' }, crystal: { goods: ['glass', 'ore', 'optics'], items: ['lumen', 'cobalt', 'voidglass'], label: 'Crystal' }, wreck: { goods: ['scrap', 'scrap', 'parts'], items: ['coil', 'circuit', 'powercell'], label: 'Salvage' },
};
export const BOSS = 'Mister Softly';
export const SOFTLY = {
  mouth: 'Good evening. This is a private mountain. The way out is behind you, and also in front of you, eventually.', guns: 'That gun had a name. It was called Denise.', half: 'You are still coming. Most people have hit something by now.',
  core: 'So this is what you look like. We heat four hundred homes with that furnace. Please do not shoot the clamps.', clamp: ['Now I did ask you not to shoot those.', 'That was load-bearing. Everything in here is load-bearing.', 'Three left. I am going to put my hat on.', 'Everybody to the boats, please. Walk. No, all right, run.'],
  bare: 'The town is out. All of them, counted twice, and the cat. It is only you, me and the furnace now, and I am leaving.', blown: 'You have about as long as it takes to say this. The back door is open.', after: 'My mountain! I had only just had it hollowed.',
};
export const AFTER = ['Half of them have moved in with me. They are quite nice when they are not robbing you.', 'We are keeping the tunnel as it is. The young ones race it. The guns still work, nobody can find the switch.'];
