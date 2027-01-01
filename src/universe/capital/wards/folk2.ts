import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'folk2', name: 'The Lantern Quarters', about: 'Three more, and their lamps, and their festivals with no permit.', grip: 50,
  look: { temper: 'neon', lively: 1 },
  folk: [{ people: 'tessar', name: 'Tessar Lamps', at: [1, 1] }, { people: 'nuumi', name: 'Nuumi Court', at: [6, 1] }, { people: 'kyth', name: 'Kyth Corner', at: [1, 6] }],
  plots: [
    { id: 'festival', name: 'Lantern Court', what: 'A feast every night, moved one street along whenever the police come.', todo: 'Join in, carry a lantern, keep a lookout.', gain: 'Food, music and favours', risk: 0, at: [4, 4] },
  ],
};
export default ward;
