import type * as THREE from 'three';
import { clamp } from '../../../core/math';

type V3 = THREE.Vector3;
/**
 * The ground plan of the Other Side. The line is x 0 and the way on is -Z. The player's half is +X and their reflection's is -X:
 * `m` is always metres from the line, whichever side. Nothing here draws or makes a sound.
 */
export type Side = 1 | -1;
/** Half the width of the causeway, how near the glass anybody gets, and where the doorway in every gate is. */
export const WIDE = 13.6, SKIN = 0.45, DOOR = [2.8, 8] as const;
/** Gates, in the order they are met, by the word that is left in the save when each opens. */
export const GATES = [{ z: -26, by: 'hand' }, { z: -60, by: 'plates' }, { z: -98, by: 'levels' }, { z: -138, by: 'trust' }, { z: -158, by: 'gong' }, { z: -196, by: 'light' }, { z: -232, by: 'table' }] as const;
export type Done = (typeof GATES)[number]['by'];
/** Where each room starts, going in, and the arena at the end of them. */
export const START = [6, ...GATES.map((g) => g.z - 1.6)] as const;
export const ARENA = { z: -263, half: 27, wide: 23, end: -290 } as const;
export const POOL = { m: 9, z: -256, r: 2.7 } as const;

export interface Box { side: Side; m0: number; m1: number; y0: number; y1: number; z0: number; z1: number; /** Round holes through it, along z: metres from the line, height, radius. */ hole?: { m: number; y: number; r: number }; /** Gone once this has been done. */ until?: Done }
/** Plates: where the player's is, and where the other one is. They are never opposite each other. */
export const PLATE = 1.5;
export const PLATES: Record<'plates' | 'levels', { mine: { m: number; z: number }; its: { m: number; z: number } }> = {
  plates: { mine: { m: 9, z: -51 }, its: { m: 4.8, z: -51 } }, levels: { mine: { m: 10, z: -86.5 }, its: { m: 10, z: -80.5 } },
};
/** The room where one side goes up and the other down. */
export const STEP = 0.4, LEVEL = { z0: -64, z1: -91.6, n: 3, run: 1.2 } as const;
/** The room with no floor: squares to stand on, by column and row, counted from the near corner by the line. The one in `GAP` has been missing for years. */
export const CELL = 3.2, VOID = { z0: -104, z1: -132.8 } as const;
export const PATH: readonly (readonly [number, number])[] = [[1, 0], [1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 4], [0, 5], [1, 5], [2, 5], [2, 7], [3, 7], [3, 8]];
export const GAP = [2, 6] as const;
/** How far the squares on either side of the missing one stick out into it. Without that it is a jump for an athlete. */
export const LIP = 0.5;
/** Half a square along z, towards the start and towards the end. */
export const reach = (c: number, r: number) => ({ near: CELL / 2 + (c === GAP[0] && r === GAP[1] + 1 ? LIP : 0), far: CELL / 2 + (c === GAP[0] && r === GAP[1] - 1 ? LIP : 0) });
export const cellAt = (c: number, r: number) => ({ m: 0.9 + CELL * (c + 0.5), z: VOID.z0 - CELL * (r + 0.5) });
/** The round window, and what hangs behind it. */
export const GONG = { m: 10.4, y: 2.3, r: 1.7, z: -160.2, window: 1.25 } as const;
/** The beam: which way it runs, and the two panes that can turn it. */
export const BEAM = { z: -176, y: 1.35, m: 7, eye: -191, reach: 2.6 } as const;
export const TABLE = { z: -215, half: 1.7, long: 1.7, seat: 2.75 } as const;
export const PILLARS = [{ m: 14.5, z: -250, r: 1.5 }, { m: 14.5, z: -276, r: 1.5 }];

/** Walls that are on their side and not on yours. */
export const WALLS: readonly Box[] = [
  { side: -1, m0: 5.2, m1: 5.9, y0: 0, y1: 2.6, z0: -46.5, z1: -33 },
  { side: -1, m0: 0, m1: 7, y0: -1.2, y1: 1.4, z0: -77, z1: -76.3 },
  { side: -1, m0: 4.4, m1: 14, y0: 0, y1: 2.4, z0: -168.6, z1: -168 },
];
export const BOXES: readonly Box[] = [
  ...WALLS,
  ...([1, -1] as const).flatMap((side): Box[] => [
    { side, m0: 0, m1: TABLE.half, y0: 0, y1: 1, z0: TABLE.z - TABLE.long, z1: TABLE.z + TABLE.long },
    { side, m0: 6.7, m1: 7.3, y0: 0, y1: 2.6, z0: BEAM.z - 0.3, z1: BEAM.z + 0.3 },
    { side, m0: 13.2, m1: 14, y0: 0, y1: 2.6, z0: BEAM.z - 0.6, z1: BEAM.z + 0.6 },
  ]),
  ...GATES.flatMap((g) => ([1, -1] as const).flatMap((side): Box[] => {
    const z0 = g.z - 0.35, z1 = g.z + 0.35, y = { y0: 0, y1: 9 }, hole = g.by === 'gong' && side < 0 ? { hole: { m: GONG.m, y: GONG.y, r: GONG.window } } : {};
    return [{ side, m0: 0, m1: DOOR[0], ...y, z0, z1 }, { side, m0: DOOR[1], m1: 14, ...y, z0, z1, ...hole }, { side, m0: DOOR[0], m1: DOOR[1], ...y, z0, z1, until: g.by }];
  })),
];

export class Plan {
  /** What has been seen to. */ readonly open = new Set<Done>();
  /** Whether the glass still stands in the last room. It always does in the others. */ glass = false;
  /** 1, or -1 once the two of them have changed places and the halves with them. */ turn: Side = 1;
  private live: Box[] = [];
  constructor(done: Iterable<Done> = []) { for (const d of done) this.open.add(d); this.sort(); }
  private sort() { this.live = BOXES.filter((b) => !b.until || !this.open.has(b.until)); }
  opened(d: Done) { this.open.add(d); this.sort(); }
  /** How many gates are open, one after another from the first. */
  get room() { let n = 0; while (n < GATES.length && this.open.has(GATES[n]!.by)) n++; return n; }
  pane(z: number) { return z > -232 || this.glass; }

  /** Whose half that is. */
  side(x: number): Side { return ((x >= 0 ? 1 : -1) * this.turn) as Side; }
  /** Level of the ground by itself: yours goes up where theirs goes down. */
  ground(side: number, z: number) {
    if (z > LEVEL.z0 || z < LEVEL.z1) return 0;
    const k = Math.min(Math.floor((LEVEL.z0 - z) / LEVEL.run), Math.floor((z - LEVEL.z1) / LEVEL.run)) + 1;
    return clamp(k, 0, LEVEL.n) * STEP * this.side(side);
  }
  /** Which square of the room with no floor a place is on, if any. */
  cell(m: number, z: number): number {
    return PATH.findIndex(([c, r]) => { const q = cellAt(c, r), e = reach(c, r); return Math.abs(m - q.m) < CELL / 2 + 0.12 && z < q.z + e.near + 0.12 && z > q.z - e.far - 0.12; });
  }
  floor(p: { x: number; y: number; z: number }): number {
    const m = Math.abs(p.x);
    let f = p.z < VOID.z0 && p.z > VOID.z1 && this.cell(m, p.z) < 0 ? -46 : this.ground(p.x, p.z);
    for (const b of this.live) if (b.side === this.side(p.x) && m > b.m0 && m < b.m1 && p.z > b.z0 && p.z < b.z1 && p.y > b.y1 - 0.5) f = Math.max(f, b.y1);
    return f;
  }
  /** Half the width there is to walk in. */
  wide(z: number) { const t = (z - ARENA.z) / ARENA.half; return z > ARENA.z + ARENA.half ? WIDE : Math.max(WIDE, ARENA.wide * Math.sqrt(Math.max(0, 1 - t * t * 0.6))); }
  collide(p: V3, r: number) {
    const s = p.x >= 0 ? 1 : -1, own = this.side(p.x); let m = Math.abs(p.x), z = p.z;
    for (const b of this.live) {
      if (b.side !== own || p.y > b.y1 - 0.3 || p.y + 1.75 < b.y0 || m < b.m0 - r || m > b.m1 + r || z < b.z0 - r || z > b.z1 + r) continue;
      const a = m - (b.m0 - r), c = b.m1 + r - m, d = z - (b.z0 - r), e = b.z1 + r - z, inner = b.m0 <= 0.01 ? Infinity : a, least = Math.min(inner, c, d, e);
      if (least === inner) m = b.m0 - r; else if (least === c) m = b.m1 + r; else if (least === d) z = b.z0 - r; else z = b.z1 + r;
    }
    for (const c of PILLARS) { const dx = m - c.m, dz = z - c.z, l = Math.hypot(dx, dz), R = c.r + r; if (l < R && l > 1e-4) { m = c.m + (dx / l) * R; z = c.z + (dz / l) * R; } }
    m = Math.min(m, this.wide(z) + 0.4 - r); z = clamp(z, ARENA.end + r, 11 - r);
    if (this.pane(z)) m = Math.max(m, r + SKIN - 0.4);
    p.x = m * s; p.z = z;
  }
  /** Whether a point is inside something: for the camera, and for shots, which the glass stops as well. */
  inside(p: { x: number; y: number; z: number }, shot = false): boolean {
    const m = Math.abs(p.x);
    if (shot && m < 0.13 && p.y < 9 && this.pane(p.z)) return true;
    for (const b of this.live) if (b.side === this.side(p.x) && m > b.m0 && m < b.m1 && p.z > b.z0 && p.z < b.z1 && p.y > b.y0 && p.y < b.y1 && !(b.hole && Math.hypot(m - b.hole.m, p.y - b.hole.y) < b.hole.r)) return true;
    for (const c of PILLARS) if (Math.hypot(m - c.m, p.z - c.z) < c.r) return true;
    return false;
  }
  /** Where a shot ends, in steps fine enough for a wall. And whether it went through the gong's middle on the way. */
  cast(from: V3, dir: V3, max: number): { d: number; gong: boolean } {
    let gong = false; const p = { x: 0, y: 0, z: 0 };
    for (let t = 0.1; t < max; t += 0.12) {
      const was = p.z; p.x = from.x + dir.x * t; p.y = from.y + dir.y * t; p.z = from.z + dir.z * t;
      if (t > 0.2 && p.x * this.turn < 0 && (was - GONG.z) * (p.z - GONG.z) <= 0 && Math.hypot(Math.abs(p.x) - GONG.m, p.y - GONG.y) < GONG.r) return { d: t, gong: true };
      if (p.y < Math.max(this.floor({ x: p.x, y: p.y, z: p.z }), -20) || this.inside(p, true)) return { d: t, gong };
    }
    return { d: max, gong };
  }
  on(room: 'plates' | 'levels', who: 'mine' | 'its', p: { x: number; z: number }) { const q = PLATES[room][who]; return Math.hypot(Math.abs(p.x) - q.m, p.z - q.z) < PLATE && (p.x > 0) === (who === 'mine'); }
}

/**
 * The beam comes from their far wall and crosses the line. A pane set across it at an angle turns it down the hall; one lying along it lets it by.
 * The points it goes through, x and z, and whether it ends in the eye.
 */
export function beamWay(its: boolean, mine: boolean): { pts: [number, number][]; lit: boolean } {
  const from: [number, number] = [-13.4, BEAM.z], stop = its ? -189 : BEAM.eye;
  if (its) return { pts: [from, [-BEAM.m, BEAM.z], [-BEAM.m, stop]], lit: false };
  if (mine) return { pts: [from, [BEAM.m, BEAM.z], [BEAM.m, stop]], lit: true };
  return { pts: [from, [13.4, BEAM.z]], lit: false };
}
