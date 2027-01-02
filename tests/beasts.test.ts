import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { genome, heritage, type Arche } from '../src/render/life-body';
import { Bucking, FOODS, MOST, buckingFor, cannotStand, carries, freshStable, mendStable, mindOf, nerveAfter, pacesOf, startles, suggestName, tastesOf, temperOf, trustAfter, trustWord, type BeastSave } from '../src/universe/beasts';

const KINDS: Arche[] = ['dainty', 'heavy', 'colossus', 'stilt', 'cat', 'biped', 'ostrich', 'sprawler', 'hopper', 'scuttler', 'dome'];
const body = (a: Arche, seed = 5) => { const r = new Rng(seed); return genome(a, heritage(r), r); };
const one = (id: number, more: Partial<BeastSave> = {}) => ({ id, name: 'Hob', species: 'x', note: '', build: { kind: 'ground', spec: { g: body('heavy'), seed: 3 } }, size: 1.7, ph: 0.3, shade: 0.4, seed: 77, temper: 'greedy', tastes: tastesOf(77), trust: 0.5, hp: 1, full: 1, sleek: 1, from: { world: 'w', type: 'terran', tempK: 290, star: 's' }, at: { in: 'ship' }, follow: true, tack: { straps: true, saddle: true, bags: false, lamp: false, blanket: 2 }, far: 10, since: 0, dig: 0, ...more }) as unknown as BeastSave;

describe('who they are', () => {
  it('is the same every time, and not the same for everybody', () => {
    const all = Array.from({ length: 60 }, (_, i) => temperOf(i));
    expect(all).toEqual(Array.from({ length: 60 }, (_, i) => temperOf(i)));
    expect(new Set(all).size).toBe(5);
    expect(suggestName(4, [suggestName(4)])).not.toBe(suggestName(4));
  });
  it('always loves something, and turns something down', () => {
    for (const world of ['terran', 'ocean', 'ice', 'toxic', 'desert', 'exotic']) for (let s = 0; s < 40; s++) {
      const t = tastesOf(s, { world, hunts: s % 3 === 0 }), v = FOODS.map((f) => t[f]);
      expect(v.filter((x) => x === 2)).toHaveLength(1); expect(v.filter((x) => x >= 1).length).toBeGreaterThanOrEqual(3); expect(v).toContain(-1);
    }
  });
});

describe('getting near one', () => {
  const go = (speed: number, front = 1, armed = false, secs = 14) => { let n = 0, d = 20; for (let t = 0; t < secs; t += 0.05) { d = Math.max(1.5, d - speed * 0.05); n = nerveAfter(n, 0.05, { d, shy: 12, speed, front, armed, bond: 0, jumpy: 1 }); if (n >= 1) return 9; } return n; };
  it('minds running, and guns, and being crept up on', () => { expect(go(6)).toBe(9); expect(go(0.8, 1, true)).toBe(9); expect(go(1, -1)).toBeGreaterThan(go(1)); });
  it('does not mind patience', () => { expect(go(0.9)).toBeLessThan(0.7); expect(mindOf(nerveAfter(0.9, 4, { d: 3, shy: 12, speed: 0, front: 1, armed: false, bond: 0, jumpy: 1 }))).toBe('easy'); });
});

describe('staying on', () => {
  const ride = (seed: number, hard: number, late: number, on = true) => { const b = new Bucking(seed, 7, hard), q: number[] = []; while (!b.thrown && !b.done) { q.push(b.lean + 0.3 * b.throwing); const s = q[Math.max(0, q.length - 1 - late)]!; b.step(1 / 60, on && Math.abs(s) > 0.1 ? -Math.sign(s) : 0); } return b.done; };
  const share = (f: (s: number) => boolean) => Array.from({ length: 60 }, (_, i) => f(i + 1)).filter(Boolean).length / 60;
  it('is hardly ever done by doing nothing', () => expect(share((s) => ride(s, 1, 0, false))).toBeLessThan(0.1));
  it('can be done by somebody a quarter of a second slow', () => expect(share((s) => ride(s, 0.85, 15))).toBeGreaterThan(0.7));
  it('goes the same way for the same seed', () => { const a = new Bucking(9, 7, 1), b = new Bucking(9, 7, 1); for (let i = 0; i < 90; i++) { a.step(1 / 60, 0); b.step(1 / 60, 0); } expect(a.lean).toBe(b.lean); });
  it('is worse on something fierce', () => { const o = { size: 1.5, bond: 0.6, temper: 'brave', again: false } as const; expect(buckingFor({ ...o, fierce: true }).hard).toBeGreaterThan(buckingFor({ ...o, fierce: false }).hard); });
});

describe('trust', () => {
  it('comes with kindness, more slowly towards the end, and never leaves the scale', () => {
    let t = 0.1; const first = trustAfter(t, 'loved', 'greedy') - t; for (let i = 0; i < 200; i++) t = trustAfter(t, 'fed', 'dreamy'); expect(t).toBe(1); expect(1 - trustAfter(0.97, 'loved', 'greedy')).toBeLessThan(first);
    for (let i = 0; i < 400; i++) t = trustAfter(t, 'scared', 'dreamy'); expect(t).toBe(0); expect(trustWord(0)).not.toBe(trustWord(1));
  });
  it('is what stops one bolting at a bang', () => { expect(startles(1, 'dreamy')).toBeLessThan(0.05); expect(startles(0.1, 'nosy')).toBeGreaterThan(startles(0.1, 'brave')); });
});

describe('what they can do', () => {
  it('goes at the speed of something worth riding, whatever its shape', () => {
    for (const a of KINDS) for (const size of [1, 1.7, 3, 4.6]) { const p = pacesOf(body(a, size * 10), size, 3); expect(p.gallop).toBeGreaterThanOrEqual(12); expect(p.gallop).toBeLessThanOrEqual(25); expect(p.walk).toBeLessThan(p.trot); expect(p.trot).toBeLessThan(p.gallop); expect(p.climb).toBeGreaterThan(0.8); }
  });
  it('is not a rabbit', () => { expect(carries(body('hopper'), 0.4)).toBe(false); expect(carries(body('heavy'), 1.8)).toBe(true); });
  it('knows where it cannot go', () => {
    const f = { world: 'w', type: 'terran', tempK: 290, star: 's' };
    expect(cannotStand(f, { type: 'barren', tempK: 290, atmosphere: null })).toBeTruthy(); expect(cannotStand(f, { type: 'ocean', tempK: 180, atmosphere: {} })).toBeNull(); expect(cannotStand(f, { type: 'ice', tempK: 120, atmosphere: {} })).toMatch(/cold/); expect(cannotStand(f, { type: 'molten', tempK: 900, atmosphere: {} })).toBeTruthy();
  });
});

describe('what is written down', () => {
  it('comes back as it went in', () => {
    const s = freshStable(); s.list.push(one(4), one(6, { at: { in: 'world', star: 's', planet: 2, dir: [0, 1, 0], home: true } })); s.next = 7; s.known.x = { berry: 2 };
    expect(mendStable(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it('takes an old save, half a save, and nonsense', () => {
    expect(mendStable(undefined)).toEqual(freshStable());
    const m = mendStable({ list: [one(3, { temper: 'smug' as never, tack: undefined, trust: 7, name: '' }), null, { id: 9 }, one(5, { size: 0 })] as never });
    expect(m.list).toHaveLength(1); expect(m.list[0]!.trust).toBe(1); expect(m.list[0]!.temper).toBe(temperOf(77)); expect(m.list[0]!.name).toBeTruthy(); expect(m.list[0]!.tack.saddle).toBe(false); expect(m.next).toBe(4);
    expect(mendStable({ list: Array.from({ length: 9 }, (_, i) => one(i + 1)) }).list).toHaveLength(MOST);
  });
});
