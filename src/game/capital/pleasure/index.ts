import type { WardKit } from '../kit';
import { Arena } from './arena';
import { Fair } from './fair';
import { Glass } from './glass';
import { Lake } from './lake';
import { Crooked } from './layer';
import { Row } from './row';
import { Zoo } from './zoo';

/** The Permitted Gardens. */
const kit: WardKit = { layer: (b, c) => new Crooked(b, c), plots: { arena: (s, b, c) => new Arena(s, b, c), fair: (s, b, c) => new Fair(s, b, c), glasshouse: (s, b, c) => new Glass(s, b, c), lake: (s, b, c) => new Lake(s, b, c), backrow: (s, b, c) => new Row(s, b, c), menagerie: (s, b, c) => new Zoo(s, b, c) } };
export default kit;
