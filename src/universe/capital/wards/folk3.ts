import { hex } from '../../../core/math';
import { namingworks, sanctuary, slowmoot } from '../folk/forms';
import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'folk3', name: 'The Quiet Quarters', about: 'The Thessil and the Unowned, who were counted last, and have noticed.', grip: 48,
  look: { temper: 'garden', lively: 0.7, green: 0.85, walls: ['#8a6f4a', '#c8ccd0', '#5a6a40', '#3a5a7a'].map(hex), cloth: ['#5a7a2f', '#e07020', '#c9a04a', '#2060a0'].map(hex), neon: ['#c8ff8a', '#40e0ff', '#ff9030'].map(hex) },
  folk: [{ people: 'thessil', name: 'Thessil Garden', at: [2, 2], r: 2 }, { people: 'unowned', name: 'The Unowned', at: [6, 3], r: 2 }],
  plots: [
    { id: 'sanctuary', name: 'The Listening House', what: 'Where people go who have nowhere else, and are not asked why.', todo: 'Help with supper, hide a family when the search comes, and find a grandfather who was invited to settle.', gain: 'People who will not forget it', risk: 1, at: [4, 4], radius: 84, form: sanctuary },
    { id: 'slowmoot', name: 'The Slow Moot', what: 'The Thessil parliament. It has been debating one motion for forty years, and today somebody may say something.', todo: 'Hear the elders, change a mind or two, climb the oldest tree, and sleep under it.', gain: 'A vote, a seed, and a very good rest', risk: 0, at: [2, 3], radius: 84, form: slowmoot },
    { id: 'namingworks', name: 'The Naming Works', what: 'Where machines who have walked out come to have a number taken off and a name put on.', todo: 'Take off a number, help somebody choose a name, and read the wall of everybody who has.', gain: 'Somebody in this city who is called what you called them', risk: 1, at: [6, 4], radius: 84, form: namingworks },
  ],
  deeds: [
    { key: 'folk3.hide', side: 'rising', plot: 'sanctuary', sway: -12, name: 'Hide a family', todo: 'Talk to the keeper of the Listening House, and put everybody where they will not be found before the search reaches them.' },
    { key: 'folk3.grandfather', side: 'rising', plot: 'sanctuary', sway: -12, name: 'Find the grandfather', todo: 'Ask at the Listening House about the man who was invited to settle, then follow where his papers went.' },
    { key: 'folk3.moot', side: 'rising', plot: 'slowmoot', sway: -14, name: 'Bring the motion to a vote', todo: 'Talk to the elders of the Slow Moot and find the reason that each of them is still waiting for.' },
    { key: 'folk3.names', side: 'rising', plot: 'namingworks', sway: -10, name: 'Take off the numbers', todo: 'Go into the Naming Works and strike off the serial numbers before the owners’ agent comes back.' },
    { key: 'folk3.list', side: 'regime', plot: 'slowmoot', sway: 9, name: 'Hand in the list of names', todo: 'Talk to the quiet man on the bench by the Slow Moot, and tell him who spoke.' },
  ],
};
export default ward;
