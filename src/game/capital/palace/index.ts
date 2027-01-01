import type { WardKit } from '../kit';
import { Avenue, Court, Ministry, Nought } from './mile';
import { Throne } from './throne';
import { Bureau } from '../regime/bureau';

/** The Straight Mile: six plots on one line, with him at the end of it. */
const kit: WardKit = { plots: {
  throne: (s, b, c) => new Throne(s, b, c), court: (s, b, c) => new Court(s, b, c), mile: (s, b, c) => new Avenue(s, b, c, 'mile'), ministry: (s, b, c) => new Ministry(s, b, c), gallery: (s, b, c) => new Avenue(s, b, c, 'gallery'), nought: (s, b, c) => new Nought(s, b, c),
  bureau: (s, b, c) => new Bureau(s, b, c),
} };
export default kit;
