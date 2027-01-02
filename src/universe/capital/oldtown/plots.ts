import { settle, wind, type Draft, type Lane, type P2, type Town } from './lanes';

/**
 * The five blocks the old street still has, as they lie, +Z south (towards the port), each in its own metres from its middle:
 *
 *        teahouse | archive
 *     crookstreet | belltower | bend
 *
 * One comes in from the port at the bottom of `crookstreet`, and the street goes on through all five, over the roads the grid has cut through it.
 */
export type OldId = 'crookstreet' | 'teahouse' | 'archive' | 'belltower' | 'bend';
const lane = (half: number, ...p: P2[]): Lane => ({ pts: wind(p), half }), snicket = (half: number, ...p: P2[]): Lane => ({ pts: wind(p), half, snicket: true }), water = (half: number, ...p: P2[]): Lane => ({ pts: wind(p), half, water: true });
const SHOP = { w: 9, d: 10, h: 9.5 } as const;

/** Half the width of the canal, and how far from its middle the edge of the quay is that one walks on. */
export const CUT = 3.4, QUAY = 7.2;
export const CANAL: readonly P2[] = [[-84, 6], [-60, 0], [-34, 7], [-6, -3], [22, 6], [52, 1], [84, 10]];
export const BASIN = { x: -30, z: 8, r: 11 } as const;
/** The tower leans the way the hill does, and then some. Middle of its foot, and how far over, metres a metre. */
export const BELL = { x: 4, z: -2, hw: 4.6, h: 40, lean: [0.105, 0.045] as P2, loft: 31 } as const;
/** The dome over the way down to the records, sunk to its shoulders in the ground. */
export const HALL = { x: 24, z: -20, r: 13 } as const;
/** Where the street has been straightened already: from here on, x, in `bend`. */
export const CUTOFF = 16;
/** The court nobody can see into from a lane. */
export const LANTERN_COURT = { x: 46, z: 46, r: 14 } as const;

export const DRAFTS: Record<OldId, Draft> = {
  crookstreet: {
    seed: 0x0c1, lo: 7, hi: 14.5, fill: 90,
    lanes: [
      lane(3.1, [10, 84], [4, 68], [20, 54], [38, 38], [26, 20], [2, 24], [-20, 32], [-44, 20], [-50, -6], [-32, -24], [-6, -16], [22, -14], [42, -28], [34, -50], [10, -54], [2, -68], [4, -84]),
      lane(2.3, [34, 27], [52, 20], [66, 22], [84, 10]), lane(2.2, [-48, -6], [-64, -14], [-84, -12]),
      snicket(1.15, [0, 23], [-5, 14], [-2, 4]), snicket(1.1, [-45, 30], [-52, 44], [-46, 56]),
    ],
    courts: [{ x: -2, z: 2, r: 8.5 }, { x: -44, z: 62, r: 8 }, { x: 52, z: 58, r: 6 }, { x: 62, z: -60, r: 7 }, { x: -40, z: -56, r: 9 }],
    known: [
      { id: 'clocks', lane: 0, at: 0.115, side: 1, ...SHOP, h: 13, tone: 1 }, { id: 'books', lane: 0, at: 0.215, side: -1, ...SHOP, w: 11, tone: 4 }, { id: 'round', lane: 0, at: 0.335, side: 1, ...SHOP, roof: 'cone', w: 10, d: 10, tone: 2 },
      { id: 'blinds', lane: 0, at: 0.43, side: 1, ...SHOP, w: 7, h: 8, tone: 0 }, { id: 'nell', lane: 0, at: 0.447, side: -1, ...SHOP, w: 7, d: 8, h: 8.5, tone: 3 }, { id: 'tunes', lane: 0, at: 0.6, side: -1, ...SHOP, tone: 5 }, { id: 'maps', lane: 0, at: 0.745, side: 1, ...SHOP, h: 12, tone: 2 },
    ],
  },
  teahouse: {
    seed: 0x7ea, lo: 7, hi: 14, fill: 80,
    lanes: [
      water(CUT, ...CANAL), { pts: wind(CANAL.map(([x, z]) => [x, z + QUAY - 1.6] as P2)), half: 2, side: 1 }, { pts: wind(CANAL.map(([x, z]) => [x, z - QUAY + 1.6] as P2)), half: 2, side: -1 },
      lane(3, [4, 84], [-8, 68], [12, 52], [26, 36], [14, 20], [8, 12]), lane(2.4, [-8, 66], [-34, 58], [-48, 36], [-40, 14]), lane(2.4, [-22, -8], [-34, -26], [-16, -44], [14, -40], [38, -50], [58, -34], [50, -8]), snicket(1.1, [-16, -44], [-24, -58], [-20, -70]),
    ],
    courts: [{ x: 6, z: -20, r: 11 }, { x: -18, z: -74, r: 7.5 }, { x: 52, z: 50, r: 8 }, { x: -64, z: -40, r: 7 }],
    known: [{ id: 'spoon', lane: 0, at: 0, side: 1, x: -11, z: -20, r: 1.35, w: 15, d: 11, h: 10.5, tone: 4, roof: 'cross' }, { id: 'boats', lane: 1, at: 0.72, side: 1, w: 9, d: 8, h: 7.5, tone: 1 }, { id: 'oven', lane: 3, at: 0.55, side: -1, w: 8, d: 9, h: 8, tone: 0 }],
  },
  archive: {
    seed: 0xa4c, lo: 6.5, hi: 13, fill: 80,
    lanes: [
      water(CUT, [-84, 10], [-62, 14], [-40, 8]), { pts: wind([[-84, 15.6], [-62, 19.6], [-46, 18]]), half: 2, side: 1 }, { pts: wind([[-84, 4.4], [-62, 8.4], [-46, 0]]), half: 2, side: -1 },
      lane(3, [-18, 18], [2, 30], [22, 24], [44, 34], [40, 54], [14, 58], [-4, 68], [-8, 84]), lane(2.6, [-22, -4], [-8, -18], [6, -20]), lane(2.3, [-30, -8], [-44, -28], [-34, -52], [-4, -56], [26, -52], [54, -44], [62, -16], [52, 12], [42, 32]), snicket(1.1, [26, -52], [30, -66], [44, -70]),
    ],
    courts: [{ x: BASIN.x, z: BASIN.z, r: BASIN.r + 5 }, { x: HALL.x, z: HALL.z, r: HALL.r + 5 }, { x: 52, z: -70, r: 7 }, { x: -60, z: 52, r: 8 }],
    known: [{ id: 'keeper', lane: 3, at: 0.1, side: -1, w: 8, d: 8, h: 7.5, tone: 2 }],
  },
  belltower: {
    seed: 0xbe11, lo: 7, hi: 14, fill: 90,
    lanes: [
      lane(3, [-84, 10], [-62, 22], [-40, 14], [-22, 4], [-12, 2]), lane(2.8, [-8, -84], [-20, -66], [-4, -48], [14, -36], [8, -18]), lane(2.8, [20, -6], [40, -18], [60, -8], [84, -6]), lane(2.4, [4, 14], [-10, 32], [-34, 42], [-40, 62], [-16, 68], [6, 54], [8, 34], [6, 16]), snicket(1.1, [-40, 14], [-50, -4], [-46, -22]),
    ],
    courts: [{ x: BELL.x, z: BELL.z, r: 16 }, { ...LANTERN_COURT }, { x: -46, z: -32, r: 9 }, { x: -14, z: 54, r: 5 }, { x: 52, z: -52, r: 8 }],
    known: [
      // The way up: two flat roofs on the square, and the one behind them that looks down into the court nobody can see into.
      { id: 'step', lane: 0, at: 0, side: 1, x: 27, z: 12, r: -1.15, w: 8, d: 9, h: 6, tone: 3, roof: 'flat' }, { id: 'roof', lane: 0, at: 0, side: 1, x: 31, z: 25, r: -0.5, w: 9, d: 8, h: 8.4, tone: 1, roof: 'flat' },
      { id: 'sexton', lane: 0, at: 0.86, side: -1, w: 7, d: 8, h: 7.5, tone: 5 }, { id: 'wardrobe', lane: 3, at: 0.86, side: -1, w: 7, d: 7, h: 9, tone: 4 },
    ],
  },
  bend: {
    seed: 0xbe4d, lo: 7, hi: 13.5, fill: 55,
    lanes: [lane(3, [-84, -6], [-62, -14], [-44, 4], [-26, 12], [-6, 2], [10, 0]), lane(2.3, [-58, -12], [-52, -36], [-26, -44], [-4, -34], [-2, -14]), lane(2.3, [-34, 10], [-44, 32], [-24, 46], [-6, 34], [0, 12])],
    courts: [{ x: -26, z: -20, r: 7 }, { x: -52, z: 58, r: 7 }, { x: 4, z: 0, r: 9 }],
    keep: [[6, 84, -84, 84]], known: [{ id: 'row', lane: 0, at: 0.5, side: 1, w: 8, d: 8, h: 8, tone: 2 }],
  },
};
/** The houses that look out on the roads round the block, in a line that is nearly straight and nowhere quite. Not where the street goes in and out, and not where it has been straightened. */
const ring = (k: number, x1 = 84): Lane[] => [[[-84, -87], [x1, -87], 1], [[-84, 87], [x1, 87], -1], [[-87, -84], [-87, 84], -1], [[87, -84], [87, 84], 1]].flatMap(([a, b, side], i) => (i === 3 && x1 < 84 ? [] : [{ pts: wind(Array.from({ length: 8 }, (_, j) => { const t = j / 7, [ax, az] = a as [number, number], [bx, bz] = b as [number, number], w = 1.1 + Math.sin(j * 1.9 + i * 2 + k) * 1.1; return [ax + (bx - ax) * t + (i === 2 ? w : i === 3 ? -w : 0), az + (bz - az) * t + (i === 0 ? w : i === 1 ? -w : 0)] as P2; })), half: 3.1, side: side as 1 | -1, road: true }]));
for (const [i, k] of (Object.keys(DRAFTS) as OldId[]).entries()) (DRAFTS[k] as { lanes: readonly Lane[] }).lanes = [...DRAFTS[k].lanes, ...ring(i, k === 'bend' ? 4 : 84)];
const done = new Map<OldId, Town>();
/** One of the five, as it stands. Worked out the first time anybody asks. */
export const townOf = (id: OldId): Town => { let t = done.get(id); if (!t) done.set(id, (t = settle(DRAFTS[id]))); return t; };
