import type { WardDef } from '../kit';
import { FORMS } from '../exchange/forms';

const ward: WardDef = {
  id: 'exchange', name: 'The Exchange', about: 'Banks, brokers and glass towers. Thousands of people at nine, and nobody at all at midnight.', grip: 80,
  look: { temper: 'grand', lively: 0.75, green: 0.3, hands: ['clean', 'crystal', 'clean'], walls: [[0.16, 0.21, 0.23], [0.3, 0.34, 0.36], [0.1, 0.13, 0.17], [0.42, 0.4, 0.35], [0.2, 0.15, 0.1]], neon: [[1, 0.6, 0.2], [0.35, 0.9, 0.7], [0.5, 0.8, 1]] },
  plots: [
    { id: 'floor', door: [0, 64, 0, 40], name: 'The Trading Floor', what: 'Where the whole planet is bought and sold every minute.', todo: 'Buy and sell shares at a broker’s desk, or work in the pits for a day as a trader or a runner.', gain: 'Money, or less of it', risk: 0, at: [3, 3], ...FORMS.floor },
    { id: 'vault', door: [0, 68, 0, 46], name: 'The Ruler’s Bank', what: 'The bank that holds the Paramount’s own money.', todo: 'Open an account, rent a box, take a loan, or find a way to the Paramount’s own ledger.', gain: 'Interest, or the truth', risk: 1, at: [5, 5], radius: 84, ...FORMS.vault },
    { id: 'lobby', name: 'The Long Drop', what: 'A bar on a terrace a hundred and seventy metres up, where the partners drink.', todo: 'Take the lift, look at the city, and listen to people who have had two.', gain: 'Tips that may be true', risk: 0, at: [3, 5], ...FORMS.lobby },
    { id: 'weights', door: [0, 58, 0, 31], name: 'The Bureau of Weights and Measures', what: 'A pair of scales the size of a street, with clerks in both pans. They decide how long everything is.', todo: 'Be weighed and measured, and meet the auditor who looks after the long column.', gain: 'A certificate, and sometimes a signature', risk: 0, at: [1, 3], ...FORMS.weights },
    { id: 'lean', name: 'Number One, Straight Street', what: 'The newest tower in the ward. It is not finished, and it leans.', todo: 'Go up in the hoist, and decide what is to be said about it.', gain: 'A fee, or a good laugh', risk: 1, at: [5, 2], ...FORMS.lean },
  ],
  deeds: [
    { key: 'exchange.ledger', side: 'rising', name: 'Put the Paramount’s ledger on the big boards', todo: 'Copy the settler ledger in the vault of the Ruler’s Bank, then take it to the board room at the Trading Floor.', plot: 'vault', sway: -22 },
    { key: 'exchange.run', side: 'rising', name: 'Start a run on Strutt & Slat', todo: 'Stand in the Blinds pit at the Trading Floor and sell until the Ministry’s buyer runs out of money.', plot: 'floor', sway: -14 },
    { key: 'exchange.plumb', side: 'rising', name: 'Hang a plumb line on Number One', todo: 'Ride the hoist up Number One, Straight Street, walk out along the jib and let the line down the front.', plot: 'lean', sway: -9 },
    { key: 'exchange.hush', side: 'regime', name: 'Hand in whoever has been reading the ledger', todo: 'Copy the settler ledger in the vault of the Ruler’s Bank, then give it to the Ministry’s man there and not to the public.', plot: 'vault', sway: 12 },
    { key: 'exchange.prop', side: 'regime', name: 'Hold up the price of blinds', todo: 'Stand in the Blinds pit at the Trading Floor for the Ministry and buy whatever is thrown at you.', plot: 'floor', sway: 8 },
  ],
};
export default ward;
