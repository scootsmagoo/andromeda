import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Plan, type Area, type Solid } from '../src/render/inside-two-deck';
import { lay } from '../src/render/capital/stacks-under';
import { EV, evidence, fresh, mend } from '../src/game/capital/stacks/save';
import { PIECES, TURNS, hiveSolids, high, spot, PEAKS } from '../src/universe/capital/stacks/hive';
import { TOWER, lampOn } from '../src/universe/capital/stacks/reserve';
import { Tall } from '../src/universe/capital/stacks/tall';
import { BATHS, BEYOND, HALL, INN, LOW, PIPE, TOWERWELL, WALLZ, well } from '../src/universe/capital/stacks/under';
import ward from '../src/universe/capital/wards/stacks';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
describe('the ward', () => {
  it('has work for both sides, and every deed has a plot to happen on', () => { const ids = ward.plots.map((p) => p.id); for (const d of ward.deeds!) { expect(ids).toContain(d.plot); expect(d.side === 'rising' ? d.sway < 0 : d.sway > 0).toBe(true); } expect(ward.deeds!.filter((d) => d.side === 'rising').length).toBeGreaterThan(1); expect(ward.deeds!.some((d) => d.side === 'regime')).toBe(true); });
});
describe('Stack Forty', () => {
  const S = new Tall(); for (const _ of hiveSolids(S)) void _;
  it('can be walked from the pavement to the top without a step higher than one can take', () => {
    let y = spot(0.02, 0.5).y, worst = 0; for (let t = 0.02; t < TURNS - 0.02; t += 0.25 / (PIECES * 6)) { const p = spot(t, 0.5), f = S.floor(p.x, y + 0.4, p.z); worst = Math.max(worst, f - y); expect(Math.abs(f - p.y)).toBeLessThan(0.9); y = f; }
    expect(worst).toBeLessThan(0.45); expect(y).toBeGreaterThan(high(TURNS) - 1.5);
  });
  it('has nothing standing in the middle of the street', () => { for (let t = 0.05; t < TURNS - 0.05; t += 0.01) { const p = spot(t, 0.5); expect(S.shove(p.x, p.y + 0.1, p.z, 0.35)).toBeNull(); } });
  it('has a floor under everything one is sent to', () => { for (const p of PEAKS) expect(Math.abs(S.floor(p.x + 2, p.y + 0.3, p.z + 2) - p.y)).toBeLessThan(0.5); });
});
describe('Belvedere', () => {
  it('has some lamps on and some off, at every minute', () => { for (let n = 0; n < 8; n++) { let on = 0; for (let f = 0; f < TOWER.floors; f++) for (let c = 0; c < 6; c++) if (lampOn(f, c, n)) on++; expect(on).toBeGreaterThan(40); expect(on).toBeLessThan(120); } });
});
describe('the city under it', () => {
  const plan = new Plan(); let down = false; lay({ area: (q: Area) => plan.areas.push(q) - 1, solid: (s: Solid) => plan.solid(s) }, () => down);
  /** Walks in a straight line, as feet do; says where it got to. */
  const walk = (from: THREE.Vector3, to: THREE.Vector3) => { const p = from.clone(); for (let i = 0; i < 2400; i++) { const d = V(to.x - p.x, 0, to.z - p.z), l = d.length(); if (l < 0.3) break; p.addScaledVector(d.divideScalar(l), 0.08); plan.collide(p, 0.35); const f = plan.floor(p.x, p.y, p.z); if (f === null) throw new Error(`nothing under ${p.toArray()}`); p.y = f > p.y ? f : Math.max(f, p.y - 0.5); } return p; };
  const route = (from: THREE.Vector3, ...pts: [number, number][]) => pts.reduce((p, [x, z]) => walk(p, V(x, 0, z)), from);
  it('is few enough areas to light', () => { expect(plan.areas.length).toBeLessThan(31); });
  it('goes down the clock to the square', () => { const W = TOWERWELL; let p = V(0.4, W.top, W.z + 5.1); for (let i = 0; i < W.steps; i++) { const s = well(i), a = (s.a0 + s.a1) / 2; p = walk(p, V(Math.cos(a) * 5.1, 0, W.z + Math.sin(a) * 5.1)); } expect(p.y).toBeLessThan(0.7); p = route(p, [3.6, W.z + 3], [1, W.z], [0, W.z - 3], [0, 36]); expect(p.y).toBe(0); expect(p.distanceTo(V(0, 0, 36))).toBeLessThan(0.5); });
  it('goes round: square, hole, river, station, stairs, alley, street', () => {
    let p = route(V(18, 0, 31.4), [22.3, 31.4], [40.5, 31.4], [40.5, 20], [29.1, 17], [29.1, -45.3]); expect(Math.abs(p.y - LOW)).toBeLessThan(0.3); p = route(p, [18, -45.6], [-28, -45.6]); expect(Math.abs(p.y - LOW)).toBeLessThan(0.1); expect(p.x).toBeLessThan(-27); p = route(p, [-33, -44], [-33, -19]); expect(p.y).toBeCloseTo(0, 1); p = route(p, [-33, -13.5], [-10, -13.5], [-2, -13.5]); expect(p.distanceTo(V(-2, 0, -13.5))).toBeLessThan(0.6);
  });
  it('lets one into the baths and the inn', () => { const p = route(V(-30, 0, -13.5), [-38, -13.5], [-42.6, -13], [-50, -13]); expect(p.y).toBeCloseTo(BATHS.bed, 1); expect(walk(V(-18, 0, INN.z), V(INN.x + 3, 0, INN.z)).x).toBeCloseTo(INN.x + 3, 0); });
  it('has a wall at the end of the street until it has not', () => { const to = V(2, 0, BEYOND.z + 15); expect(walk(V(2, 0, -60), to).z).toBeGreaterThan(WALLZ); down = true; expect(walk(V(2, 0, -60), to).z).toBeLessThan(WALLZ - 3); down = false; });
  it('catches whoever steps off the towpath or the platform', () => { expect(plan.floor(PIPE.x, LOW, -30)).toBe(PIPE.bed); expect(plan.floor(HALL.x - 14, LOW, HALL.z)).toBe(HALL.bed); });
});
describe('what is remembered', () => {
  it('is mended if it is not what it should be', () => { const s = mend({ v: 'x', ev: 1e9, met: [1, 'a', 'a'], ways: null, lift: 1, baby: -4, told: {}, race: NaN, lost: 9, at: undefined } as never); expect(s).toEqual({ ...fresh(), ev: 255, met: ['a'], lost: 3 }); });
  it('counts what has been seen', () => { expect(evidence({ ...fresh(), ev: EV.lights | EV.wall })).toBe(2); });
});
