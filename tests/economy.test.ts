import { describe, expect, it } from 'vitest';
import { Rng, hash32 } from '../src/core/rng';
import { BEST, CUT, Economy, freshLedger, feastIn, mendLedger, rankIn, yearAt, type Home, type HomeKind, type Ledger, type Now } from '../src/universe/economy';
import { PACE, along, due, freight, nearest, pairs, survey, trips, type Track } from '../src/universe/economy-routes';
import { GOODS, quote } from '../src/universe/trade';
import type { PlanetType } from '../src/universe/types';

const world = (seed: number, type: PlanetType = 'terran', n = 16, air = true) => {
  const r = new Rng(hash32(seed, 1)), kinds: HomeKind[] = !air ? ['moonbase'] : type === 'terran' || type === 'ocean' || type === 'exotic' ? ['village', 'village', 'harbour', 'city'] : ['outland', 'outland', 'city'];
  const homes: Home[] = Array.from({ length: n }, (_, i) => { const a = r.range(0, 0.3), b = r.range(0, 6.28), k = kinds[i % kinds.length]!; return { id: `s${k}${i}`, name: `Place ${i}`, kind: k, dir: { x: Math.sin(a) * Math.cos(b), y: Math.sin(a) * Math.sin(b), z: Math.cos(a) }, seed: r.seed(), people: null, tier: r.int(1, 3) as 1 | 2 | 3 }; });
  return new Economy({ seed, type, name: 'W', radius: 420e3, atmosphere: air ? {} : null }, homes);
};
const at = (clock: number): Now => ({ clock, day: 1.5 + clock / 2400 });
const WORLDS = ([['terran', true], ['ocean', true], ['desert', true], ['ice', true], ['toxic', true], ['molten', true], ['barren', false], ['exotic', true]] as const).map(([t, a], i) => world(1000 + i * 77, t, 16, a));

describe('what there is', () => {
  it('has about a dozen things, each made somewhere and missed somewhere', () => {
    for (const E of WORLDS) { expect(E.wares.length).toBeGreaterThanOrEqual(8); expect(E.wares.length).toBeLessThanOrEqual(12); for (const w of E.wares) expect(E.homes.some((h) => E.makes(h).includes(w)), w.id).toBe(true); for (const h of E.homes) { expect(E.makes(h).length).toBeGreaterThan(0); expect(E.lacks(h).length).toBeGreaterThan(0); expect(E.makes(h).some((w) => E.lacks(h).includes(w))).toBe(false); } expect(E.wares.some((w) => w.cls === 'cure')).toBe(true); expect(E.wares.some((w) => w.cls === 'food')).toBe(true); }
  });
  it('names two or three dozen things across all worlds', () => { const all = new Set<string>(); for (let s = 0; s < 40; s++) for (const t of ['terran', 'ocean', 'desert', 'ice', 'toxic', 'molten', 'barren'] as const) for (const w of world(s * 13 + 5, t, 12, t !== 'barren').wares) all.add(w.id); expect(all.size).toBeGreaterThan(28); });
  it('is the same for everybody', () => { const a = world(5), b = world(5), L = freshLedger(); for (const [i, h] of a.homes.entries()) for (const w of a.wares) expect(a.mid(h, w, at(9000), L)).toBe(b.mid(b.homes[i]!, b.ware[w.id]!, at(9000), L)); });
  it('is cheaper where it is made, and worth carrying', () => { for (const E of WORLDS) { const L = freshLedger(); let worth = 0; for (const h of E.homes) for (const w of E.makes(h)) { const top = E.better(w, h, at(5000), L, 1)[0]!; if (top.each > E.quote(h, w, 1, true, at(5000), L) * 1.25) worth++; } expect(worth).toBeGreaterThan(E.homes.length * 0.6); } });
});

describe('prices', () => {
  it('never jump', () => { const E = WORLDS[0]!, L = freshLedger(); for (const h of E.homes.slice(0, 6)) for (const w of E.wares) { let was = E.mid(h, w, at(0), L); for (let t = 20; t < 30000; t += 20) { const p = E.mid(h, w, at(t), L); expect(p).toBeGreaterThan(0); expect(Math.abs(p / was - 1), `${h.name} ${w.id} ${t}`).toBeLessThan(0.16); was = p; } } });
  it('settle again by themselves', () => { const E = WORLDS[1]!, L = freshLedger(), h = E.homes[0]!, w = E.wares[0]!, before = E.glut(h, w.id, at(100), L); E.move(h, w.id, 30, at(100), L); expect(E.glut(h, w.id, at(100), L)).toBeCloseTo(before + 30); expect(Math.abs(E.glut(h, w.id, at(100 + 7200), L))).toBeLessThan(1); });
  it('have a reason one can read', () => { for (const E of WORLDS) for (const h of E.homes) for (const w of E.wares) expect(E.reasons(h, w, at(4000), freshLedger())[0]!.why.length).toBeGreaterThan(4); });
  it('put nothing in anybody’s pocket for buying and selling again', () => {
    expect(BEST).toBeLessThan(CUT);
    for (const E of WORLDS) for (const h of E.homes) for (const w of E.wares) for (const n of [1, 3, 10, 40]) { const L = freshLedger(), now = at(3000), cost = E.quote(h, w, n, true, now, L, 9); E.move(h, w.id, -n, now, L); let back = 0; for (let i = 0; i < n; i++) { back += E.quote(h, w, 1, false, now, L, 9); E.move(h, w.id, 1, now, L); } expect(back).toBeLessThan(cost); const L2 = freshLedger(), got = E.quote(h, w, n, false, now, L2, 9); E.move(h, w.id, n, now, L2); expect(E.quote(h, w, n, true, now, L2, 9)).toBeGreaterThan(got); }
  });
  it('run out: somebody who carries everything everywhere in no time stops gaining', () => {
    for (const E of WORLDS.slice(0, 4)) { const L = freshLedger(), now = at(8000); let made = 0, last = 1, steps = 0; for (; steps < 6000; steps++) { let best = 0, go: (() => void) | null = null; for (const w of E.wares) { let lo = 1e9, hi = 0, a: Home | null = null, b: Home | null = null; for (const h of E.homes) { const q = E.quote(h, w, 1, true, now, L, BEST), s = E.quote(h, w, 1, false, now, L, BEST); if (q < lo) { lo = q; a = h; } if (s > hi) { hi = s; b = h; } } if (hi - lo > best && a && b) { best = hi - lo; const A = a, B = b; go = () => { E.move(A, w.id, -1, now, L); E.move(B, w.id, 1, now, L); }; } } if (!go) break; go(); made += best; last = best; } expect(steps).toBeLessThan(6000); expect(last).toBeLessThan(8); expect(made).toBeLessThan(60000); }
  });
  it('give no endless loop by way of the ports', () => { const E = WORLDS[0]!, L = freshLedger(), now = at(8000), port = { id: 'x/c0', key: 'c0', star: 'x', system: 'X', pos: [0, 0, 0] as [number, number, number], name: 'P', faction: 1, seed: 99, kind: 'city' as const, souls: 1e5 }; let steps = 0, glut: Record<string, number> = {}; for (; steps < 4000; steps++) { let best = 0, go: (() => void) | null = null; for (const g of GOODS) for (const h of E.homes) { const k = E.sellPort(h, g.id, 1, now, L) - quote(port, g, 1, true, now.clock, glut[g.id] ?? 0, 0.05); if (k > best) { best = k; go = () => { glut = { ...glut, [g.id]: (glut[g.id] ?? 0) - 1 }; E.move(h, `x:${g.id}`, 1, now, L); }; } } if (!go) break; go(); } expect(steps).toBeLessThan(700); });
});

describe('what goes on', () => {
  it('always has somebody in trouble somewhere, and it can be put right', () => { for (const E of WORLDS) { const L = freshLedger(), now = at(2700 * 7 + 900), c = E.crisis(now, L)!; expect(c).toBeTruthy(); const w = E.wares.find((q) => c.cls!.includes(q.cls))!, dear = E.mid(c.home!, w, now, L); L.relief[c.id] = c.want!; expect(E.crisis(now, L)).toBeNull(); expect(E.mid(c.home!, w, now, L)).toBeLessThan(dear * 0.7); } });
  it('tells the news in whole sentences', () => { for (const E of WORLDS) for (const t of [0, 5000, 12345, 40000]) for (const n of E.news(at(t), freshLedger())) expect(n.text).toMatch(/^[A-Z].*[.!?]$/); });
  it('knows when the feast is', () => { const c = WORLDS[0]!.culture; expect(feastIn(c, c.feast.on + 0.5)).toBe(0); expect(feastIn(c, c.feast.on + c.feast.every - 0.5)).toBeCloseTo(0.5); expect(yearAt({ seed: 4 }, 0.5, 100)).toBeGreaterThanOrEqual(0); });
});

describe('owning things', () => {
  it('a share pays, and not too well', () => { for (const E of WORLDS) for (const h of E.homes) { const L = freshLedger(), cost = E.shareCost(h, L)!; L.shares[h.id] = [1, 0, cost]; const hour = E.dividend(h, at(3600), L); expect(hour.paydays).toBe(6); expect(hour.due).toBeGreaterThan(cost * 0.08); expect(hour.due).toBeLessThan(cost * 0.9); expect(E.dividend(h, at(3600 * 400), L).paydays).toBe(36); } });
  it('hired hands earn their keep and do not make anybody rich', () => { const E = WORLDS[0]!; let n = 0; for (const [a, b] of pairs(E)) { const L = freshLedger(), w = E.load(a, b, at(0), L)!; const r = { a: a.id, b: b.id, ware: w.id, t: 0, paid: 0, who: 'X', trips: 0 }, q = E.tally(r, at(7200), L), H = E.haul(a, b); expect(q.trips).toBeGreaterThan(0); expect(q.pay).toBeLessThan(12000); expect(E.tally({ ...r, t: q.t }, at(7200), L).trips).toBe(0); if (q.pay > H.cost) n++; } expect(n).toBeGreaterThan(0); });
  it('mends a ledger out of anything', () => { for (const x of [null, 3, 'x', [], { glut: 4, routes: [null, { a: 1 }], rival: { bet: {} }, shares: { a: [1] }, robbed: 'no' }]) { const L = mendLedger(x); expect(L).toEqual(freshLedger()); } const L: Ledger = freshLedger(); L.guild = 60; L.glut['a/b'] = [1, 2]; L.rival.bet = { home: 'a', ware: 'b', n: 1, got: 0, by: 3, stake: 4 }; expect(mendLedger(JSON.parse(JSON.stringify(L)))).toEqual(L); expect(rankIn(L)).toBe(1); });
});

describe('tracks', () => {
  const lay = (E: Economy, sea = false): Track[] => pairs(E).map(([a, b]) => { const g = survey(a, b, { radius: 420e3, sea, low: -1e9, air: true, height: (x, y) => 30 + 60 * Math.sin(x * 900) * Math.cos(y * 700) - (sea && x > 0 ? 300 : 0) }); let r = g.next(); while (!r.done) r = g.next(); return r.value; });
  const E = WORLDS[0]!, list = lay(E);
  it('join everybody up, and go round the sea or over it', () => { for (const h of E.homes) expect(list.some((t) => t.a === h || t.b === h)).toBe(true); expect(list.some((t) => !PACE[t.train].air)).toBe(true); expect(lay(E, true).some((t) => t.train === 'airship')).toBe(true); });
  it('go from edge to edge in order', () => { for (const t of list) { expect(t.metres).toBeGreaterThan(0); for (let i = 1; i < t.run.length; i++) expect(t.run[i]).toBeGreaterThan(t.run[i - 1]!); const o = along(t, t.metres / 2, { p: { x: 0, y: 0, z: 0 }, on: { x: 0, y: 0, z: 0 } }); expect(Math.hypot(o.p.x, o.p.y, o.p.z)).toBeCloseTo(1); expect(nearest(t, o.p, 420e3).d).toBeLessThan(5); expect(nearest(t, o.p, 420e3).s).toBeCloseTo(t.metres / 2, -1); } });
  it('keep a timetable: the same journey a second later is a second further on', () => { for (const t of list) { const a = trips(t, 5000), b = trips(t, 5001); expect(a.length).toBeGreaterThan(0); for (const q of a) { const n = b.find((x) => x.id === q.id); if (!n || q.there) continue; expect(n.gone - q.gone).toBeLessThanOrEqual(PACE[t.train].v + 1e-6); expect(n.seed).toBe(q.seed); expect(n.from).toBe(q.from); } } });
  it('carry something from where it is made to where it is not', () => { const L = freshLedger(); for (const t of list) for (const q of trips(t, 7777).slice(0, 4)) expect(freight(E, q, 7777, L)!.n).toBeGreaterThan(0); expect(due(list, list[0]!.a, 5000).length).toBeGreaterThan(0); });
});
