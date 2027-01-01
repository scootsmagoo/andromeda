import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'stacks', name: 'The Stacks', about: 'Nine hundred million people in a space for ninety. This is what he means by crowded.', grip: 58,
  look: { temper: 'works', lively: 0.95 },
  plots: [
    { id: 'hive', name: 'Stack Forty', what: 'A town on its end: homes, schools, farms and four football pitches, one on top of the other.', todo: 'Climb it. Meet the people who live in the cupboards.', gain: 'Work, and a bed in a drawer', risk: 1, at: [3, 3] },
    { id: 'undercity', name: 'The Way Down', what: 'Under the Stacks is the city that the city was built on.', todo: 'Go down and see who never came up.', gain: 'What was buried, and who by', risk: 2, at: [5, 5] },
  ],
};
export default ward;
