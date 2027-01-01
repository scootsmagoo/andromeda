import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'palace', name: 'The Straight Mile', about: 'The Paramount’s palace, the ministries, and the widest street there is.', grip: 100,
  look: { temper: 'grand', lively: 0.45 },
  plots: [
    { id: 'throne', name: 'The Plumb Line', what: 'The Paramount’s palace: the tallest and straightest thing ever built.', todo: 'Take the tour. Ask for an audience. Find another way up.', gain: 'The end of it, one way or the other', risk: 3, at: 'mark', radius: 95, reach: 6000 },
    { id: 'ministry', name: 'The Ministry of Angles', what: 'Where permits come from, and go to.', todo: 'Get something stamped.', gain: 'Papers that open doors', risk: 1, at: [5, 5] },
  ],
  deeds: [
    { key: 'palace.silk', side: 'rising', name: 'Cut one of his banners down', todo: 'Find the rope at the foot of a long banner, on any street of the ward, and cut it.', plot: 'ministry', sway: -7 },
    { key: 'palace.channel', side: 'rising', name: 'Change what a public screen shows', todo: 'Open the cabinet under a public screen when no officer is near, and pick another reel.', plot: 'ministry', sway: -9 },
    { key: 'palace.horn', side: 'rising', name: 'Put music on the loudspeakers', todo: 'Go round behind a loudspeaker post and tip its horns to the sky.', plot: 'ministry', sway: -7 },
    { key: 'palace.hang', side: 'regime', name: 'Hang a banner for the Office of Hangings', todo: 'Find a bare pole or a crooked banner, and put it straight.', plot: 'ministry', sway: 5 },
  ],
};
export default ward;
