import type { WardDef } from '../kit';
import { FORMS } from '../strip/forms';

/** One street, two rows deep: the mountain, the ring and a square along one side of it, the water, the house and the angle along the other. */
const ward: WardDef = {
  id: 'strip', name: 'The Level Strip', about: 'Casinos, each one brighter than the next. The odds are on the wall, by law.', grip: 60,
  look: { temper: 'neon', purpose: 'pleasure', lively: 1, walls: [[0.34, 0.2, 0.3], [0.2, 0.17, 0.32], [0.36, 0.24, 0.18], [0.16, 0.2, 0.28]], neon: [[1, 0.16, 0.34], [1, 0.6, 0.15], [0.08, 0.85, 0.8], [0.55, 0.2, 1]] },
  plots: [
    { id: 'grandcasino', door: [0, 42, 0, 4], name: 'The Golden Mean', what: 'The greatest casino in the galaxy, in a gold ring forty floors high. It has never lost.', todo: 'Play cards, dice, the wheel and the machines, hear Ottoline Vane sing, and get into the room upstairs. Or find out why it never loses.', gain: 'A fortune, either way round', risk: 1, at: [3, 4], form: FORMS.golden, radius: 84 },
    { id: 'arcadia', door: [0, -50, 0, -11], name: 'The Lucky Right Angle', what: 'A cheaper house with a louder floor, under a tower with an arm.', todo: 'Bet on the floor polishers as they race, play cards against people who cannot keep a straight face, and ride the Plumb Line down from the arm.', gain: 'Small fortunes', risk: 1, at: [1, 3], form: FORMS.angle, radius: 84 },
    { id: 'upended', name: 'The Wrong Way Up', what: 'A house standing on its chimneys, garden and all. It has a licence.', todo: 'Play the Lean, which is played nowhere else. You are let in by the chimney.', gain: 'What you dare to stop at', risk: 0, at: [3, 3], form: FORMS.upended, radius: 84 },
    { id: 'eventemper', name: 'The Even Temper', what: 'A casino under a volcano that loses its temper every few minutes.', todo: 'Bet on how high the next one goes, then watch it with a drink.', gain: 'Four times your money, if you can read smoke', risk: 0, at: [2, 4], form: FORMS.volcano, radius: 84 },
    { id: 'stillwaters', door: [0, -80, 12, 0], name: 'Still Waters', what: 'A canal with houses round it, and boats that go round in a circle.', todo: 'Be rowed round under the bridges, and listen to the man with the oar. He used to work across the street.', gain: 'A quiet ten minutes, and possibly work', risk: 2, at: [2, 3], form: FORMS.canal, radius: 84 },
  ],
  deeds: [
    { key: 'strip.heist', side: 'rising', name: 'Rob the Golden Mean', todo: 'The Paramount keeps his own money in the vault of the Golden Mean. Speak to Tobit Lull, who rows at Still Waters.', plot: 'stillwaters', sway: -20 },
    { key: 'strip.slant', side: 'rising', name: 'Show them why it never loses', todo: 'Something is not right with the floor of the Golden Mean. Find out what, and let everybody in the room see it.', plot: 'grandcasino', sway: -14 },
    { key: 'strip.crew', side: 'regime', name: 'Catch the crew', todo: 'Somebody means to rob the Golden Mean. Ask for Seraph Mould at the cashier’s cage, and find out who.', plot: 'grandcasino', sway: 12 },
  ],
};
export default ward;
