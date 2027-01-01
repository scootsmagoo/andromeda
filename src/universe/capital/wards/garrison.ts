import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'garrison', name: 'The Garrison', about: 'Barracks, parade grounds and the long prison. Everybody in step.', grip: 98,
  look: { temper: 'works', lively: 0.2 },
  plots: [
    { id: 'prison', name: 'The Correctional', what: 'The prison of the Metropole, where crooked people are made straight.', todo: 'Visit somebody, be locked up, or get people out.', gain: 'People who owe you', risk: 2, at: [5, 2] },
    { id: 'barracks', name: 'Barracks Nine', what: 'Where the legions sleep, drill and are inspected.', todo: 'Watch the drill, join it, or go through their lockers.', gain: 'Uniforms and arms', risk: 2, at: [2, 5] },
  ],
};
export default ward;
