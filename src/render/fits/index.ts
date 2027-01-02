import type { Fit } from '../../universe/streetplan';
import type { CitySigns } from '../citysigns';
import type { Draw } from '../citystreet';

/**
 * How to draw the things only some streets have: `x:` kinds, put there by universe/enclave and universe/civic.
 * Each file here is a table of them, by name without the `x:`. The frame is set already: x along, y up, z to the front, nothing at the feet.
 */
export type Drawer = (d: Draw, f: Fit, S: CitySigns) => void;
/** Filled by the files that draw them. */
export const FITS: Record<string, Drawer> = {};
export const fits = (t: Record<string, Drawer>) => { Object.assign(FITS, t); };
