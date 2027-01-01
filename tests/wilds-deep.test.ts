import { describe, expect, it } from 'vitest';
import { BED, CABLE_END, FLOOR, HULL, LAYERS, TOWN_Y, beadStrings, bellPlaces, deepPlan, eyeLight, layerAt, rated, riseAt, tiring } from '../src/game/wilds/deep/plan';

const def = (type: 'gas' | 'icegiant') => ({ type, bands: [[0.8, 0.6, 0.4], [0.5, 0.3, 0.2], [0.9, 0.8, 0.7]] }) as unknown as Parameters<typeof deepPlan>[0];
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
describe('the deep sky, on paper', () => {
  it('has numbers at every height, and is the same twice', () => {
    for (const t of ['gas', 'icegiant'] as const) for (let s = 1; s < 12; s++) { const p = deepPlan(def(t), s * 7717); for (let y = -72e3; y <= 24e3; y += 700) { const q = p.at(y); for (const v of [q.cut, q.sigma, q.ragged, q.haze, q.below, q.tall, q.glow, ...q.sun, ...q.amb, ...q.air]) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); } } expect(deepPlan(def(t), s * 7717).at(-20e3)).toEqual(p.at(-20e3)); }
  });
  it('is not the same giant twice', () => { const n = new Set(Array.from({ length: 30 }, (_, i) => { const p = deepPlan(def('gas'), i * 991 + 3); return [p.town, p.diver, p.rain, p.bag.join()].join('|'); })); expect(n.size).toBeGreaterThan(25); });
  it('has layers from the top down with none left out', () => { for (let i = 1; i < LAYERS.length; i++) expect(LAYERS[i]!.from).toBeLessThan(LAYERS[i - 1]!.from); expect(layerAt(5e4).id).toBe('above'); expect(layerAt(TOWN_Y).id).toBe('tops'); expect(layerAt(BED).id).toBe('bed'); });
  it('lets a full hull reach the Floor, and gives an empty one time to find a rest', () => {
    expect(rated(HULL.cells, false)).toBeGreaterThanOrEqual(-FLOOR[1] / 1000); expect(tiring(20, 28)).toBeLessThan(0); const top = 1 / tiring(55, rated(0, false)); expect(top).toBeGreaterThan(7); for (let k = 29; k < 64; k++) expect(tiring(k, 28)).toBeGreaterThanOrEqual(tiring(k - 1, 28));
  });
  it('has rests on the way down that are near enough to each other', () => { for (let s = 1; s < 40; s++) { const b = bellPlaces(s); expect(b.length).toBe(9); for (const p of b) { expect(p.at[1]).toBeGreaterThan(BED); expect(p.at[1]).toBeLessThan(-40e3); } expect(far(b[2]!.at, FLOOR)).toBeLessThan(9000); } });
  it('strings beads closely enough to follow, and enough of them for every cell', () => { for (let s = 1; s < 20; s++) { const l = beadStrings(s); expect(l.reduce((n, q) => n + q.length, 0)).toBeGreaterThan(HULL.cells * 12); for (const q of l) for (let i = 1; i < q.length; i++) expect(far(q[i]!, q[i - 1]!)).toBeLessThan(2200); } });
  it('brings the Floor up from its bed to well past the town, without a jump', () => {
    const v = { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { v.x = x; v.y = y; v.z = z; } }; riseAt(0, v); expect(far([v.x, v.y, v.z], FLOOR)).toBeLessThan(10); let was = [v.x, v.y, v.z];
    for (let t = 0.002; t <= 1; t += 0.002) { riseAt(t, v); expect(far([v.x, v.y, v.z], was)).toBeLessThan(400); was = [v.x, v.y, v.z]; if (Math.abs(v.y - TOWN_Y) < 1700) expect(Math.hypot(v.x, v.z)).toBeGreaterThan(2600); } riseAt(1, v); expect(v.y).toBeGreaterThan(0); expect(far(CABLE_END, FLOOR)).toBeLessThan(26e3);
  });
  it('has the sun in the eye and not under the snow', () => { expect(eyeLight(0, 5000, 0, 0.3, 0.9, 0)).toBe(1); expect(eyeLight(0, -25e3, 0, 0.3, 0.9, 0)).toBe(0); });
});
