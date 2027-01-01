import { formOf, type FormId } from '../../../universe/outland';
import type { SteadMaker } from '../kit';
import { Outland, type Form } from './place';
import { BASALT, CHAINS } from './fire';
import { GLACIER, RIBS } from './ice';
import { CAMP, CLIFF } from './sand';
import { CANOPY, SILK } from './toxic';
import { WELLS } from './wells';

const FORM: Record<FormId, Form> = { wells: WELLS, camp: CAMP, cliff: CLIFF, glacier: GLACIER, ribs: RIBS, canopy: CANOPY, silk: SILK, chains: CHAINS, basalt: BASALT };
/** People living on desert, ice, toxic and molten worlds, each in one of the ways there are of doing it. */
const make: SteadMaker = (s, b, c) => new Outland(s, b, c, FORM[formOf(b.def.type, b.def.seed, s.nth)]);
export default make;
