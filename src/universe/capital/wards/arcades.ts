import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'arcades', name: 'The Arcades', about: 'Eleven thousand shops under one glass roof, near enough.', grip: 65,
  look: { temper: 'market', lively: 1 },
  plots: [
    { id: 'galleria', name: 'The Great Galleria', what: 'Shops of every sort, each with somebody behind the counter who knows what they are selling.', todo: 'Buy clothes, arms, food, furniture, pets and things you did not know you wanted.', gain: 'Anything you can carry', risk: 0, at: [3, 3] },
    { id: 'bazaar', name: 'Umbrella Market', what: 'The market for everything the Galleria will not sell.', todo: 'Haggle.', gain: 'Bargains', risk: 0, at: [5, 5] },
  ],
};
export default ward;
