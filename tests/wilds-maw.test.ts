import { describe, expect, it } from 'vitest';
import { DEEPEST, DISC, FALL, RATE, RIVER, SLOPE, THROW, alongRiver, bigAt, climb, coast, crest, pull, rate, river, span, surface } from '../src/game/wilds/maw/well';
import { minder } from '../src/game/wilds/maw/words';

const P = () => ({ x: 0, y: 0, z: 0 }), still = { at: 0, high: 0 };
describe('the Maw', () => {
  it('gives back coming out what it gave going in', () => {
    const v = coast(1500, SLOPE, 2.35); expect(v).toBeGreaterThan(5000); expect(coast(v, 2.35, SLOPE)).toBeCloseTo(1500, 5); expect(coast(500, 2, 20)).toBe(0);
  });
  it('pulls as the speeds say it should', () => {
    // Fallen in small steps, from rest a long way out.
    let h = 400, v = 0; const dt = 0.002; while (h > 2) { v += pull(h) * dt; h -= (v * dt) / 3000; } expect(Math.abs(v / (FALL * Math.sqrt(1 / 2 - 1 / 400)) - 1)).toBeLessThan(0.01);
  });
  it('slows clocks the more the lower, and not at all from afar', () => {
    expect(rate(20)).toBe(1); expect(rate(5)).toBe(1); let last = Infinity; for (let h = 1; h < 6; h += 0.1) { const r = rate(h); expect(r).toBeLessThanOrEqual(last); last = r; } expect(rate(DEEPEST)).toBeCloseTo(RATE, -3);
  });
  it('has waves only where there is fire', () => {
    for (let i = 0; i < 200; i++) { const c = crest(3 + i * 0.04, i, i * 0.7); expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); }
    expect(surface(DISC.in - 0.5, 1, 2, still)).toBeCloseTo(0); expect(surface(DISC.out + 0.5, 1, 2, still)).toBeCloseTo(0); expect(bigAt(5, { at: 5, high: 0.6 })).toBeCloseTo(0.6);
  });
  it('knows where along the river anything is', () => {
    for (const s of [0, 0.13, 0.46, 0.8, 1]) { const p = river(s, P()); expect(alongRiver(p.x, p.z)).toBeCloseTo(s, 5); expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(RIVER.from + 1e-9); }
  });
  it('climbs out all the way, and never back down', () => {
    let last = 0; for (let i = 0; i < 11; i++) { const p = climb(i, 11, 0.9, 0.42, P()), r = Math.hypot(p.x, p.z); expect(r).toBeGreaterThan(last); last = r; } expect(last).toBeGreaterThan(DISC.out);
  });
  it('goes on past the last hoop, for a wave that overtakes somebody slow', () => { for (const i of [10.5, 12]) { const p = climb(i, 11, 0.9, 0.42, P()); expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(12.5); } });
  it('says how long in words', () => { expect(span(1)).toBe('1 second'); expect(span(840)).toBe('14 minutes'); expect(span(13 * 3.156e7)).toBe('13 years'); expect(THROW.every((v, i) => !i || v > THROW[i - 1]!)).toBe(true); });
  it('leaves somebody at the Lamp however long one is gone', () => { expect(minder(0).age).toBe(9); expect(minder(40 * 3.156e7).own).toBe(true); expect(minder(400 * 3.156e7).own).toBe(false); });
});
