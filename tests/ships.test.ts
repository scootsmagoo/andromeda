import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { chartSeas, fixOf, fresh, sailingsFrom, shipsNear, type Seaways } from '../src/universe/seaways';
import { Decks, OWN, SPEC, deckY, polar } from '../src/universe/seaways-ships';
import { Fight, biteOf, fishesOf, going, still } from '../src/universe/seaways-sail';
import type { Stead } from '../src/universe/steads';

/** A round world with one wide continent in the way, and three harbours round it. */
const R = 1.2e6, H = (d: THREE.Vector3) => (Math.abs(d.y) < 0.5 && Math.abs(Math.atan2(d.z, d.x)) < 0.1 ? 80 : -60);
const stead = (x: number, y: number, z: number, turn: number, nth: number) => ({ id: `sharbour${nth}`, kind: 'harbour', nth, seed: 100 + nth, name: `Port ${nth}`, dir: new THREE.Vector3(x, y, z).normalize(), h: 1, turn, people: null }) as unknown as Stead;
let W: Seaways; const chart = () => { if (!W) { const g = chartSeas(5, R, H, [stead(1, 0, 0.14, 0, 0), stead(1, 0.05, -0.14, 0, 1), stead(1, 0.03, 0.3, 1, 2)]); let r = g.next(); while (!r.done) r = g.next(); W = r.value; } return W; };
describe('sea lanes', () => {
  it('join harbours round whatever is in the way, over water', () => { const w = chart(); expect(w.lines.filter((l) => l.legs.length > 1).length).toBeGreaterThan(0); for (const l of w.lines) for (const L of l.legs) for (const p of L.path.pts) expect(H(p)).toBeLessThan(0); });
  it('keep a timetable without a jump in it', () => { const w = chart(), a = fresh(), b = fresh(); for (const l of w.lines.slice(0, 5)) { const dt = 0.5; fixOf(w, l, 0, 0, a); for (let t = dt; t < Math.min(l.round, 9000); t += dt) { fixOf(w, l, 0, t, b); expect(a.dir.distanceTo(b.dir) * R, `${l.id} at ${t} ${b.state}`).toBeLessThan(0.5 * 22); expect(a.head.angleTo(b.head), `${l.id} ${l.trade} turns at ${t} of ${l.round} ${b.state} left ${b.left} out ${l.legs[0]!.path.far.slice(0,4)} long ${l.legs[0]!.path.long}`).toBeLessThan(0.25); a.dir.copy(b.dir); a.head.copy(b.head); } } });
  it('say on the board what the ships then do', () => { const w = chart(), f = fresh(); for (const t of [0, 1234, 98765]) for (const s of sailingsFrom(w, 0, t)) { fixOf(w, s.line, s.i, t + s.leaves - 1, f); expect(f.state).toBe('moored'); expect(f.port).toBe(0); fixOf(w, s.line, s.i, t + s.leaves + 1, f); expect(f.state).toBe('leaving'); } });
  it('know who is near without asking everybody', () => { const w = chart(), f = fresh(), p = w.ports[0]!.quay.up, t = 5000, got = new Set(shipsNear(w, p, 3000, t).map((s) => `${s.line.id}:${s.i}`)); for (const l of w.lines) for (let i = 0; i < l.ships; i++) if (fixOf(w, l, i, t, f).dir.distanceTo(p) * R < 2800) expect(got.has(`${l.id}:${i}`)).toBe(true); });
});
describe('decks', () => {
  it('can be stood on wherever somebody is put', () => { for (const f of Object.values(SPEC)) { const D = new Decks(f); for (const [x, z] of [f.gate, f.helm, f.bunk, f.rail1, ...f.crew.map((c) => [c.x, c.z] as const)]) { const y = Math.max(D.floor(x, deckY(f, z) + 0.3, z), D.floor(x, 9, z)); expect(y, `${f.kind} ${x} ${z}`).toBeGreaterThan(-0.2); } for (const [x, z] of [f.gate, f.bunk, f.rail1]) { const to = D.shove(x, deckY(f, z), z, 0.35); if (to) expect(Math.hypot(to[0] - x, to[1] - z), `${f.kind} ${x} ${z}`).toBeLessThan(0.45); } } });
  it('keep people in and swimmers out', () => { for (const f of Object.values(SPEC)) { const D = new Decks(f), w = f.B / 2; const a = D.shove(f.kind === 'proa' ? 3.4 : w * 0.98, deckY(f, 1), 1, 0.35); expect(a ? a[0] : 99, f.kind).toBeLessThan(f.kind === 'proa' ? 9 : w); const b = D.shove(-w * 0.9, -1, 1, 0.35); expect(b ? Math.abs(b[0]) : 0, f.kind).toBeGreaterThan(w * 0.9); } });
});
describe('a small boat', () => {
  it('goes best across the wind, and gets home against it', () => { const run = (off: number, o = OWN[0]!) => { const g = still(); for (let i = 0; i < 1200; i++) going(g, o, { helm: 0, haul: 1, engine: false, out: false }, off, 9, 1 / 30); return g.v; }; for (const o of OWN) { expect(run(1.7, o)).toBeGreaterThan(run(0.7, o)); expect(run(0.05, o)).toBeGreaterThan(2); } expect(polar(0)).toBe(0); });
  it('is flatter and quicker with somebody over the side', () => { const run = (out: boolean) => { const g = still(); for (let i = 0; i < 1200; i++) going(g, OWN[1]!, { helm: 0, haul: 1, engine: false, out }, 1.6, 12, 1 / 30); return g; }; expect(run(true).v).toBeGreaterThan(run(false).v); expect(run(true).lean).toBeLessThan(run(false).lean); });
});
describe('fish', () => {
  it('come in for somebody who pays attention, and not for somebody who only pulls', () => {
    let good = 0, bad = 0, n = 0; for (let s = 0; s < 12; s++) for (const f of fishesOf(s)) { n++; for (const wise of [true, false]) { const g = new Fight(f, f.kg[0], 16, s * 31 + f.seed); let r = 'on', t = 0; while (r === 'on' && t < 120) { r = g.step(1 / 30, wise ? g.strain < 0.8 : true, wise ? -Math.sign(g.run) : 0); t += 1 / 30; } if (r === 'landed') wise ? good++ : bad++; } }
    expect(good / n).toBeGreaterThan(0.93); expect(bad / n).toBeLessThan(0.75); expect(bad / n).toBeGreaterThan(0.1);
  });
  it('bite by the hour and the depth', () => { const all = fishesOf(3), r = new Rng(1); for (let i = 0; i < 200; i++) { const b = biteOf(all, r, false, 5); expect(b.f.night || b.f.deep).toBe(false); expect(b.kg).toBeGreaterThanOrEqual(Math.floor(b.f.kg[0] * 10) / 10 - 0.1); } });
  it('keeps feet on the outrigger\u2019s platform at both ends of it', () => {
    const d = new Decks(SPEC.proa), p = SPEC.proa.raised![0]!;
    for (const z of [p.z0 - 0.05, p.z1 + 0.05, p.z1 + 0.28]) { const to = d.shove(1.2, 1.02, z, 0.3); expect(to).not.toBeNull(); expect(d.floor(to![0], 1.1, to![1])).toBeGreaterThan(0.5); }
  });
});
