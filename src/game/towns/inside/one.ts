import type { InsideTable } from './index';
import { Arcade } from './one-bazaar';
import { Yard } from './one-breakers';
import { House } from './one-court';
import { GreatEye } from './one-eye';
import { Foundry } from './one-forge';
import { Exchange } from './one-harbour';
import { Caravan, PatternShop, Shed } from './one-small';
import { Museum, Protocol, Salvage } from './one-small2';

/** Insides of: harbour, bazaar, forge, breakers, court, observatory. */
export const INSIDE_ONE: InsideTable = {
  harbour: { great: (c, of) => new Exchange(c, of), lesser: (c, of) => new Shed(c, of) },
  bazaar: { great: (c, of) => new Arcade(c, of), lesser: (c, of) => new Caravan(c, of) },
  breakers: { great: (c, of) => new Yard(c, of), lesser: (c, of) => new Salvage(c, of) },
  court: { great: (c, of) => new House(c, of), lesser: (c, of) => new Protocol(c, of) },
  observatory: { great: (c, of) => new GreatEye(c, of), lesser: (c, of) => new Museum(c, of) },
  forge: { great: (c, of) => new Foundry(c, of), lesser: (c, of) => new PatternShop(c, of) },
};
