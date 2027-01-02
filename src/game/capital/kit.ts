import type { PlanetBody } from '../../render/planet';
import type { PlotAt, WardId } from '../../universe/capital';
import type { YardWish } from '../../universe/capital/yards/plan';
import type { Ctx, Place } from '../field';
import { SteadPlace, type Stead, type WorldLayer } from '../steads/kit';
import { Reign, reignOf } from './reign';

/**
 * What everybody who builds in the Metropole goes by. A ward is a folder here named after it (universe/capital/kit.ts, WardId), whose index.ts
 * default-exports `{ plots, layer }`: a maker for each plot by its id, and, if the ward has a life of its own in the streets as well, a layer
 * that is there on Venar Prime all the time and does its work only near its ward. Fetched when somebody lands on the planet.
 */
export type PlotStead = Stead & { plot: PlotAt };
export type PlotMaker = (s: PlotStead, b: PlanetBody, c: Ctx) => Place;
export interface WardKit { plots?: Record<string, PlotMaker>; layer?: WorldLayer['make'] }

/** A plot in the open: everything a stead has (steads/kit.ts, places/open.ts), its ward, and who holds it. Patch metres are its block's: +X is the block's own, +Z is the block's turned about (a vol at z is at -z here), and the ground is y 0. */
export abstract class PlotPlace extends SteadPlace {
  declare readonly stead: PlotStead; readonly ward: WardId; readonly reign: Reign;
  constructor(s: PlotStead, body: PlanetBody, c: Ctx) { super(s, body, c); this.ward = s.plot.ward; this.reign = reignOf(c); }
  /** The ground round what is built here fills up by itself, in the ward's manner, between whatever this has put there (capital/yards.ts). Say what to keep clear (`keep`, `lanes`: for what moves, and where somebody has to stand), or `{ off: true }`. Read once, when the place is ready. */ grounds?: YardWish;
  get grip() { return this.reign.grip(this.ward); }
  /** Whether his flags fly here. */ get his() { return this.reign.flies(this.ward); }
}
export type { Ctx, Place, WardId };
