import type { PlotForm, WardDef } from '../kit';
import { hiveForm } from '../stacks/hive';
import { reserveForm } from '../stacks/reserve';
import { wayForm } from '../stacks/way';

/** A block's own grid is left-handed and the patch a `Place` is built on is not: everything of ours is written in the patch's metres, and turned over here. */
const over = (f: PlotForm): PlotForm => (o, rng, T) => { const n = o.vols.length; f(o, rng, T); for (const v of o.vols.slice(n)) v.z = -v.z; };
const ward: WardDef = {
  id: 'stacks', name: 'The Stacks', about: 'Nine hundred million people in a space for ninety. This is what he means by crowded.', grip: 58,
  look: { temper: 'works', lively: 0.95, neon: [[1, 0.45, 0.14], [0.2, 0.85, 0.8], [1, 0.25, 0.3], [0.95, 0.8, 0.3]], cloth: [[0.62, 0.12, 0.09], [0.12, 0.3, 0.46], [0.7, 0.46, 0.1], [0.2, 0.4, 0.22]] },
  plots: [
    { id: 'hive', name: 'Stack Forty', what: 'A town on its end: one street, a mile long, wound eight times round a mountain of homes, with a school on floor 31 and a football pitch on floor 60.', todo: 'Climb it: on foot, by lift, by rope or by jetpack. Knock on doors. Mend the lift, get water to floor 80, race to the bell.', gain: 'Work, soup, and a bed in a drawer', risk: 1, at: [3, 3], radius: 84, reach: 1500, form: over(hiveForm) },
    { id: 'reserve', door: [7, 89, 0, 0], name: 'Belvedere', what: 'Twelve fine white towers behind a wall, a gate and a guard. Reserved.', todo: 'Find out for whom. Get past the gate, over the wall, or up from below.', gain: 'Something the Paramount would rather nobody counted', risk: 2, at: [4, 2], radius: 84, reach: 1500, form: over(reserveForm) },
    { id: 'undercity', door: [5, 30, 0, 0], name: 'The Way Down', what: 'The top of an old clock tower, sticking out of the pavement. Under it is the city that this city was built on.', todo: 'Go in by the clock face. See who never came up.', gain: 'What was buried, and who by', risk: 2, at: [5, 5], radius: 70, form: over(wayForm) },
  ],
  deeds: [
    { key: 'stacks.water', side: 'rising', plot: 'hive', sway: -9, name: 'Get water to floor 80', todo: 'In Stack Forty, break the seals on the three red stopcocks of the blue pipe before the pressure drops: floors 8, 38 and 68.' },
    { key: 'stacks.gates', side: 'rising', plot: 'reserve', sway: -20, name: 'Open the gates of Belvedere', todo: 'Get into the white towers behind the wall and pull the lever in the porter’s office.' },
    { key: 'stacks.wall', side: 'rising', plot: 'undercity', sway: -12, name: 'Take down the wall on Candle Street', todo: 'Go down by the clock tower and find the new wall at the end of the old street.' },
    { key: 'stacks.census', side: 'regime', plot: 'hive', sway: 10, name: 'Count the surplus', todo: 'See Warden Pym at the foot of Stack Forty, and count who lives behind three doors.' },
  ],
};
export default ward;
