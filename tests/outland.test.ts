import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORMS, Peril, dayOf, faults, feastIn, formOf, pitchOf, strained, type Task } from '../src/universe/outland';
import type { PlanetType } from '../src/universe/types';
import { WELLS } from '../src/game/steads/outland/wells';
import { CAMP, CLIFF } from '../src/game/steads/outland/sand';
import { GLACIER, RIBS } from '../src/game/steads/outland/ice';
import { CANOPY, SILK } from '../src/game/steads/outland/toxic';
import { BASALT, CHAINS } from '../src/game/steads/outland/fire';

const ALL = { WELLS, CAMP, CLIFF, GLACIER, RIBS, CANOPY, SILK, CHAINS, BASALT };
describe('ways of living somewhere bad', () => {
  it('has at least two for every sort of world, and neighbours take turns', () => {
    for (const [type, l] of Object.entries(FORMS)) { expect(l!.length).toBeGreaterThan(1); for (const w of [1, 77, 90210]) { const got = Array.from({ length: l!.length }, (_, i) => formOf(type as PlanetType, w, i)); expect(new Set(got).size).toBe(l!.length); expect(formOf(type as PlanetType, w, l!.length)).toBe(got[0]); } }
  });
  it('warns before it hurts, and then stops', () => {
    const p = new Peril(5, 20, 30, 400), seen: string[] = []; for (let t = 0; t < 1200 && seen.length < 6; t += 0.25) { const s = p.step(0.25); if (s) seen.push(s); expect(p.k).toBeGreaterThanOrEqual(0); expect(p.k).toBeLessThanOrEqual(1); expect(p.due).toBeLessThanOrEqual(1); } expect(seen).toEqual(['warn', 'on', 'calm', 'warn', 'on', 'calm']);
    const q = new Peril(5, 20, 30, 400); q.raise(); expect(q.step(0.01)).toBe('warn'); q.raise(); let t = 0; while (q.state === 'warn') { q.step(0.5); t += 0.5; } expect(t).toBe(20);
  });
  it('puts itself off for somebody who is busy', () => { const p = new Peril(5, 20, 30, 100); let t = 0; while (t < 500) { p.hold(60); expect(p.step(1)).toBeNull(); t++; } });
  it('takes at least seven seconds of the worst to hurt, and wears off', () => { let k = 0, t = 0; while (k < 1) { k = strained(k, 1, 0.1); t += 0.1; } expect(t).toBeGreaterThan(7); for (let i = 0; i < 80; i++) k = strained(k, 0, 0.1); expect(k).toBe(0); });
  it('keeps a feast every so many days, and moves the camp', () => { for (let d = -20; d < 40; d++) { const f = feastIn(d, 7, 3); expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThan(7); const p = pitchOf(9, d); expect(p.now).not.toBe(p.was); expect(pitchOf(9, d + 2).was).toBe(p.now); } expect(feastIn(3, 7, 3)).toBe(0); expect(dayOf(950, 100)).toBe(9); });
});
describe('work', () => {
  it('can always be got through, and asked for by somebody who is there', () => {
    for (const [n, f] of Object.entries(ALL)) { expect(f.tasks.length, n).toBeGreaterThan(1); for (const t of f.tasks as readonly Task[]) { expect(faults(t)).toEqual([]); expect(t.steps.length).toBeGreaterThan(0); expect(t.pay).toBeGreaterThan(0); } expect(f.peril.warn, n).toBeGreaterThanOrEqual(20); expect(new Set(f.tasks.map((t) => t.id)).size).toBe(f.tasks.length); expect(f.lore.length).toBeGreaterThan(3); }
  });
  it('catches a way out that leads nowhere', () => { const t = { ...WELLS.tasks[0]!, steps: [{ text: 'x', secs: 3 }, { text: 'y', with: { role: 'head', line: '', pick: [{ label: 'a', reply: 'b', to: 9 }] } }] }; expect(faults(t).length).toBe(2); });
  it('is written the way the house writes', () => { for (const f of readdirSync('src/game/steads/outland')) { const s = readFileSync(`src/game/steads/outland/${f}`, 'utf8'); expect(s, f).not.toMatch(/—/); expect(s, f).not.toMatch(/n't\b|\b(it|that|there|he|she|we|you|they)'(s|re|ll|ve)\b/i); } });
});
