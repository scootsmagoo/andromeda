import { DRESS, type Dress } from '../../universe/civic/lay';
import type { Draw } from '../citystreet';

/** The colours a public building is put up in here. */
export const dressOf = (d: Draw): Dress => DRESS[d.style];
