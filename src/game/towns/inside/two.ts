import type { InsideTable } from './index';
import { granaryGreat } from './two-granary';
import { pilgrimGreat } from './two-pilgrim';
import { pleasureGreat } from './two-pleasure';
import { pilgrimLesser, spaLesser } from './two-rests';
import { pleasureLesser, universityLesser } from './two-rooms';
import { signalGreat } from './two-signal';
import { spaGreat } from './two-spa';
import { universityGreat } from './two-university';
import { granaryLesser, signalLesser } from './two-vaults';

/** Insides of: granary, spa, pleasure, signal, pilgrim, university. */
export const INSIDE_TWO: InsideTable = {
  granary: { great: granaryGreat, lesser: granaryLesser },
  pilgrim: { great: pilgrimGreat, lesser: pilgrimLesser },
  pleasure: { great: pleasureGreat, lesser: pleasureLesser },
  signal: { great: signalGreat, lesser: signalLesser },
  university: { great: universityGreat, lesser: universityLesser },
  spa: { great: spaGreat, lesser: spaLesser },
};
