import { describe, expect, it } from 'vitest';
import { AWAKE, LONG, REELS, check, fault, lengthOf, pack, unpack, type Clip } from '../src/universe/capital/voice/cut';
import { ROUND, SHOWS, onAir, until } from '../src/universe/capital/voice/programme';
import { freshVoice, mendVoice } from '../src/universe/capital/voice/save';
import { lies, rounds, seize, speech } from '../src/universe/capital/voice/games';

describe('the programme', () => {
  it('goes round, with something on at every moment', () => { const seen = new Set<string>(); for (let t = 0; t < ROUND * 2; t += 7) for (const m of ['firm', 'loose', 'free'] as const) { const n = onAir(t, m); seen.add(n.show); expect(n.beat.line.length).toBeGreaterThan(5); expect(n.t).toBeLessThan(n.secs); } expect(seen.size).toBe(SHOWS.length); expect(onAir(NaN, 'firm').show).toBe('news'); });
  it('knows how long until a show', () => { for (const s of SHOWS) for (const t of [0, 99, 400, 777]) expect(onAir(t + until(t, s.id) + 0.01, 'firm').show).toBe(s.id); });
});
describe('the cutting bench', () => {
  const good: Clip[] = [{ r: 0, a: 0, b: 1 }, { r: 1, a: 0, b: 5 }, { r: 2, a: 2, b: 5 }, { r: 5, a: 0, b: 1 }];
  it('lets the truth through in the middle', () => { expect(fault(good)).toBeNull(); expect(check(good)).toMatchObject({ pass: true, kind: 'true' }); });
  it('sees what comes first and what comes last', () => { expect(check([good[2]!, good[0]!, good[1]!])).toMatchObject({ pass: false, at: 0 }); expect(check([good[0]!, good[3]!, good[1]!, { r: 3, a: 4, b: 5 }])).toMatchObject({ pass: false }); expect(AWAKE).toBeLessThan(LONG); });
  it('passes his own', () => { const his = REELS.slice(0, 4).map((_, r) => ({ r, a: 0, b: 1 })); expect(check(his)).toMatchObject({ pass: true, kind: 'his' }); expect(lengthOf(his)).toBe(8); expect(fault(his)).toContain('short'); });
  it('packs and mends', () => { expect(unpack(pack(good))).toEqual(good); expect(unpack([NaN, 5000, 'x', 3.5])).toEqual([]); expect(mendVoice({ c: 'x', s: 9, k: [3, 'a', 'a'], n: { a: NaN, b: 2 }, st: -4, q: 7 } as never)).toEqual({ ...freshVoice(), k: ['a'], n: { b: 2 } }); });
});
describe('games', () => {
  it('asks five questions with an answer', () => { const r = rounds(7); expect(r.length).toBe(5); expect(r.some((q) => q.straight)).toBe(true); expect(r.some((q) => !q.straight)).toBe(true); });
  it('can be won and lost at the speech', () => { let a = speech(3); for (let t = 0; t < 200 && !a.over; t += 0.1) { a.step(0.1); const q = [...a.up][0]; if (q) a.mend(q[0]); } expect(a.over).toBe('well'); a = speech(3); for (let t = 0; t < 200 && !a.over; t += 0.1) a.step(0.1); expect(a.over).toBe('badly'); });
  it('offers one comment of three that will pass', () => { for (let i = 0; i < 40; i++) expect(lies(i).filter((q) => q.ok).length).toBe(1); });
});

describe('the transmitter', () => {
  const aim = (G: ReturnType<typeof seize>) => { for (let t = 0; t < 400 && G.phase === 'aim'; t++) { G.step(0.1); G.d.forEach((_, i) => Math.abs(G.d[i]!.a) < 0.1 && G.stop(i)); } };
  it('can be lined up, and held by somebody who is quick', () => { for (let s = 1; s < 30; s++) { const G = seize(s); aim(G); expect(G.phase).toBe('hold'); let busy = 0; while (G.phase === 'hold') { G.step(0.1); if (G.cut) G.mend(); const i = G.d.findIndex((q) => q.slip > 0); if (i >= 0 && (busy += 0.1) > 4.5) { G.fix(i); busy = 0; } } expect(G.phase).toBe('won'); } });
  it('is lost by somebody who only stands there', () => { for (let s = 1; s < 30; s++) { const G = seize(s); aim(G); for (let t = 0; t < 900 && G.phase === 'hold'; t++) G.step(0.1); expect(G.phase).toBe('lost'); } });
  it('jams when it is stopped in the wrong place', () => { const G = seize(4); G.d[0]!.a = 1; expect(G.stop(0)).toBe(false); expect(G.d[0]!.jam).toBeGreaterThan(0); });
});
