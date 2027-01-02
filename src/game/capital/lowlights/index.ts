import type { WardKit } from '../kit';
import { LowPlace } from './place';
import { SPECS } from './specs';
import street from './street';

/** The Low Lights: five plots, seven rooms behind them, and the streets in between. */
const kit: WardKit = { plots: Object.fromEntries(Object.entries(SPECS).map(([id, spec]) => [id, (s, b, c) => new LowPlace(s, b, c, spec)])), layer: street.make };
export default kit;
