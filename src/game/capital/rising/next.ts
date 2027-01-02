import { WARDS, type WardId } from '../../../universe/capital';
import { GATES, SOAP, moonsOut } from '../../../universe/capital/rising/tale';
import type { Ctx } from '../../field';
import type { Reign } from '../reign';
import { cityOf, nextFor, taleOf } from './save';

/** The one next thing, in the shape that whoever makes a list of them wants: nothing in here draws. Where it is one of our own corners, the nearest plot there is. */
const first = (w: WardId) => WARDS[w].plots[0]?.id, NEAR = { air: 'voice', van: 'garrison', train: 'launch', screen: 'palace' } as const;
export default { id: 'rising', name: 'Getting him out', next: (c: Ctx, _R: Reign) => { const n = nextFor(c); if (!n) return null; const a = n.at, plot = !a ? undefined : 'plot' in a ? a.plot : 'scene' in a ? first(NEAR[a.scene]) : 'chalk' in a ? first(a.chalk) : 'gate' in a ? first(GATES[a.gate]!.ward) : 'soap' in a ? first(SOAP[a.soap]!.ward) : undefined; return { title: n.title, todo: n.step, plot, moon: a && 'moon' in a ? a.moon : undefined, key: n.key, far: taleOf(c).ch >= 4 && moonsOut(cityOf(c)) > 0 }; } };
