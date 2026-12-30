import type { InsideTable } from './index';
import { Arcade } from './one-bazaar';
import { Yard } from './one-breakers';
import { House } from './one-court';
import { GreatEye } from './one-eye';
import { Foundry } from './one-forge';
import { Exchange } from './one-harbour';

/** Insides of: harbour, bazaar, forge, breakers, court, observatory. */
export const INSIDE_ONE: InsideTable = {
  harbour: { great: (c, of) => new Exchange(c, of) },
  bazaar: { great: (c, of) => new Arcade(c, of) },
  breakers: { great: (c, of) => new Yard(c, of) },
  court: { great: (c, of) => new House(c, of) },
  observatory: { great: (c, of) => new GreatEye(c, of) },
  forge: { great: (c, of) => new Foundry(c, of) },
};
