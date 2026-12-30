import type { InsideTable } from './index';
import { GreatEye } from './one-eye';
import { Foundry } from './one-forge';
import { Exchange } from './one-harbour';

/** Insides of: harbour, bazaar, forge, breakers, court, observatory. */
export const INSIDE_ONE: InsideTable = {
  harbour: { great: (c, of) => new Exchange(c, of) },
  observatory: { great: (c, of) => new GreatEye(c, of) },
  forge: { great: (c, of) => new Foundry(c, of) },
};
