import { describe, expect, it } from 'vitest';
import { WARD_IDS, type WardId } from '../src/universe/capital/kit';
import { wage } from '../src/universe/capital/exchange/pit';
import { Field, HALF, N, layout, type Room, type YardWish } from '../src/universe/capital/yards/plan';
import { YARDS } from '../src/universe/capital/yards/sets';

const LOT = [-76, 76, -76, 76] as const;
/** A house in the middle, a lane to its door, and something small that has to stay clear. */
const field = () => { const f = new Field(LOT); f.box(0, -10, 24, 20, 0, 2.6); f.lane(0, 76, 0, 10, 5); f.round(40, 30, 6); return f; };
const lay = (w: WardId, seed = 5, most = 20, wish: YardWish = {}, f = field()): Room[] => { const g = layout(f, w, seed, most, wish); let q = g.next(), n = 0; while (!q.done) { if (++n > 200) throw new Error('never ends'); q = g.next(); } return q.value; };
const cells = (q: Room) => { const out: [number, number][] = [], t = Math.abs(Math.sin(q.a)) > 0.5, hx = t ? q.hz : q.hx, hz = t ? q.hx : q.hz; for (let x = q.x - hx + 0.5; x < q.x + hx; x++) for (let z = q.z - hz + 0.5; z < q.z + hz; z++) out.push([x, z]); return out; };

describe('the yards', () => {
  it('has a manner for every ward, each with something to sit on and something to eat or look at', () => { for (const w of WARD_IDS) { const Y = YARDS[w]; expect(Y, w).toBeTruthy(); expect(Y.rooms.length, w).toBeGreaterThan(3); expect(Y.stone.length).toBe(3); expect(Y.cloth.length, w).toBeGreaterThan(0); } });
  it('never builds over what is there, a lane, or itself', () => { for (const w of WARD_IDS) { const f = field(), seen = new Uint8Array(N * N); for (const q of lay(w)) for (const [x, z] of cells(q)) { expect(f.free(x, z), `${w} ${q.kind} at ${x},${z}`).toBe(true); const i = Math.floor(z + HALF) * N + Math.floor(x + HALF); expect(seen[i], `${w} twice at ${x},${z}`).toBe(0); seen[i] = 1; } } });
  it('puts out enough, and no more than it may', () => { for (const w of WARD_IDS) { const a = lay(w, 5, 20); expect(a.length, w).toBeGreaterThanOrEqual(8); expect(a.length).toBeLessThanOrEqual(20); expect(lay(w, 5, 8).length).toBeLessThanOrEqual(8); expect(lay(w, 5, 20, { most: 3 }).length).toBeLessThanOrEqual(3); } });
  it('has one thing in the middle and not five', () => { for (const w of WARD_IDS) expect(lay(w).filter((q) => q.kind === 'centre' && !q.flip).length, w).toBeLessThanOrEqual(1); });
  it('keeps what is tall out of the view of the front', () => { for (const w of WARD_IDS) for (let s = 1; s < 8; s++) for (const q of lay(w, s)) if (q.low) expect(['grove', 'market', 'play', 'wash']).not.toContain(q.kind); });
  it('is the same every time', () => { for (const w of WARD_IDS) expect(lay(w, 9)).toEqual(lay(w, 9)); });
  it('has nothing to do where there is no room', () => { const f = new Field(LOT); f.box(0, 0, 76, 76); expect(lay('strip', 1, 20, {}, f)).toEqual([]); });
});
describe('a day on the floor', () => { it('pays the top only to somebody good at it', () => { expect(wage(85, 0)).toBeLessThan(420); expect(wage(160, 0)).toBe(650); }); });
