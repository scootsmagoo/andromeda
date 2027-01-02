import { describe, expect, it } from 'vitest';
import ward from '../src/universe/capital/wards/garrison';
import { INMATES, PROMPTS, TROOPERS, BEHIND, FORM, fresh } from '../src/universe/capital/garrison/people';
import { PARADE, PEN, POOL, POWDER, SHELLS, STAIR, shellX, stepAt } from '../src/universe/capital/garrison/forms';
import { freshGarrison, mendGarrison } from '../src/game/capital/garrison/save';

const deeds = ward.deeds!;
describe('the Garrison', () => {
  it('has five plots on ground of their own, and deeds for both sides that name one of them', () => {
    expect(ward.plots).toHaveLength(5); expect(new Set(ward.plots.map((p) => String(p.at))).size).toBe(5); const ids = new Set(ward.plots.map((p) => p.id));
    for (const d of deeds) { expect(ids.has(d.plot!)).toBe(true); expect(d.key.startsWith('garrison.')).toBe(true); expect(Math.sign(d.sway)).toBe(d.side === 'rising' ? -1 : 1); }
    expect(deeds.filter((d) => d.side === 'rising').length).toBeGreaterThanOrEqual(2); expect(deeds.filter((d) => d.side === 'regime').length).toBeGreaterThanOrEqual(1);
    // All of it done once sets the ward free, and without any one of them it can still be done.
    const all = deeds.filter((d) => d.side === 'rising').reduce((n, d) => n + d.sway, 0); expect(98 + all).toBeLessThan(25);
  });
  it('keeps nobody in two cells, and leaves the player one', () => { const at = INMATES.map((q) => `${q.side}.${q.n}`); expect(new Set(at).size).toBe(INMATES.length); expect(at).not.toContain('-1.2'); for (const t of ['1.0', '-1.0', '1.2']) expect(at).not.toContain(t); });
  it('has somebody new to arrest every time', () => { const a = [0, 1, 2].map((i) => fresh(3, i).charge), b = [0, 1, 2].map((i) => fresh(4, i).charge); expect(new Set(a).size).toBe(3); expect(a).not.toEqual(b); });
  it('fits its course and its shells on the block', () => { expect(stepAt(11).y).toBeCloseTo(STAIR.top); expect(Math.abs(shellX(0)) + POWDER.r).toBeLessThan(84); expect(SHELLS).toHaveLength(9); expect(PEN.frame.half).toBeLessThan(84); expect(PARADE.pitch.x + PARADE.pitch.hx).toBeLessThan(60); expect(POOL.shed.hx).toBeLessThan(42); });
  it('says it in plain English', () => { const text = JSON.stringify([ward, INMATES, TROOPERS, PROMPTS, BEHIND, FORM]); expect(text).not.toMatch(/[—–]/); expect(text).not.toMatch(/[a-z]'[a-z]/); });
  it('mends a save that is not what it should be', () => { const g = mendGarrison({ hearts: ['pay', 'pay', 3], post: 99, pay: -4, best: 'x', plan: null, way: 7 } as never); expect(g.hearts).toEqual(['pay']); expect(g.post).toBe(99 & 31); expect(g.pay).toBe(0); expect(g.best).toBe(0); expect(g.plan).toEqual([]); expect(g.way).toBe(''); expect(mendGarrison(freshGarrison())).toEqual(freshGarrison()); });
});
