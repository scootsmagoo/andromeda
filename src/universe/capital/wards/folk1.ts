import { hex } from '../../../core/math';
import { commons, longharp, songforge, tidestair } from '../folk/forms';
import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'folk1', name: 'The Registered Quarters', about: 'Veshi, Korrum and Ithiri, who the Dominion says do not live here, and taxes twice.', grip: 55,
  look: { temper: 'market', purpose: 'bazaar', lively: 0.95, green: 0.35, walls: ['#8a4a34', '#c9a878', '#5c564f', '#3f625e'].map(hex), cloth: ['#d9482f', '#f0c25a', '#2a5fb0', '#a8421c', '#1f5f6a'].map(hex), neon: ['#ff9a4a', '#58e0c8', '#ffe0a0', '#ff6a20'].map(hex) },
  folk: [{ people: 'veshi', name: 'Veshi Steps', at: [2, 2], r: 2 }, { people: 'korrum', name: 'Korrum Yard', at: [6, 2], r: 2 }, { people: 'ithiri', name: 'Ithiri Lane', at: [2, 6], r: 2 }],
  plots: [
    { id: 'commons', name: 'The Commons', what: 'One kitchen with three roofs, shared by three peoples who have argued in it for thirty years.', todo: 'Eat at each of the three kitchens, settle the quarrel over the fire, forge papers, and hear which street the inspectors are in.', gain: 'Food that does something, credits, and three sorts of friend', risk: 0, at: [4, 4], radius: 84, form: commons },
    { id: 'tidestair', name: 'The Tidestair', what: 'The Veshi steam market: seven terraces of stalls with a hot river running down them, and supper floating past on it.', todo: 'Take a bowl as it floats by, steam in the top pool, and send a message down the water in lamps.', gain: 'The best fish on the planet, and a word passed on', risk: 1, at: [3, 2], radius: 84, form: tidestair },
    { id: 'songforge', name: 'The Reckoning Hall', what: 'The Korrum forge where debts are settled by singing, and the loudest hammer in the city is never late.', todo: 'Sing a debt away in time with the hammers, or cast a stamp that the Registry did not.', gain: 'Armour, credits, and papers for people who need them', risk: 1, at: [5, 2], radius: 84, form: songforge },
    { id: 'longharp', name: 'The Long Harp', what: 'An Ithiri tower strung from top to bottom like an instrument. The wind plays it, and the whole ward can hear what sort of day it is.', todo: 'Ride the basket to the top, play the strings, and fly a kite over the roofs.', gain: 'The best view in the ward, and a warning given in time', risk: 1, at: [3, 6], radius: 84, form: longharp },
  ],
  deeds: [
    { key: 'folk1.kitchen', side: 'rising', plot: 'commons', sway: -8, name: 'Settle the quarrel at the Commons', todo: 'Talk to the three cooks at the Commons and find an order at the fire that all three can live with.' },
    { key: 'folk1.stamp', side: 'rising', plot: 'songforge', sway: -14, name: 'Cast a stamp for the Registry’s papers', todo: 'Talk to the founder in the Reckoning Hall, then strike the stamp in time with the hammers.' },
    { key: 'folk1.word', side: 'rising', plot: 'tidestair', sway: -10, name: 'Send the word down the water', todo: 'Talk to the lamp keeper on the top terrace of the Tidestair and float the lamps in the right order.' },
    { key: 'folk1.kites', side: 'rising', plot: 'longharp', sway: -12, name: 'Raise the red kite', todo: 'Ride the basket up the Long Harp and fly the kite that tells the ward a raid is coming.' },
    { key: 'folk1.complaint', side: 'regime', plot: 'commons', sway: 9, name: 'Hand in the smoke forms', todo: 'Take the forms from the Registry clerk at the Commons, and get a signature from all three cooks against one another.' },
  ],
};
export default ward;
