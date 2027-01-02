import type { WardDef } from '../kit';
import { FORMS } from '../heights/forms';

const ward: WardDef = {
  id: 'heights', name: 'The Heights', about: 'Gardens in the sky, good hotels, and the people who can afford the view.', grip: 75,
  look: { temper: 'garden', lively: 0.5, green: 1, lid: 120, hands: ['clean', 'clean', 'crystal'], walls: [[0.62, 0.56, 0.46], [0.5, 0.32, 0.25], [0.66, 0.63, 0.57], [0.36, 0.42, 0.36], [0.58, 0.48, 0.34]], neon: [[1, 0.72, 0.4], [1, 0.5, 0.45], [0.6, 0.9, 0.8]] },
  plots: [
    { id: 'hotel', name: 'The Upright', what: 'The best hotel on the planet: two towers, and a ballroom under glass between them. Nobody in it slouches.', todo: 'Take a room with a view, eat on the roof, swim over the street, and go to the party that is held every evening at seven.', gain: 'A good night, and better gossip', risk: 0, at: [3, 3], force: true, radius: 84, ...FORMS.hotel },
    { id: 'terraces', name: 'Hanging Terraces', what: 'Flats with a garden each, on the branches of one tower.', todo: 'Take the lift up, dive into a pool from the garden above it, and ask about the penthouse. Home agents here sell flats all over the city.', gain: 'A home in the sky', risk: 0, at: [5, 5], force: true, radius: 84, ...FORMS.terraces },
    { id: 'stalks', door: [-14, 70, 0, 0], name: 'The Stalks', what: 'A private club and a collector’s house on stems a hundred and sixty metres high, with glass bridges between them.', todo: 'Get past the porter, play cards, settle a quarrel of manners, or go over the roofs at night for what the collector keeps.', gain: 'Money, a membership, or a very large stone', risk: 1, at: [5, 2], force: true, radius: 84, ...FORMS.stalks },
    { id: 'organ', name: 'The Great Organ', what: 'A concert house. The pipes behind it are a hundred and ninety metres tall, and they are all in use.', todo: 'Hear a concert, conduct one, or change what is on the music stands.', gain: 'Applause, one way or the other', risk: 0, at: [2, 5], force: true, radius: 84, ...FORMS.organ },
  ],
  deeds: [
    { key: 'heights.gardener', side: 'rising', name: 'Find out where Ambrose Tell went', todo: 'A widow in the garden at the Hanging Terraces has lost her gardener. Ask the staff of the Heights, then tell her', plot: 'terraces', sway: -16 },
    { key: 'heights.strike', side: 'rising', name: 'Help the servants stop work', todo: 'Talk to the lift attendant in the lobby of the Upright, bring the four others round, and ring the staff bell', plot: 'hotel', sway: -18 },
    { key: 'heights.stone', side: 'rising', name: 'Let everybody see the Paramount’s diamond break', todo: 'Take the Meridian Stone from the collector’s house at the Stalks and drop it on the ballroom floor of the Upright', plot: 'stalks', sway: -14 },
    { key: 'heights.score', side: 'rising', name: 'Change the music', todo: 'Swap the scores in the copyist’s cupboard at the Great Organ, then conduct what is on the stands', plot: 'organ', sway: -12 },
    { key: 'heights.evening', side: 'regime', name: 'Save the Paramount’s evening', todo: 'Ask the manager of the Upright, in the lobby. Dinner for two hundred is about to go wrong', plot: 'hotel', sway: 9 },
    { key: 'heights.anthem', side: 'regime', name: 'Conduct the anthem without a mistake', todo: 'Take the conductor’s place at the Great Organ with the scores as they are', plot: 'organ', sway: 7 },
  ],
};
export default ward;
