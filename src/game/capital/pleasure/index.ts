import type { WardKit } from '../kit';
import { Fair } from './fair';

/** The Permitted Gardens. */
const kit: WardKit = { plots: { fair: (s, b, c) => new Fair(s, b, c) } };
export default kit;
