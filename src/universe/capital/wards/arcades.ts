import { bazaar, galleria } from '../arcades/forms';
import { fitFray, fray } from '../rising/forms';
import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'arcades', name: 'The Arcades', about: 'Eleven thousand shops under one glass roof, near enough.', grip: 65,
  look: { temper: 'market', lively: 1 },
  plots: [
    { id: 'curtains', name: 'Fray, Curtains', what: 'The last curtain shop on the planet, in an old theatre behind five storeys of cloth.', todo: 'Look at curtains. She will ask who sent you.', gain: 'Curtains', risk: 0, at: [5, 2], form: fray, fit: fitFray, radius: 80 },
    { id: 'galleria', door: [0, 72, 0, 49], name: 'The Great Galleria', what: 'Three floors of shops under a glass roof, each with somebody behind the counter who knows what they are selling.', todo: 'Buy clothes, food, toys, paint, pets and things you did not know you wanted. Work a day at Halloran’s, or look for the thief who works there too.', gain: 'Anything you can carry', risk: 0, at: [3, 3], form: galleria, radius: 80 },
    { id: 'bazaar', door: [0, 76, 0, 50], name: 'Umbrella Market', what: 'The market for everything the Galleria will not sell, roofed with umbrellas.', todo: 'Haggle. Ask Ma Tansy what she needs carried.', gain: 'Bargains', risk: 1, at: [5, 5], form: bazaar, radius: 78 },
  ],
  deeds: [
    { key: 'arcades.list', side: 'rising', name: 'Make the list longer', todo: 'The Ministry keeps a list of what may be sold. Ask Ferris Blot at Loose Pages, in the Umbrella Market, for his version, and hang it in the office on the second floor of the Galleria while nobody is looking.', plot: 'bazaar', sway: -14 },
    { key: 'arcades.parcel', side: 'rising', name: 'Deliver eleven pounds of buttons', todo: 'Ma Tansy in the Umbrella Market has a parcel for Ambrose Quill at The Long Shelf, ground floor of the Galleria.', plot: 'bazaar', sway: -10 },
    { key: 'arcades.inspect', side: 'regime', name: 'Look in three drawers', todo: 'Under-Inspector Grebe, on the second floor of the Galleria, wants somebody to search the counters for things that are not on the list.', plot: 'galleria', sway: 13 },
  ],
};
export default ward;
