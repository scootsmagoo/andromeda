import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Rng } from '../src/core/rng';
import { Plan } from '../src/render/inside-two-deck';
import { BLESS, Course, DICE, Dial, FACES, FAMILY, HOUSE, PAYS, SEEDS, Still, WHEEL, blessed, callOdds, card, chance, finish, lap, onBeat, quickPay, seedOf, sortPay, step, type Call } from '../src/game/towns/inside/two-play';

describe('what one can do in the rooms', () => {
  it('pays what the odds say, less a little, everywhere', () => {
    for (let s = 1; s < 60; s++) { const L = card(new Rng(s)); expect(L.reduce((n, q) => n + q.p, 0)).toBeCloseTo(1, 9); for (const q of L) { expect(q.p * q.pays).toBeLessThanOrEqual(HOUSE + 1e-9); expect(q.p * q.pays).toBeGreaterThan(0.84); } expect(new Set(L.map((q) => q.name)).size).toBe(5); }
    for (let n = 1; n <= FACES; n++) for (const up of [true, false]) { const p = chance(n, up); if (p > 0) expect(p * step(n, up)).toBeCloseTo(0.97, 9); else expect(step(n, up)).toBe(0); }
    for (const q of DICE) { let k = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (q.win(a, b)) k++; expect(k / 36).toBeCloseTo(q.p, 9); expect(q.p * q.pays).toBeGreaterThan(0.9); expect(q.p * q.pays).toBeLessThan(1); }
    for (const q of [{ kind: 'colour', n: 1 }, { kind: 'colour', n: 2 }, { kind: 'third', n: 1 }, { kind: 'third', n: 3 }, { kind: 'one', n: 7 }] as Call[]) expect(callOdds(q) * PAYS[q.kind]).toBeCloseTo((WHEEL - 1) / WHEEL, 9);
  });
  it('lets the comets win as often as it says, and brings them home in that order', () => {
    const L = card(new Rng(5)), r = new Rng(9), won = L.map(() => 0), N = 20000; for (let i = 0; i < N; i++) won[finish(L, r)[0]!]!++; L.forEach((q, i) => expect(won[i]! / N).toBeCloseTo(q.p, 1.6));
    const O = finish(L, new Rng(3)); expect([...O].sort()).toEqual([0, 1, 2, 3, 4]); const end = O.map((i) => lap(O, i, 1, 4)); for (let i = 1; i < 5; i++) expect(end[i]!).toBeLessThan(end[i - 1]!); expect(end[0]).toBeCloseTo(1, 3);
  });
  it('has seeds that go by the rule on the wall', () => {
    for (const q of SEEDS) { const want = q.stripe ? 'grain' : q.wing ? 'timber' : q.round ? 'fruit' : 'medicine', name = FAMILY[q.f]!.name.toLowerCase(); expect(`${name} ${want}`).toMatch(new RegExp(want === 'timber' ? 'timber|tree|wood' : want)); expect(q.says.length).toBeGreaterThan(8); } expect(new Set(SEEDS.map((q) => q.f)).size).toBe(4); expect(seedOf(3)).toBe(seedOf(3));
    for (let i = 1; i <= 8; i++) expect(sortPay(i).cr).toBeGreaterThanOrEqual(sortPay(i - 1).cr);
  });
  it('has every voice on the dial within reach of somebody careful', () => {
    let found = 0; const N = 300; for (let s = 1; s <= N; s++) { const d = new Dial(new Rng(s)); let lo = 1, hi = Dial.SIZE; void lo; void hi;
      // Somebody who listens: goes towards what is clearer, in smaller and smaller steps.
      let by = d.at < 30 ? 12 : -12; while (d.left > 0 && !d.found) { const e = d.turn(by); if (e < 0) by = -Math.sign(by) * (Math.abs(by) > 4 ? 4 : 1); else if (d.k > 0.7 && Math.abs(by) > 1) by = Math.sign(by) * (d.k > 0.95 ? 1 : Math.abs(by) > 4 ? 4 : 1); } if (d.found) found++; } expect(found / N).toBeGreaterThan(0.3);
  });
  it('takes the waters in one order only', () => {
    const c = new Course(); let t = 0; const soak = (w: 'hot' | 'cold' | 'warm', n: number) => { let last: unknown = null; for (let i = 0; i < n * 10; i++) { t += 0.1; last = c.tick(0.1, w, t) ?? last; } return last; };
    expect(soak('cold', 6)).toBe(null); expect(soak('hot', 10)).toBe('cold'); expect(soak('cold', 5)).toBe('warm'); expect(soak('warm', 8)).toBe('done');
    soak('hot', 10); for (let i = 0; i < 800; i++) { t += 0.1; if (c.tick(0.1, null, t) === 'late') { expect(c.stage).toBe('hot'); return; } } throw new Error('never late');
  });
  it('knows the beat, the reflex and the stillness', () => {
    expect(onBeat(1.04, 0.52)).toBeCloseTo(1); expect(onBeat(0.26, 0.52)).toBe(0); for (const [a, b] of [[200, 300], [300, 400], [400, 600], [600, 900]] as const) expect(quickPay(a)).toBeGreaterThan(quickPay(b));
    const s = new Still(2); let e = 0; for (let i = 0; i < 25 && !e; i++) e = s.tick(0.1, 1, 1, 3.14); expect(e).toBe(1); const q = new Still(2); q.tick(0.1, 0, 0, 3.1); expect(q.tick(0.1, 0, 0, -3.1)).toBe(0); expect(q.tick(0.1, 0.3, 0, 3.1)).toBe(-1);
  });
  it('counts so many holy cities and no more', () => { expect(blessed(undefined)).toBe(0); expect(blessed(['a'])).toBe(BLESS.each); expect(blessed(['a', 'b', 'c', 'd', 'e', 'f'])).toBe(BLESS.each * BLESS.most); });
});

describe('the walls', () => {
  const coat = { wall: [1, 1, 1], floor: [1, 1, 1], roof: [1, 1, 1], trim: [1, 1, 1] } as never, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const P = new Plan(); P.areas.push({ x: 0, z: 0, hx: 10, hz: 10, r: 10, h: 5, roof: 'dome', rise: 5, coat }, { x: 12, z: 0, hx: 3, hz: 1.4, h: 3, link: true, along: 'x', coat }, { x: 20, z: 0, hx: 6, hz: 6, h: 4, coat }); P.solid({ x: 0, z: 0, hx: 2, hz: 2, r: 2, b: 0, t: 3 }); P.solid({ x: 20, z: 3, hx: 1, hz: 0.5, a: 0.7, b: 0, t: 1 }); P.solid({ x: 0, z: -7, hx: 1, hz: 1, b: 0, t: 0.3 });
  it('keeps whoever wanders about inside, and out of the furniture', () => {
    const r = new Rng(2), p = V(5, 0, 0); let a = 0, far = 0; for (let i = 0; i < 60000; i++) { if (i % 40 === 0) a = r.range(-0.6, 0.6) + (r.chance(0.5) ? 0 : r.range(0, 6.28)); p.x += Math.cos(a) * 0.12; p.z += Math.sin(a) * 0.12; P.collide(p, 0.35); const f = P.floor(p.x, p.y, p.z); expect(f).not.toBeNull(); p.y = f!; far = Math.max(far, p.x); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(2.3); expect(P.areaAt(p.x, p.z)).toBeGreaterThanOrEqual(0); } expect(far).toBeGreaterThan(20);
  });
  it('stops a shot at the wall, the pillar and the roof', () => {
    expect(P.ray(V(5, 1, 0), V(-1, 0, 0), 50)!.d).toBeCloseTo(3, 2); expect(P.ray(V(0, 1, 5), V(0, 0, 1), 50)!.d).toBeCloseTo(5, 2); expect(P.ray(V(5, 1, 0), V(1, 0, 0), 50)!.d).toBeCloseTo(21, 1); expect(P.ray(V(5, 1, 0), V(0, 1, 0), 50)!.d).toBeCloseTo(4 + 5 * Math.sqrt(0.75), 1); expect(P.ray(V(5, 1, 0), V(0, 1, 0), 3)).toBeNull();
  });
});
