import type { SteadMaker } from '../kit';
import { MoonBase } from './base';
/** Bases at work on worlds without weather. */
export default ((s, b, c) => new MoonBase(s, b, c)) satisfies SteadMaker;
