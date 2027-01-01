import { describe, expect, it } from 'vitest';
import { NATIVE, PLANS, deal, natives } from '../src/render/life-plans';
import { EVERY, known } from '../src/game/steads/layers/harshlife/voice';
import { KIND, LOOK, OFTEN, blasts, hasVent, offBeat, ventPlan, type VentKind } from '../src/universe/harsh';
import { ITEM } from '../src/universe/items';
import type { PlanetDef } from '../src/universe/types';

const world = (type: string, seed = 5) => ({ type, seed }) as unknown as PlanetDef, POOR = ['desert', 'ice', 'toxic', 'molten', 'barren'];
describe('life on worlds that had none', () => {
  it('gives each sort of world at least five of its own', () => { for (const t of POOR) { expect(NATIVE.has(t as never), t).toBe(true); expect(natives(world(t)).length, t).toBeGreaterThanOrEqual(5); } for (const t of ['terran', 'ocean', 'exotic']) expect(natives(world(t)).length).toBe(0); });
  it('never deals a native to somebody else’s world', () => { for (let s = 1; s < 60; s++) for (const t of ['terran', 'ocean', 'exotic', 'desert', 'ice', 'toxic']) for (const p of deal(world(t, s))) expect(p.native ?? false).toBe(false); });
  it('has a voice for each that should have one', () => { for (const p of PLANS.values()) if (p.native && p.voice) for (const t of Object.keys(p.homes)) if (t !== 'barren') { expect(known(p.voice), p.id).toBe(true); expect(EVERY[p.voice], p.id).toBeGreaterThan(3); } });
});
describe('vents', () => {
  const kinds = Object.keys(LOOK) as VentKind[];
  it('are the same every time, and sane', () => { for (const k of kinds) for (let s = 1; s < 80; s++) { const a = ventPlan(k, s, 4), b = ventPlan(k, s, 4); expect(a).toEqual(b); expect(a.chimneys.length).toBeGreaterThanOrEqual(3); expect(a.tubes.length).toBeGreaterThan(30); expect(a.tubes.length).toBeLessThan(200); for (const t of a.tubes) { expect(Number.isFinite(t.x + t.z + t.h)).toBe(true); for (const c of a.chimneys) expect(Math.hypot(t.x - c.x, t.z - c.z)).toBeGreaterThan(c.r); } } });
  it('blow on time', () => { const p = ventPlan('frost', 9, 1.6); let was = blasts(p, 0); for (let t = 0; t < 2000; t += 0.5) { const q = blasts(p, t); expect(q.from).toBeLessThanOrEqual(t); expect(q.next).toBeGreaterThan(t); expect(q.next - q.from).toBeCloseTo(p.every, 6); expect(q.from).toBeGreaterThanOrEqual(was.from - 1e-9); was = q; } });
  it('throw higher where there is less to hold one down, by the same height', () => { const h = (g: number) => ventPlan('frost', 3, g).speed ** 2 / (2 * g); expect(h(1)).toBeCloseTo(h(6), 6); });
  it('pay in things that exist, for every kind there is', () => { for (const k of Object.values(KIND)) expect(ITEM[LOOK[k!].gift]).toBeDefined(); });
  it('are in about as many squares as they should be', () => { let n = 0; for (let s = 0; s < 4000; s++) if (hasVent(s * 7919)) n++; expect(n / 4000).toBeGreaterThan(OFTEN - 0.05); expect(n / 4000).toBeLessThan(OFTEN + 0.05); });
});
it('keeps time with a hammer', () => { expect(offBeat(3, 0.75)).toBeCloseTo(0); expect(offBeat(0.375, 0.75)).toBeCloseTo(1); expect(offBeat(-0.05, 0.75)).toBeCloseTo(offBeat(0.05, 0.75)); });
