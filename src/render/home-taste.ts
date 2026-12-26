import type { Rgb } from '../core/math';
import { H } from './home-look';
import type { HomeId } from './home-plan';
import type { Build, Paints, Taste } from './prize-build';
import type { Room } from './prize-plan';
import { K, type Livery } from './stationkit';

/** Whose ship it is, in paint. The hull's own colours come indoors, warmed up. */

const HULL: Record<HomeId, Partial<Livery> & Pick<Livery, 'main' | 'trim'>> = {
  wayfarer: { main: [0.56, 0.54, 0.5], trim: [0.72, 0.39, 0.105] }, corsair: { main: [0.25, 0.034, 0.025], trim: [0.6, 0.36, 0.12] }, bulwark: { main: [0.135, 0.16, 0.1], trim: [0.5, 0.13, 0.03] },
  drayhorse: { main: [0.52, 0.27, 0.035], trim: [0.56, 0.53, 0.46] }, palatine: { main: [0.19, 0.215, 0.24], trim: [0.62, 0.38, 0.12] },
};
export const homeLivery = (id: HomeId): Livery => ({ style: 'clean', alt: [0.17, 0.17, 0.17], dark: [0.05, 0.052, 0.058], steel: [0.27, 0.27, 0.27], light: [1, 0.78, 0.52], patch: 0, ...HULL[id] });

const BASE: Paints = { wall: [0.52, 0.43, 0.3], low: [0.27, 0.14, 0.062], floor: [0.26, 0.145, 0.07], ceil: [0.4, 0.34, 0.26], frame: [0.15, 0.085, 0.045], ink: [0.035, 0.032, 0.03], trim: [0.5, 0.28, 0.06], steel: [0.27, 0.25, 0.23], cloth: [0.3, 0.1, 0.045], lamp: [1, 0.79, 0.56], tone: [1, 0.62, 0.28], mixed: 0.2 };
const OWN: Record<HomeId, Partial<Paints>> = {
  wayfarer: {},
  corsair: { wall: [0.4, 0.31, 0.215], low: [0.15, 0.072, 0.038], floor: [0.17, 0.085, 0.042], ceil: [0.27, 0.215, 0.16], frame: [0.095, 0.05, 0.03], trim: [0.5, 0.3, 0.1], cloth: [0.24, 0.032, 0.026], lamp: [1, 0.74, 0.49], mixed: 0.1 },
  bulwark: { wall: [0.36, 0.36, 0.24], low: [0.13, 0.15, 0.09], floor: [0.22, 0.135, 0.075], ceil: [0.29, 0.28, 0.205], frame: [0.085, 0.09, 0.065], trim: [0.4, 0.14, 0.055], cloth: [0.17, 0.16, 0.08], lamp: [1, 0.84, 0.64], tone: [1, 0.66, 0.34] },
  drayhorse: { wall: [0.54, 0.44, 0.27], low: [0.42, 0.21, 0.04], floor: [0.27, 0.15, 0.072], ceil: [0.42, 0.36, 0.27], trim: [0.1, 0.22, 0.2], cloth: [0.07, 0.17, 0.16], lamp: [1, 0.8, 0.56] },
  palatine: { wall: [0.36, 0.35, 0.31], low: [0.05, 0.07, 0.12], floor: [0.19, 0.1, 0.05], ceil: [0.34, 0.31, 0.26], frame: [0.12, 0.075, 0.045], trim: [0.55, 0.34, 0.11], cloth: [0.045, 0.065, 0.15], lamp: [1, 0.81, 0.6] },
};
const LINES: Partial<Record<string, string[]>> = {
  any: ['Mind the plant', 'This panel is load bearing', 'Not a step. All right, once', 'Tap twice, then apologise', 'Fixed it. Mostly', 'Good view from here', 'Hum along', 'You were here'],
  corridor: ['Socks slide best here', 'Home that way. Also that way'], galley: ['The kettle has seniority', 'Soup is a drink', 'Wash your own cup'], bunks: ['Sleep is optional and lovely', 'Shh'], engine: ['If it purrs, leave it', 'Warmest room. Socks welcome', 'Do not feed the reactor'], hold: ['Bend your knees, if fitted', 'Contents: somebody else\'s', 'One more will fit'],
  cockpit: ['Everything out there is yours to look at'], bridge: ['Bring everybody home'], armoury: ['Hopefully not', 'Sign here. And here'], stores: ['You did not see this'], ops: ['Breathe out first', 'Say sorry afterwards'], medbay: ['There, there', 'Biscuits in drawer two'], quarters: ['Feet up'], airlock: ['Keys. Lamp. Trousers?', 'Outside: large'],
};
/** Rooms the grease reaches. */
const rough = (r: Room) => r.kind === 'hold' || r.kind === 'engine' || r.kind === 'airlock';

/** Lamps turned down low: the furniture brings its own. */
function light(b: Build, r: Room): boolean {
  const { k, C, rng } = b, W = r.x1 - r.x0, tall = r.h > 4, z0 = r.z0 + (r.front ? 1.3 : 0), DD = r.z1 - z0, step = tall ? 5 : rough(r) || r.kind === 'corridor' ? 2.7 : 3.1;
  const level = { cockpit: 0.36, bridge: 0.4, bunks: 0.33, quarters: 0.4, galley: 0.46, corridor: 0.56, hold: 0.8, engine: 0.62, airlock: 0.72 }[r.kind as string] ?? 0.55;
  const nx = Math.max(1, Math.round(W / step)), nz = Math.max(1, Math.round(DD / step));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = r.x0 + ((i + 0.5) * W) / nx, z = z0 + ((j + 0.5) * DD) / nz, y = r.y + r.h, c = rng.chance(0.15) ? [1, 0.88, 0.72] as Rgb : C.lamp;
    if (tall) {
      k.mat(C.ink, K.metal).rod([x, y - 0.9, z], [x, y, z], 0.02, 5);
      k.at(x, y - 1.25, z, () => { k.mat(C.trim, K.metal).lathe([[0.44, 0], [0.38, 0.16], [0.14, 0.32], [0.05, 0.36], [0, 0.36]], 18); k.glow(c, 7).at(0, 0.03, 0, () => k.lathe([[0.4, 0.001], [0, 0]], 18)); });
      b.lampAt(x, y - 1.4, z, c, 50 * level, 11.5); b.sparks.push({ p: [x, y - 1.3, z], c, size: 0.9, alarm: false, room: r.i });
    } else {
      // A glass dome in a brass ring.
      k.at(x, y, z, () => { k.mat([0.5, 0.33, 0.12], H.brass).lathe([[0.135, -0.05], [0.15, -0.035], [0.15, 0]], 20); k.glow(c, 3.2 + 2 * level).lathe([[0, -0.11], [0.07, -0.1], [0.115, -0.075], [0.135, -0.045]], 18); });
      b.lampAt(x, y - 0.32, z, c, 21 * level, 5.6);
    }
  }
  return true;
}

export function homeTaste(id: HomeId): Taste {
  const base = { ...BASE, ...OWN[id] }, deck: Partial<Paints> = { floor: [0.115, 0.1, 0.085] };
  const by: Partial<Record<Room['kind'], Partial<Paints>>> = {
    hold: { ...deck, wall: base.wall.map((v) => v * 0.8) as Rgb }, airlock: deck, engine: { ...deck, wall: base.wall.map((v) => v * 0.72) as Rgb, ceil: base.ceil.map((v) => v * 0.6) as Rgb }, armoury: deck, ops: { ...deck, wall: base.wall.map((v) => v * 0.8) as Rgb },
    cockpit: { ceil: base.ceil.map((v) => v * 0.6) as Rgb }, medbay: { floor: [0.33, 0.33, 0.3], wall: [0.5, 0.49, 0.42], low: [0.12, 0.24, 0.22] }, bunks: id === 'wayfarer' ? { wall: [0.2, 0.27, 0.27] } : {},
  };
  const metal = (r: Room) => rough(r) || r.kind === 'ops' || r.kind === 'armoury';
  return {
    door: H.plank, ambient: 0.36, paint: (r) => (r ? { ...base, ...by[r.kind] } : base), lines: LINES, light,
    floor: (r) => (metal(r) ? K.deck : r.kind === 'medbay' ? K.tile : H.boards),
    dado: (r) => (id === 'bulwark' || metal(r) || r.kind === 'medbay' ? null : H.plank),
  };
}
