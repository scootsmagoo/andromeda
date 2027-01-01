import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'oldtown', name: 'Old Crook Street', about: 'What was here before the rulers came. The last streets with a bend in them.', grip: 45,
  look: { temper: 'old', lively: 0.7 },
  plots: [
    { id: 'teahouse', name: 'The Bent Spoon', what: 'A tea house in the last crooked lane of the planet.', todo: 'Have tea. Listen. Mention that you dislike straight lines.', gain: 'Friends, of a certain kind', risk: 0, at: [3, 4] },
    { id: 'archive', name: 'The Hall of Records', what: 'Everything the Dominion would rather nobody remembered, filed.', todo: 'Read, search, and borrow without asking.', gain: 'What he was before he was Paramount', risk: 1, at: [5, 2] },
  ],
};
export default ward;
