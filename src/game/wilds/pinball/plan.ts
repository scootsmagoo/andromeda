/**
 * Where everything on the Big Table is. Its own axes, metres: x to the right, y up out of the playfield, z down the table towards whoever is playing it.
 * No drawing and no moving here: sim.ts plays on it and src/render/wilds/pinball-*.ts builds it.
 */
export type P2 = readonly [x: number, z: number];
export type P3 = readonly [x: number, y: number, z: number];
/** Ball, metres from its middle to its silver. */
export const R = 200;
export const SIDE = 2800, LANE = 3350, TOP = -6000, FOOT = 5600, WAIT: P2 = [3075, 5040];
/** How high the glass gallery hangs over the top of the table. */
export const DECK = 900;

export type Stuff = 'wall' | 'rubber' | 'sling' | 'drop' | 'gold' | 'gem' | 'gate' | 'ramp' | 'post';
/** A wall as thick as `r` each side of a line. `lvl` 1 is the gallery. `id` for those that count. */
export interface Wall { a: P2; b: P2; r: number; lvl: 0 | 1; kind: Stuff; id: number; /** How high it is drawn. 0: not drawn with the rest. */ h: number }
export const WALLS: Wall[] = [];
const wall = (pts: readonly P2[], kind: Stuff = 'wall', r = 40, h = 300, lvl: 0 | 1 = 0, id = -1) => { for (let i = 0; i < pts.length - 1; i++) WALLS.push({ a: pts[i]!, b: pts[i + 1]!, r, lvl, kind, id, h }); };
const flip = (p: readonly P2[]): P2[] => p.map(([x, z]) => [-x, z]);

/** The arch over the top, from the right wall round to the left. */
export const ARCH: P2[] = Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI; return [275 + 3075 * Math.cos(a), -3200 - 2800 * Math.sin(a)]; });
wall([[LANE, FOOT], [LANE, -3200]]); wall(ARCH); wall([[-SIDE, -3200], [-SIDE, 4250], [-700, 5480], [-700, 5900]]);
wall([[SIDE, FOOT], [SIDE, -2950]]); wall([[SIDE, 4250], [700, 5480], [700, 5900]]); wall([[SIDE, 5280], [LANE, 5280]]);
/** Shoulders in the walls, or every ball that came round the top would go straight out at the side. */
export const SHOULDER: P2[] = [[-SIDE, 480], [-2350, 1330], [-SIDE, 1760]]; wall(SHOULDER, 'rubber', 40, 300); wall(flip(SHOULDER), 'rubber', 40, 300);
/** One way: up out of the plunger lane, and not back. */
export const GATE: [P2, P2] = [[SIDE, -2950], [LANE, -3480]]; wall(GATE, 'gate', 20, 0);
/** What keeps the way round on the outside. */
export const GUIDE: P2[] = [[-2240, -2950], [-2230, -3300], [-2120, -3800], [-1850, -4300], [-1450, -4620], [-930, -4780]];
wall(GUIDE); wall(flip(GUIDE));
/** Four posts with three lanes between them. */
export const LANES: readonly number[] = [-620, 0, 620]; export const LANE_Z = -4480;
for (const x of [-930, -310, 310, 930]) wall([[x, -4780], [x, -4230]], 'post', 60, 320);

/** The mouth of a ramp: its middle, which way it goes, and half its width. */
export interface Mouth { at: P2; dir: P2; half: number }
export const MOUTHS: readonly [Mouth, Mouth] = [{ at: [-1510, -700], dir: [-0.36, -0.933], half: 320 }, { at: [1350, -850], dir: [0.36, -0.933], half: 320 }];
const corner = (m: Mouth, s: number, l = 0): P2 => [m.at[0] - m.dir[1] * m.half * s + m.dir[0] * l, m.at[1] + m.dir[0] * m.half * s + m.dir[1] * l];
const LL = corner(MOUTHS[0], -1), LR = corner(MOUTHS[0], 1), RL = corner(MOUTHS[1], -1), RR = corner(MOUTHS[1], 1);
for (const m of MOUTHS) for (const s of [-1, 1]) wall([corner(m, s), corner(m, s, 880)], 'ramp', 30, 0);
wall([[-2240, -1650], [-2240, -1250], LL], 'wall', 45); wall([[2240, -1650], [2240, -1250], RR], 'wall', 45);
wall([[0, -2050], [-2240, -1640]], 'wall', 45); wall([[0, -2050], [2240, -1640]], 'wall', 45);
/** Four targets that fall down. */
export const DROPS: readonly [P2, P2][] = Array.from({ length: 4 }, (_, i) => { const at = (t: number): P2 => [-1000 + 960 * t, -1050 - 190 * t]; return [at(i / 4 + 0.015), at((i + 1) / 4 - 0.015)]; });
DROPS.forEach((d, i) => wall(d, 'drop', 35, 0, 0, i));
wall([LR, [-1010, -1040], [-1030, -1270], [-20, -1470], [-20, -1240]], 'wall', 30);
/** The hole with no bottom to it. */
export const SCOOP: P2 = [380, -1270]; export const HOLE = 250;
wall([[-20, -1240], [95, -1560], [665, -1560], [735, -1200]], 'wall', 35);
/** Two that light the gold. */
export const GOLDS: readonly [P2, P2][] = [[[760, -1180], [905, -1085]], [[920, -1077], [1040, -1000]]];
GOLDS.forEach((d, i) => wall(d, 'gold', 45, 0, 0, i)); wall([[735, -1240], RL], 'wall', 30);

export const BUMPERS: readonly P2[] = [[-770, -3640], [770, -3640], [0, -2830]]; export const BUMP = 335;

/** Slingshots: the first two points are the face that kicks. */
export const SLING: P2[] = [[-1700, 2330], [-1000, 3600], [-1700, 3230]];
for (const [k, s] of [SLING, flip(SLING)].entries()) { wall([s[0]!, s[1]!], 'sling', 40, 0, 0, k); wall([s[1]!, s[2]!, s[0]!], 'rubber', 40, 0); }
/** Between the way in to a flipper and the way out of the game. */
export const RAIL: P2[] = [[-2270, 2700], [-2270, 3599], [-1091, 4227]]; wall(RAIL, 'wall', 32, 260); wall(flip(RAIL), 'wall', 32, 260);

export interface FlipperPlan { at: P2; len: number; /** Radius at the pin and at the tip. */ r0: number; r1: number; /** Angles, from +x towards +z: hanging, and up. */ rest: number; up: number; lvl: 0 | 1; side: 0 | 1 }
const A = 0.49;
export const FLIPPERS: readonly FlipperPlan[] = [
  { at: [-1130, 4300], len: 890, r0: 115, r1: 66, rest: A, up: -A, lvl: 0, side: 0 },
  { at: [1130, 4300], len: 890, r0: 115, r1: 66, rest: Math.PI - A, up: Math.PI + A, lvl: 0, side: 1 },
  { at: [700, -3760], len: 800, r0: 95, r1: 58, rest: Math.PI - 0.45, up: Math.PI + 0.5, lvl: 1, side: 1 },
];
/** The gallery: a sheet of glass with one flipper and three gems, and an edge to fall off. */
export const GALLERY = { x0: -1750, x1: 1750, z0: -5350, z1: -3480 };
{ const G = GALLERY; wall([[G.x1, -4350], [G.x1, -4900], [G.x1 - 450, G.z0], [G.x0 + 450, G.z0], [G.x0, -4900], [G.x0, -4300], [-640, -3680]], 'wall', 30, 0, 1); wall([[G.x1, -4312], [728, -3818]], 'wall', 30, 0, 1); }
export const GEMS: readonly [P2, P2][] = [[[-1230, -5280], [-930, -5280]], [[-570, -5280], [-270, -5280]], [[90, -5280], [390, -5280]]];
GEMS.forEach((d, i) => wall(d, 'gem', 50, 0, 1, i));

/** Ways through the air: up a ramp, along a wire, and down again. */
export interface Way { id: 0 | 1; mouth: Mouth; pts: readonly P3[]; /** Metres along it at which the shot counts. */ made: number; to: 0 | 1 }
export const WAYS: readonly Way[] = [
  { id: 0, mouth: MOUTHS[0], to: 0, made: 2300, pts: [[-1510, 0, -700], [-1690, 120, -1166], [-1870, 420, -1633], [-2010, 700, -2150], [-2130, 840, -2700], [-2330, 880, -3080], [-2560, 860, -3000], [-2620, 820, -2600], [-2600, 740, -1500], [-2560, 620, 0], [-2420, 500, 1300], [-2080, 380, 2250], [-1990, 230, 2700], [-1985, 60, 3000]] },
  { id: 1, mouth: MOUTHS[1], to: 1, made: 2300, pts: [[1350, 0, -850], [1530, 120, -1316], [1710, 420, -1783], [1900, 740, -2350], [2120, 960, -3100], [2230, 1060, -3900], [2160, 1090, -4600], [1950, 1060, -5010], [1660, 1000, -5080], [1480, 940, -4860], [1470, DECK, -4600]] },
];
/** The spinners stand in the ways round. */
export const SPINNERS: readonly P2[] = [[-2520, -950], [2520, -950]];
/** Rollovers: a line across the way of the ball. `up`: only counts when crossed going up. */
export type RollId = 'orbitL' | 'orbitR' | 'laneA' | 'laneB' | 'laneC' | 'inL' | 'inR' | 'outL' | 'outR' | 'loop' | 'spinL' | 'spinR';
export const ROLLS: readonly { id: RollId; x0: number; x1: number; z: number; up?: boolean }[] = [
  { id: 'orbitL', x0: -SIDE, x1: -2240, z: -1450, up: true }, { id: 'orbitR', x0: 2240, x1: SIDE, z: -1450, up: true },
  { id: 'laneA', x0: -900, x1: -340, z: LANE_Z }, { id: 'laneB', x0: -280, x1: 280, z: LANE_Z }, { id: 'laneC', x0: 340, x1: 900, z: LANE_Z },
  { id: 'inL', x0: -2240, x1: -1740, z: 3050 }, { id: 'inR', x0: 1740, x1: 2240, z: 3050 }, { id: 'outL', x0: -SIDE, x1: -2300, z: 3450 }, { id: 'outR', x0: 2300, x1: SIDE, z: 3450 },
  { id: 'spinL', x0: -SIDE, x1: -2240, z: -950 }, { id: 'spinR', x0: 2240, x1: SIDE, z: -950 },
];
/** The six shots, left to right: where their lamps lie. */
export type ShotId = 'orbitL' | 'rampL' | 'bank' | 'scoop' | 'rampR' | 'orbitR';
export const SHOTS: readonly { id: ShotId; name: string; at: P2; dir: P2 }[] = [
  { id: 'orbitL', name: 'left loop', at: [-2500, 80], dir: [-0.12, -0.99] }, { id: 'rampL', name: 'left ramp', at: [-1290, 130], dir: [-0.33, -0.94] }, { id: 'bank', name: 'four targets', at: [-430, -330], dir: [-0.1, -0.995] },
  { id: 'scoop', name: 'scoop', at: [350, -340], dir: [0.02, -1] }, { id: 'rampR', name: 'right ramp', at: [1110, 20], dir: [0.33, -0.94] }, { id: 'orbitR', name: 'right loop', at: [2500, 80], dir: [0.12, -0.99] },
];
