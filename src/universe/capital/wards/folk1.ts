import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'folk1', name: 'The Registered Quarters', about: 'Three peoples the Dominion says do not live here.', grip: 55,
  look: { temper: 'market', lively: 0.9 },
  folk: [{ people: 'veshi', name: 'Veshi Steps', at: [1, 1] }, { people: 'korrum', name: 'Korrum Yard', at: [6, 1] }, { people: 'ithiri', name: 'Ithiri Lane', at: [1, 6] }],
  plots: [
    { id: 'commons', name: 'The Commons', what: 'Where three peoples share one kitchen and argue about it.', todo: 'Eat, trade, and carry word between them.', gain: 'Three sorts of friend', risk: 0, at: [4, 4] },
  ],
};
export default ward;
