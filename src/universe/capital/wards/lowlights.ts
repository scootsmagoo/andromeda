import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'lowlights', name: 'The Low Lights', about: 'The red-light streets: clubs, cabarets, pawnshops, and the people who run them.', grip: 40,
  look: { temper: 'neon', lively: 1 },
  plots: [
    { id: 'velvet', name: 'The Velvet Ruler', what: 'The best-known strip club on the planet. The Paramount has never been. There is a booth with his name on it.', todo: 'Watch the show, buy somebody a drink, and hear what is said after the third one.', gain: 'Secrets', risk: 1, at: [3, 3] },
    { id: 'alley', name: 'Threepenny Row', what: 'A street of doors nobody official goes through, at the same time as anybody else.', todo: 'Pawn things, buy things, play cards with the wrong people.', gain: 'Whatever fell off something', risk: 2, at: [5, 5] },
  ],
};
export default ward;
