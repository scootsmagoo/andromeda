import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'voice', name: 'The Voice', about: 'Studios, printing works and the office that decides what happened yesterday.', grip: 90,
  look: { temper: 'grand', purpose: 'signal', lively: 0.7 },
  plots: [
    { id: 'studio', name: 'Studio One', what: 'Where the Paramount’s broadcasts are made, several times each, until he looks tall.', todo: 'Be in the audience, be on the programme, or be in the gallery with your hand on the switch.', gain: 'A very large audience', risk: 2, at: [3, 3] },
    { id: 'fanshq', name: 'StrictlyFans House', what: 'The head office of the most subscribed page in the galaxy.', todo: 'Meet the people who have to write the comments.', gain: 'A discount, possibly', risk: 1, at: [5, 5] },
  ],
};
export default ward;
