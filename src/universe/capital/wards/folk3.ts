import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'folk3', name: 'The Quiet Quarters', about: 'The peoples who were counted last, and have noticed.', grip: 48,
  look: { temper: 'garden', lively: 0.6 },
  folk: [{ people: 'thessil', name: 'Thessil Garden', at: [1, 1] }, { people: 'unowned', name: 'The Unowned', at: [6, 1] }],
  plots: [
    { id: 'sanctuary', name: 'The Listening House', what: 'Where people go who have nowhere else, and are not asked why.', todo: 'Help, hide somebody, or be hidden.', gain: 'People who will not forget it', risk: 0, at: [4, 4] },
  ],
};
export default ward;
