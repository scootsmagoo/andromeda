import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Crash } from '../src/game/crash';
import { Elbows, type Near } from '../src/game/elbows';
import { Falls, type Folk } from '../src/game/falls';
import type { Footing } from '../src/game/footing';
import { Haul } from '../src/game/haul';
import { Patch } from '../src/game/kerbside';
import { covered, Nerves, type Nervous } from '../src/game/nerves';
import { RAG, Rag, Ragdoll, type RagWorld } from '../src/game/ragdoll';
import { Press } from '../src/game/steer';
import type { Walker } from '../src/game/walker';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), at = (r: Ragdoll, i: number) => r.at(i, V());
const body = (dv: THREE.Vector3, g = 9.8) => { const r = new Ragdoll(null, V(), V(0, 0, -1)); r.gravity = g; r.push(at(r, Rag.neck), dv, 0.5); return r; };
const go = (r: Ragdoll, secs: number, w: RagWorld, each?: () => void) => { for (let t = 0; t < secs; t += 1 / 60) { r.update(1 / 60, w); each?.(); } };
/** How far a joint is bent, radians: 0 is straight. */
const bend = (r: Ragdoll, a: number, b: number, c: number) => at(r, b).sub(at(r, a)).angleTo(at(r, c).sub(at(r, b)));

describe('a body', () => {
  const floors: [string, (x: number) => number][] = [['a kerb', (x) => (x > 0.7 ? -0.16 : 0)], ['stairs', (x) => (x < 0.5 ? 0 : -Math.min(8, Math.ceil((x - 0.5) / 0.3)) * 0.18)], ['a slope', (x) => -x * 0.3], ['a drop', (x) => (x > 1 ? -4 : 0)]];
  for (const [name, f] of floors) it(`stays above the ground on ${name}, and goes to sleep there`, () => {
    const r = body(V(4, 0, 0)); let deep = 0;
    go(r, 14, { floor: (x) => f(x) }, () => { for (let i = 0; i < RAG; i++) { const q = at(r, i), h = Math.min(f(q.x - 0.12), f(q.x), f(q.x + 0.12)); deep = Math.max(deep, h - q.y); } });
    expect(deep).toBeLessThan(0.03); expect(r.asleep).toBe(true);
    const was = Float64Array.from(r.p); go(r, 2, { floor: (x) => f(x) }); expect(r.p).toEqual(was);
  });
  it('has knees and elbows that only go so far', () => {
    let knee = 0, elbow = 0;
    for (const dv of [V(8, 2, 0), V(0, 0, -14), V(-3, 9, 5), V(12, 4, -9)]) { const r = body(dv); go(r, 8, { floor: () => 0 }); knee = Math.max(knee, bend(r, Rag.hiR, Rag.knR, Rag.ftR), bend(r, Rag.hiL, Rag.knL, Rag.ftL)); elbow = Math.max(elbow, bend(r, Rag.shR, Rag.elR, Rag.haR), bend(r, Rag.shL, Rag.elL, Rag.haL)); expect(at(r, Rag.head).distanceTo(at(r, Rag.pelvis))).toBeGreaterThan(0.4); }
    expect(knee).toBeLessThan(2.75); expect(elbow).toBeLessThan(2.75);
  });
  it('never gains anything on the way down', () => {
    const r = body(V(5, 1, 2)); go(r, 0.1, { floor: () => 0 }); let e = r.energy(), up = 0; const first = e;
    go(r, 6, { floor: () => 0 }, () => { const n = r.energy(); up = Math.max(up, n - e); e = n; });
    expect(up).toBeLessThan(first * 0.12); expect(e).toBeLessThan(first * 0.5);
  });
  it('takes its time about it on a moon', () => {
    const land = (g: number) => { const r = body(V(2, 3, 0), g); let t = 0; r.bump = 0; go(r, 12, { floor: () => 0 }, () => { if (at(r, Rag.pelvis).y > 0.4) t += 1 / 60; }); return t; };
    expect(land(1.6)).toBeGreaterThan(land(9.8) * 1.8);
  });
  it('is stopped by a wall, all of it', () => { const r = body(V(9, 1, 0)); let far = 0; go(r, 5, { floor: () => 0, collide: (p, rad) => { if (p.x > 1.5 - rad) p.x = 1.5 - rad; } }, () => { for (let i = 0; i < RAG; i++) far = Math.max(far, at(r, i).x); }); expect(far).toBeLessThan(1.56); });
});

function street() {
  const sim = new Crash(), patch = new Patch(); patch.lay(V(1, 2, -0.5).setLength(700000)); sim.gravity = 9.5; sim.ground = (_b, o) => { o[0] = o[1] = o[2] = 0; };
  const falls = new Falls(sim, patch, () => 0, () => {}), elbows = new Elbows(falls), near: Near[] = [];
  const person = (x: number, z: number, scale = 1): Folk => { const f: Folk = { p: patch.out(V(x, 0, z), V()), face: patch.way(V(0, 0, 1), V()), scale, here: 1, seed: near.length * 7 + 3 }; near.push({ f, x, y: 0, z }); return f; };
  const track = () => { for (const n of near) { patch.to(n.f.hit?.pos ?? n.f.p, V0); n.x = V0.x; n.y = V0.y; n.z = V0.z; } };
  /** The player goes along at `v`, pushed back by whoever is in the way. */
  const walk = (me: THREE.Vector3, v: THREE.Vector3, secs: number, each?: () => void) => { const out = V(); for (let t = 0; t < secs; t += 1 / 60) { me.addScaledVector(v, 1 / 60); track(); if (elbows.walk(1 / 60, me, near, near.length, out)) me.add(out); elbows.mix(near, near.length); falls.update(1 / 60); each?.(); } };
  return { falls, patch, elbows, near, person, walk, track };
}
const V0 = V();

describe('people in the way of the player', () => {
  const run = (v: number, scale = 1) => { const s = street(), f = s.person(0, 3, scale), me = V(); let near = 9; const seen = new Set<string>(); s.walk(me, V(0, 0, v), 3.6 / v + 0.6, () => { if (f.hit) seen.add(f.hit.stage); s.track(); if (!seen.has('fly')) near = Math.min(near, Math.hypot(s.near[0]!.x - me.x, s.near[0]!.z - me.z)); }); return { near, seen, f }; };
  it('give way to a stroll, stumble from a walk, and go down under a sprint', () => {
    const a = run(1.5); expect(a.near).toBeGreaterThan(0.3); expect(a.seen.has('fly')).toBe(false);
    const b = run(4.8); expect(b.seen.has('reel')).toBe(true); expect(b.near).toBeGreaterThan(0.25);
    const c = run(9.5); expect(c.seen.has('fly')).toBe(true); expect(c.f.hit!.harm).toBeLessThan(40);
  });
  it('children hop out of the way and are never so much as bruised', () => { const c = run(9.5, 0.6); expect(c.seen.has('fly')).toBe(false); expect(c.seen.has('reel')).toBe(false); expect(c.f.hit?.harm ?? 0).toBe(0); });
  it('stagger from a light blow and are felled by a heavy one', () => {
    const hit = (dmg: number, punch: number) => { const s = street(), f = s.person(0, 3), st: string[] = []; s.falls.strike(f, dmg, V(0.1, 1.25, 3), V(0, 0, punch), 0.3); for (let t = 0; t < 8; t += 1 / 60) { s.falls.update(1 / 60); const q = f.hit?.stage ?? 'none'; if (st.at(-1) !== q) st.push(q); } return st; };
    expect(hit(12, 2.6)).toEqual(expect.arrayContaining(['reel'])); expect(hit(12, 2.6)).not.toContain('fly'); expect(hit(85, 8)[0]).toBe('fly');
  });
  it('do not end up inside each other when they are heaped', () => {
    const s = street(), l = [s.person(0, 0), s.person(0.1, 0.1), s.person(-0.1, 0)]; l.forEach((f, i) => s.falls.strike(f, 80, V(0, 1.3, 0), V(1 - i, 0, 0.3), 0.5));
    s.walk(V(50, 0, 50), V(), 8);
    let least = 9; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) least = Math.min(least, at(l[i]!.hit!.rag!, 0).distanceTo(at(l[j]!.hit!.rag!, 0)));
    expect(least).toBeGreaterThan(0.12); expect(l.every((f) => Number.isFinite(f.hit!.rag!.p[0]!))).toBe(true);
  });
  it('can be dragged when they are past minding, and not before', () => {
    const s = street(), f = s.person(0, 1), h = new Haul(), P = { falls: s.falls, patch: s.patch }, me = V(0, 0, 0), w = { pos: s.patch.out(me, V()), soft: 1, dazed: false, swimming: false } as unknown as Walker;
    s.falls.strike(f, 20, V(0, 1.2, 1), V(0, 0, 4), 0.3); expect(h.reach(w, P)).toBeNull();
    s.falls.strike(f, 200, V(0, 1.2, 1), V(0, 0, 2), 0.3); for (let t = 0; t < 4; t += 1 / 60) s.falls.update(1 / 60);
    s.patch.to(f.hit!.pos, me).add(V(0.7, 0, 0)); s.patch.out(me, w.pos); const g = h.reach(w, P)!; expect(g).not.toBeNull(); h.grab(g, P);
    const from = at(f.hit!.rag!, 0); let high = 0, held = true;
    for (let t = 0; t < 4; t += 1 / 60) { me.x += 1.4 / 60; s.patch.out(me, w.pos); held &&= h.update(1 / 60, w, P); s.falls.update(1 / 60); if (t > 1) high = Math.max(high, at(f.hit!.rag!, 0).y); }
    expect(held).toBe(true); expect(w.soft).toBeLessThan(0.5); expect(at(f.hit!.rag!, 0).x - from.x).toBeGreaterThan(4); expect(high).toBeLessThan(0.55);
    h.drop(w); expect(w.soft).toBe(1); for (let t = 0; t < 5; t += 1 / 60) s.falls.update(1 / 60); expect(f.hit!.rag!.asleep).toBe(true);
  });
});

describe('people going round each other', () => {
  it('do not walk through anybody coming the other way', () => {
    const P = new Press(), p = [V(0, 0, -6), V(0.05, 0, 6)], d = [V(0, 0, 1), V(0, 0, -1)]; let least = 9; const lean = [0, 0];
    for (let t = 0; t < 9; t += 1 / 30) { P.begin(V(), UP); p.forEach((q, i) => P.add(i, i, q, d[i]!, 1.4, 0.27)); p.forEach((q, i) => { const r = d[i]!.clone().cross(UP); lean[i]! += (P.dodge(i, d[i]!, r, 1.4) - lean[i]!) * 0.15; q.addScaledVector(d[i]!.clone().addScaledVector(r, lean[i]! * 0.9).normalize(), 1.4 / 30); P.part(i, q, 0.03); }); least = Math.min(least, p[0]!.distanceTo(p[1]!)); }
    expect(p[0]!.z).toBeGreaterThan(4); expect(p[1]!.z).toBeLessThan(-4); expect(least).toBeGreaterThan(0.45);
  });
});

/** Flat ground with a street down the middle of it, 5 m wide, along z. */
const alley = { up: (_p: THREE.Vector3, o: THREE.Vector3) => o.copy(UP), height: (p: THREE.Vector3) => p.y, setHeight: (p: THREE.Vector3, h: number) => { p.y = h; }, floor: () => 0, collide: (p: THREE.Vector3, r: number) => { p.x = Math.min(2.5 - r, Math.max(r - 2.5, p.x)); } } as unknown as Footing;
describe('people who have been frightened', () => {
  const make = (seed: number, scale = 1): Nervous => ({ p: V((seed % 3) - 1, 0, 6 + (seed % 5)), face: V(0, 0, -1), scale, here: 1, seed, speed: 0, slot: seed });
  it('duck, then run along the street and not into the houses, then look, then come home', () => {
    const P = new Press(), N = new Nerves(alley, P), l = Array.from({ length: 12 }, (_, i) => make(i * 9 + 45)), home = l.map((p) => p.p.clone()), moods = new Set<string>(); N.onTrip = () => {};
    N.scare(V(0, 0, 0), 40); let wall = 0, far = 0;
    for (let t = 0, k = 0; t < 90; t += 1 / 30, k++) { N.tick(1 / 30); P.begin(V(), UP); for (const p of l) P.add(p.slot, p.slot, p.p, p.face, p.speed, 0.27); for (const p of l) { N.step(p, 1 / 30, k, true, true); if (p.nerve) moods.add(p.nerve.mood); wall = Math.max(wall, Math.abs(p.p.x)); far = Math.max(far, p.p.z); } }
    expect([...moods]).toEqual(expect.arrayContaining(['start', 'run', 'look', 'back'])); expect(wall).toBeLessThan(2.51); expect(far).toBeGreaterThan(20);
    l.forEach((p, i) => { expect(p.nerve ?? null, `${i}`).toBeNull(); expect(p.p.distanceTo(home[i]!)).toBeLessThan(0.6); });
  });
  it('put their hands up for a gun in the face, except children, who go', () => {
    const N = new Nerves(alley, new Press()), a = make(4), c = make(5, 0.6); a.p.set(0, 0, 4); c.p.set(0, 0, 4); N.gun = { p: V(), d: V(0, 0, 1) };
    N.step(a, 0.03, 1, true, true); N.step(c, 0.03, 1, true, true); expect(a.nerve!.mood).toBe('hands'); expect(c.nerve!.mood).toBe('run');
    expect(covered(N.gun, V(3, 0, 3), UP)).toBe(false); expect(covered(N.gun, V(0, 0, 12), UP)).toBe(false); expect(covered(N.gun, V(0, 0, -3), UP)).toBe(false);
  });
});
