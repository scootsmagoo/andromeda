import type { WardDef } from '../kit';
import { bureau } from '../regime/forms';
import { court, gallery, mile, ministry, nought, throne } from '../palace/forms';

const ward: WardDef = {
  id: 'palace', name: 'The Straight Mile', about: 'The Paramount’s palace, the ministries, and the widest street there is.', grip: 100,
  look: { temper: 'grand', lively: 0.45, lid: 520, neon: [[1, 0.72, 0.4], [1, 0.3, 0.2], [0.95, 0.86, 0.7]] },
  plots: [
    { id: 'throne', door: [20, -80, 0, -41], name: 'The Plumb Line', what: 'The Paramount’s palace: two kilometres of stone with a weight hanging in the middle of it.', todo: 'Take the tour. Ask for an audience. Find another way up.', gain: 'The end of it, one way or the other', risk: 3, at: 'mark', radius: 95, reach: 6000, form: throne },
    { id: 'court', door: [-14, -72, 0, 85], name: 'The Court of Attention', what: 'The square under the Paramount’s balcony, where the guard changes every other hour.', todo: 'Watch the guard change, or fall in with it. Hear him speak.', gain: 'A uniform, and a place near the front', risk: 1, at: [4, 3], force: true, reach: 900, form: court },
    { id: 'mile', door: [0, -80, 0, 85], name: 'The Long Water', what: 'The pools of the Straight Mile, and a line of light that runs the whole length of it.', todo: 'Walk it. Keep off the line.', gain: 'The best view of the palace there is', risk: 0, at: [4, 4], force: true, form: mile },
    { id: 'ministry', door: [10, -18, 32, 0], name: 'The Ministry of Angles', what: 'Where permits come from, and go to.', todo: 'Get something stamped.', gain: 'Papers that open doors', risk: 1, at: [4, 5], force: true, form: ministry },
    { id: 'gallery', door: [0, -80, 0, 85], name: 'The Long Gallery', what: 'Both sides of the Mile, given over to people who stood up straight.', todo: 'Read what they did.', gain: 'A word with somebody whose uncle is up there', risk: 0, at: [4, 6], force: true, form: gallery },
    { id: 'nought', door: [0, -76, 0, -34], name: 'Nought', what: 'The stone the whole planet is measured from.', todo: 'Start here, and walk towards him.', gain: 'Somebody to show you the way', risk: 0, at: [4, 7], force: true, form: nought },
    { id: 'bureau', door: [0, -84, 0, 0], name: 'The Bureau of Room', what: 'A hundred and fifty metres of chest of drawers, where the Paramount’s people look for somewhere to put everybody.', todo: 'Ask Captain Amberley at the front desk for work, or for a coat. The map table is at the back.', gain: 'Very good pay, a uniform, a flat and a car', risk: 1, at: [3, 5], force: true, reach: 1100, form: bureau },
  ],
  deeds: [
    { key: 'palace.wedge', side: 'rising', name: 'Let the tower lean', todo: 'Get under the Plumb Line, by the kitchens, and find what has been holding it straight.', plot: 'throne', sway: -22 },
    { key: 'palace.understudy', side: 'rising', name: 'Give the stand-in a line of his own', todo: 'Somebody who is not the Paramount waits below the palace to go out on the balcony. Talk to him.', plot: 'throne', sway: -16 },
    { key: 'palace.guard', side: 'regime', name: 'Fall in with the guard', todo: 'Ask the sergeant in the Court of Attention for a place in the changing of the guard, and keep in step.', plot: 'court', sway: 8 },
    { key: 'palace.silk', side: 'rising', name: 'Cut one of his banners down', todo: 'Find the rope at the foot of a long banner, on any street of the ward, and cut it.', plot: 'ministry', sway: -7 },
    { key: 'palace.channel', side: 'rising', name: 'Change what a public screen shows', todo: 'Open the cabinet under a public screen when no officer is near, and pick another reel.', plot: 'ministry', sway: -9 },
    { key: 'palace.horn', side: 'rising', name: 'Put music on the loudspeakers', todo: 'Go round behind a loudspeaker post and tip its horns to the sky.', plot: 'ministry', sway: -7 },
    { key: 'palace.hang', side: 'regime', name: 'Hang a banner for the Office of Hangings', todo: 'Find a bare pole or a crooked banner, and put it straight.', plot: 'ministry', sway: 5 },
    { key: 'palace.notices', side: 'regime', name: 'Hand out three notices', todo: 'Take the notices from Captain Amberley at the Bureau of Room, and bring each to its door. What you do at the door is up to you.', plot: 'bureau', sway: 8 },
    { key: 'palace.escort', side: 'regime', name: 'Escort a settler fleet', todo: 'Ask at the front desk of the Bureau of Room, go up to the ships over Venar Prime, and keep them whole until they have left.', plot: 'bureau', sway: 8 },
    { key: 'palace.parade', side: 'regime', name: 'March at the head of a parade', todo: 'Ask at the front desk of the Bureau of Room, then walk in front of the company down the Straight Mile, not too fast and not too slowly.', plot: 'bureau', sway: 8 },
    { key: 'palace.spy', side: 'regime', name: 'Find the spy in the Bureau', todo: 'Ask at the front desk of the Bureau of Room. Somebody copies its lists at night. Talk to the four who could, look at their desks, and name one.', plot: 'bureau', sway: 8 },
    { key: 'palace.drawer', side: 'rising', name: 'Take a family off the list', todo: 'Go into the back office of the Bureau of Room while nobody looks up, open the drawer marked Tomorrow, and take a card out.', plot: 'bureau', sway: -12 },
  ],
};
export default ward;
