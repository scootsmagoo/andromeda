import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'palace', name: 'The Straight Mile', about: 'The Paramount’s palace, the ministries, and the widest street there is.', grip: 100,
  look: { temper: 'grand', lively: 0.45 },
  plots: [
    { id: 'throne', name: 'The Plumb Line', what: 'The Paramount’s palace: the tallest and straightest thing ever built.', todo: 'Take the tour. Ask for an audience. Find another way up.', gain: 'The end of it, one way or the other', risk: 3, at: 'mark', radius: 95, reach: 6000 },
    { id: 'ministry', name: 'The Ministry of Angles', what: 'Where permits come from, and go to.', todo: 'Get something stamped.', gain: 'Papers that open doors', risk: 1, at: [5, 5] },
  ],
};
export default ward;
