import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'motor', name: 'The Motor Mile', about: 'Works, garages and showrooms, and the fastest street on the planet.', grip: 70,
  look: { temper: 'works', lively: 0.8 },
  plots: [
    { id: 'showroom', name: 'Camber and Daughters', what: 'Vehicles of every sort, new and very nearly new.', todo: 'Look, sit in them, try one out, buy one.', gain: 'Something with your name on the papers', risk: 0, at: [3, 3] },
    { id: 'circuit', name: 'The Quarry Street Loop', what: 'The race they hold at night, round a real block.', todo: 'Race, or bet on somebody who can.', gain: 'Prize money and a name', risk: 1, at: [5, 5] },
  ],
};
export default ward;
