import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'heights', name: 'The Heights', about: 'Gardens in the sky, good hotels, and the people who can afford the view.', grip: 75,
  look: { temper: 'garden', lively: 0.5, green: 1 },
  plots: [
    { id: 'hotel', name: 'The Upright', what: 'The best hotel on the planet. Nobody in it slouches.', todo: 'Take a room, eat well, and see who is at the bar.', gain: 'A good night, and better gossip', risk: 0, at: [3, 3] },
    { id: 'terraces', name: 'Hanging Terraces', what: 'Flats with a garden each, half a mile up.', todo: 'Look round one. Buy one. Live there.', gain: 'A home in the sky', risk: 0, at: [5, 5] },
  ],
};
export default ward;
