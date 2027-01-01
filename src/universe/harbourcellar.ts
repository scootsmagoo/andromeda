/** What is under the warehouse: rooms, passages and a cave with the sea in it, as boxes that run into one another. Metres, +Z towards the sea. Pure. */
export interface Cell { x: number; z: number; hx: number; hz: number; /** Floor at its near end and its far end, and how high it is. */ y0: number; y1: number; h: number; kind: 'store' | 'dug' | 'cave'; /** Shut off by the gate until somebody winds it up. */ out?: boolean }
export const CELLS: readonly Cell[] = [
  { x: 0, z: 0, hx: 4.6, hz: 3.6, y0: 0, y1: 0, h: 2.9, kind: 'store' }, { x: 0.6, z: 7.2, hx: 1.05, hz: 4.6, y0: 0, y1: -1.1, h: 2.25, kind: 'dug' }, { x: -2.2, z: 11.6, hx: 3.9, hz: 1.1, y0: -1.1, y1: -1.1, h: 2.25, kind: 'dug' }, { x: -6.6, z: 11.2, hx: 3, hz: 2.7, y0: -1.1, y1: -1.1, h: 2.6, kind: 'store' },
  { x: 0.6, z: 15.2, hx: 1.05, hz: 4.1, y0: -1.1, y1: -1.6, h: 2.3, kind: 'dug' }, { x: 1.5, z: 21.4, hx: 7.5, hz: 3.4, y0: -1.6, y1: -1.6, h: 5.4, kind: 'cave' }, { x: 2.5, z: 27, hx: 6, hz: 3.4, y0: -1.75, y1: -3.1, h: 6.6, kind: 'cave' }, { x: 2.5, z: 33, hx: 1.9, hz: 4, y0: -3.1, y1: -3.1, h: 4.1, kind: 'dug', out: true },
];
export const SEA_Y = -2.25, GATE = { x: 2.5, z: 30.1, w: 3.8 };
const floorOf = (c: Cell, z: number) => c.y0 + (c.y1 - c.y0) * Math.max(0, Math.min(1, (z - c.z + c.hz) / (2 * c.hz)));
/** Distance outside everything, negative within. */
export function outside(x: number, z: number, open: boolean): number { let d = Infinity; for (const c of CELLS) { if (c.out && !open) continue; d = Math.min(d, Math.max(Math.abs(x - c.x) - c.hx, Math.abs(z - c.z) - c.hz)); } return d; }
export function floorAt(x: number, z: number, open: boolean): number | null { let f: number | null = null; for (const c of CELLS) { if (c.out && !open) continue; if (Math.abs(x - c.x) <= c.hx && Math.abs(z - c.z) <= c.hz) { const y = floorOf(c, z); if (f === null || y > f) f = y; } } return f; }
export function roofAt(x: number, z: number): number { let r = -Infinity; for (const c of CELLS) if (Math.abs(x - c.x) <= c.hx && Math.abs(z - c.z) <= c.hz) r = Math.max(r, floorOf(c, z) + c.h); return r === -Infinity ? 0 : r; }
/** Whether a point is in the open air of it. */
export const airAt = (x: number, y: number, z: number, skip?: Cell) => CELLS.some((c) => c !== skip && Math.abs(x - c.x) < c.hx && Math.abs(z - c.z) < c.hz && y > floorOf(c, z) && y < floorOf(c, z) + c.h);
export { floorOf };
