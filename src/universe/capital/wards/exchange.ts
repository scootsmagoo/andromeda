import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'exchange', name: 'The Exchange', about: 'Banks, brokers and towers with nobody’s name on them.', grip: 80,
  look: { temper: 'grand', lively: 0.75 },
  plots: [
    { id: 'floor', name: 'The Trading Floor', what: 'Where the whole planet is bought and sold every minute.', todo: 'Buy and sell shares, and hear what is about to happen.', gain: 'Money, or less of it', risk: 0, at: [3, 3] },
    { id: 'vault', name: 'The Ruler’s Bank', what: 'The bank that holds the Paramount’s own money.', todo: 'Open an account, take a loan, or look at the vault door.', gain: 'Interest', risk: 1, at: [5, 5] },
  ],
};
export default ward;
