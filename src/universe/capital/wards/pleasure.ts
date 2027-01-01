import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'pleasure', name: 'The Permitted Gardens', about: 'Rides, an arena, a zoo and a lake with an island on it. Fun is from nine until five.', grip: 62,
  look: { temper: 'garden', purpose: 'pleasure', lively: 1, green: 1 },
  plots: [
    { id: 'fair', name: 'Joy by Numbers', what: 'A funfair the size of a town. Each ride has a minimum smile.', todo: 'Ride everything.', gain: 'Prizes, and your breath back', risk: 0, at: [3, 3] },
    { id: 'arena', name: 'The Level Field', what: 'Ninety thousand seats and one sport, which he invented.', todo: 'Watch, play, or be the ball.', gain: 'Glory', risk: 1, at: [5, 5] },
  ],
};
export default ward;
