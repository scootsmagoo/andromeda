import { describe, expect, it } from 'vitest';
import { crash, dangerOf, decide, lifeOf, massOf, natureOf, words, type Body, type Kind, type Mind, type Sense } from '../src/universe/temperament';
import { genome, heritage, type Arche } from '../src/render/life-body';
import { Rng } from '../src/core/rng';

const ALL: Arche[] = ['dainty', 'heavy', 'colossus', 'stilt', 'cat', 'biped', 'ostrich', 'sprawler', 'hopper', 'scuttler', 'dome'];
const calm: Sense = { d: 50, hurt: false, hp: 1, left: 1, dark: false, awake: true, car: false, high: false, fright: 0, sated: false };
const mass = (a: Arche, s: number, seed = 3) => { const r = new Rng(seed); return massOf(genome(a, heritage(r), r), s); };
const each = (cb: (b: Body, seed: number) => void) => { for (const a of ALL) for (let s = 0; s < 60; s++) cb({ arche: a, size: a === 'colossus' ? 3.8 : 0.3 + (s % 9) * 0.2, hunts: a === 'cat' || (a === 'biped' && s % 2) ? 2.6 : 0 }, s * 7919); };

describe('temperament', () => {
  it('is the same every time', () => each((b, s) => expect(natureOf(s, b, 'wild')).toEqual(natureOf(s, b, 'wild'))));
  it('leaves most worlds alone', () => {
    let bad = 0, night = 0; for (let i = 0; i < 3000; i++) { const d = dangerOf(i * 131 + 5); if (d !== 'calm') bad++; if (d === 'night') night++; }
    expect(bad / 3000).toBeGreaterThan(0.33); expect(bad / 3000).toBeLessThan(0.5); expect(night / bad).toBeGreaterThan(0.15); expect(night / bad).toBeLessThan(0.35);
  });
  it('has nobody bold on a calm world, and somebody on the others', () => {
    each((b, s) => expect(natureOf(s, b, 'calm').bold).toBe(false));
    for (let s = 0; s < 200; s++) { expect(natureOf(s, { arche: 'cat', size: 1, hunts: 2.6, first: true, lush: true }, 'wild').bold).toBe(true); expect(natureOf(s, { arche: 'dome', size: 1, hunts: 0, first: true }, 'night').bold).toBe(true); }
  });
  it('deals every kind', () => { const got = new Set<Kind>(); each((b, s) => got.add(natureOf(s, b, 'wild').kind)); expect(got.size).toBe(7); });
  it('never has the peaceful start anything', () => each((b, s) => {
    for (const w of ['calm', 'wild', 'night'] as const) { const n = natureOf(s, b, w); if (!['docile', 'skittish', 'scavenger'].includes(n.kind)) continue;
      for (const d of [0, 1, 5, 20]) for (const hurt of [false, true]) for (const dark of [false, true]) for (const was of ['calm', 'watch', 'rout'] as Mind[]) expect(['calm', 'watch', 'rout']).toContain(decide(n, { ...calm, d, hurt, dark }, was)); }
  }));
  it('gives warning first, and means what the scanner says', () => each((b, s) => {
    const n = natureOf(s, b, 'wild'); expect(words(n)).toMatch(/\.$/); expect(words(n)).not.toMatch(/[!—]/);
    if (n.kind !== 'territorial' && n.kind !== 'defensive') return;
    expect(n.warn).toBeGreaterThan(n.strike); expect(decide(n, { ...calm, d: n.strike + 0.5 }, 'calm')).toBe('warn'); expect(decide(n, { ...calm, d: n.strike - 0.5 }, 'warn')).toBe('fight'); expect(words(n)).toContain(`${n.strike} m`);
  }));
  it('goes home when it has had enough, and by day if it is a night one', () => {
    const n = natureOf(5, { arche: 'cat', size: 1.2, hunts: 2.6, first: true, lush: true }, 'night'); n.kind = 'predator';
    expect(decide(n, { ...calm, d: 10 }, 'calm')).toBe('calm'); expect(decide(n, { ...calm, d: 10, dark: true }, 'calm')).toBe('fight'); expect(decide(n, { ...calm, d: 10, dark: true, hurt: true, hp: 0.05 }, 'fight')).toBe('rout'); expect(decide(n, { ...calm, d: 10, dark: true, sated: true }, 'calm')).toBe('calm');
  });
  it('weighs about what it looks like', () => {
    expect(mass('hopper', 0.35)).toBeLessThan(20); expect(mass('dainty', 1.3)).toBeGreaterThan(80); expect(mass('dainty', 1.3)).toBeLessThan(800); expect(mass('heavy', 1.8)).toBeGreaterThan(1200); expect(mass('colossus', 4)).toBeGreaterThan(15e3);
  });
  it('shares a crash out by weight', () => {
    const small = crash(1500, 10, 15, 0.4), mid = crash(1500, 300, 15, 1.3), big = crash(1500, 2500, 15, 1.9), giant = crash(1500, 40e3, 15, 4);
    expect(small.heavy).toBeLessThan(0.02); expect(small.harm).toBeGreaterThan(lifeOf(0.4)); expect(mid.what).toBe('down'); expect(big.heavy).toBeGreaterThan(0.6); expect(giant.what).toBe('nudge'); expect(giant.harm).toBe(0); expect(giant.heavy).toBeGreaterThan(0.95);
    // Limps away from a slow one, and not from a fast one.
    expect(crash(1500, 300, 5, 1.3).harm).toBeLessThan(lifeOf(1.3) * 0.6); expect(crash(1500, 300, 30, 1.3).harm).toBeGreaterThan(lifeOf(1.3));
    // Momentum comes out about even.
    expect(mid.heavy * 1500 * 15).toBeCloseTo((mid.dv / 1.15) * 300, 0);
  });
});
