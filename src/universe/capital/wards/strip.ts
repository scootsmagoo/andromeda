import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'strip', name: 'The Level Strip', about: 'Casinos, each one brighter than the next. The odds are on the wall, by law.', grip: 60,
  look: { temper: 'neon', lively: 1 },
  plots: [
    { id: 'grandcasino', name: 'The Golden Mean', what: 'The greatest casino in the galaxy, which has never lost.', todo: 'Play cards, dice, wheels and machines. Or find out why it never loses.', gain: 'A fortune, either way round', risk: 1, at: [3, 3] },
    { id: 'arcadia', name: 'The Lucky Right Angle', what: 'A cheaper house, with a louder floor.', todo: 'Play for small money, and watch the fights.', gain: 'Small fortunes', risk: 0, at: [5, 5] },
  ],
};
export default ward;
