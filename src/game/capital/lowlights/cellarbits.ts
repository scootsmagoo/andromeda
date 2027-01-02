import type { HallDeck } from '../../../render/inside-two-deck';
import { K } from '../../../render/stationkit';
/** A barrel against a wall, with a tap in every other one. */
export function barrelish(d: HallDeck, x: number, z: number, i: number) { const k = d.k, s = 0.9 + 0.1 * Math.sin(i * 5.1); k.at(x, 0, z, () => { k.mat([0.17, 0.09, 0.045], K.leaf).lathe([[0.34, 0], [0.42, 0.28], [0.44, 0.5], [0.42, 0.74], [0.34, 1.02], [0, 1.02]], 16); k.mat([0.13, 0.12, 0.12]); for (const y of [0.2, 0.8]) k.lathe([[0.42, y - 0.03], [0.43, y + 0.03]], 16); if (i % 2) k.mat([0.5, 0.33, 0.1]).rod([0, 0.3, 0.42], [0, 0.3, 0.56], 0.02, 6); }, i, 0, 0, s); d.solid({ x, z, hx: 0.42, hz: 0.42, r: 0.42, b: 0, t: 1 }); }
