import type { InsideTable } from './index';
import { granaryGreat } from './two-granary';
import { pilgrimGreat } from './two-pilgrim';
import { pleasureGreat } from './two-pleasure';
import { signalGreat } from './two-signal';
import { spaGreat } from './two-spa';

/** Insides of: granary, spa, pleasure, signal, pilgrim, university. */
export const INSIDE_TWO: InsideTable = {
  granary: { great: granaryGreat },
  pilgrim: { great: pilgrimGreat },
  pleasure: { great: pleasureGreat },
  signal: { great: signalGreat },
  spa: { great: spaGreat },
};
