import type { WardKit } from '../kit';
import { Arena } from './arena';
import { Fair } from './fair';

/** The Permitted Gardens. */
const kit: WardKit = { plots: { arena: (s, b, c) => new Arena(s, b, c), fair: (s, b, c) => new Fair(s, b, c) } };
export default kit;
