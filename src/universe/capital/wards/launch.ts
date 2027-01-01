import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'launch', name: 'The Launch Fields', about: 'Where the settler ships leave from, full, every hour.', grip: 88,
  look: { temper: 'works', lively: 0.6 },
  plots: [
    { id: 'terminal', name: 'Departures', what: 'The hall where millions queue to be sent to somebody else’s world.', todo: 'See who is going and who is not being asked.', gain: 'Papers, passage and the truth about it', risk: 1, at: [4, 3] },
    { id: 'gantry', name: 'Gantry One', what: 'A settler ship, standing up, being filled.', todo: 'Go up the tower. Go aboard. Be off again before it leaves.', gain: 'A view nobody forgets', risk: 1, at: [2, 5] },
  ],
};
export default ward;
