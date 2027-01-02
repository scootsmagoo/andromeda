import type { WardDef } from '../kit';
import { FORMS } from '../pleasure/forms';

/** One park round the lake: the fair to the north of it, and the glasshouse, the animals and the arena going down the east side. */
const ward: WardDef = {
  id: 'pleasure', name: 'The Permitted Gardens', about: 'Rides, an arena, a menagerie and a lake. Fun is from nine until five.', grip: 62,
  look: { temper: 'garden', purpose: 'pleasure', lively: 1, green: 1 },
  plots: [
    { id: 'fair', door: [0, 80], name: 'Joy by Numbers', what: 'The fairground: a big wheel, and a coaster that leaves by the gate and comes back over the lake.', todo: 'Ride everything, win at the stalls, and meet somebody at the gate to go round with.', gain: 'Prizes, and your breath back', risk: 0, at: [3, 3], force: true, reach: 1500, radius: 84, ...FORMS.fair },
    { id: 'backrow', door: [0, 58], name: 'The Back Row', what: 'The older half of the fair: a ghost train, dodgems, and a hall of mirrors that are not permitted to be bent.', todo: 'Drive the dodgems, take the ghost train, ring the bell, and find the one mirror that is real.', gain: 'Prizes one keeps', risk: 0, at: [4, 3], force: true, reach: 800, radius: 84, ...FORMS.backrow },
    { id: 'lake', door: [16, -69, 30, -16], name: 'The Regulation Lake', what: 'A square lake with a round island, where old people dance and the fireworks go up.', todo: 'Pedal a swan, dance on the island, fly a kite, and stay for the fireworks.', gain: 'An evening', risk: 0, at: [3, 4], force: true, reach: 900, radius: 84, ...FORMS.lake },
    { id: 'glasshouse', door: [0, 52], name: 'The Straight House', what: 'A palace of glass, kept by a man who has straightened eleven thousand trees.', todo: 'See what grows, and find out where the gardener goes in the afternoon.', gain: 'Something that grows', risk: 1, at: [4, 4], force: true, reach: 1000, radius: 84, ...FORMS.glasshouse },
    { id: 'menagerie', name: 'The Menagerie', what: 'Animals from eight worlds, most of them better behaved than the visitors.', todo: 'Feed them, and help the keeper with the one that has got out.', gain: 'Friends with more legs than you', risk: 0, at: [4, 5], force: true, reach: 800, radius: 84, ...FORMS.menagerie },
    { id: 'arena', name: 'The Level Field', what: 'Four square stands round a ring of sand, and nine thousand people who know all the words.', todo: 'Fight your way up under a name of your own, bet on other people doing it, or help the champion to lose.', gain: 'A name, a song and the purse', risk: 1, at: [5, 5], force: true, reach: 1100, radius: 84, ...FORMS.arena },
  ],
  deeds: [
    { key: 'pleasure.crooked', side: 'rising', name: 'Let the garden grow crooked', todo: 'The gardener at the Straight House goes behind the big hedge every afternoon. Go and see what is there.', plot: 'glasshouse', sway: -20 },
    { key: 'pleasure.clock', side: 'rising', name: 'Keep the fair open', todo: 'The fair shuts at five because the clock on the drop tower says so. Speak to Hettie Lark, by the tower at Joy by Numbers.', plot: 'fair', sway: -12 },
    { key: 'pleasure.bout', side: 'rising', name: 'Let Osric Ham lose', todo: 'The champion at the Level Field has not been allowed to lose for eleven years. He would like to talk to somebody about it.', plot: 'arena', sway: -12 },
    { key: 'pleasure.smiles', side: 'regime', name: 'Inspect the smiles', todo: 'Smiling is compulsory at Joy by Numbers, and somebody has to check. Ask Inspector Prewitt at the gate.', plot: 'fair', sway: 8 },
  ],
};
export default ward;
