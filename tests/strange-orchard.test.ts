import { describe, expect, it } from 'vitest';
import { Arc, Ball, HOLE, Hoop, SPOT, WORLD, WORLDS, WORMHOLES, Within, off, turnTo, v } from '../src/game/strange/orchard/plan';
import { LEAP } from '../src/game/strange/orchard/pull';
import { HERE, grow } from '../src/game/strange/orchard/skeleton';
import { NAMES, TURNS } from '../src/game/strange/orchard/tale';

const balls = WORLDS.map((d) => new Ball(d)), dirs = Array.from({ length: 400 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 400, r = Math.sqrt(1 - y * y); return v(Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r); });

describe('the small worlds', () => {
  it('has at least ten, eight to sixty metres across, none of them touching', () => {
    expect(WORLDS.length).toBeGreaterThanOrEqual(12);
    for (const w of WORLDS) expect(w.R * 2).toSatisfy((d: number) => d >= 8 && d <= 60);
    for (const a of WORLDS) for (const b of WORLDS) if (a !== b) expect(v(...a.at).distanceTo(v(...b.at)) - a.R - b.R, `${a.id} and ${b.id}`).toBeGreaterThan(2.5);
  });
  it('can be crossed from the first to any other by jumps that are short enough', () => {
    const got = new Set(['step']), todo = [WORLD.step]; while (todo.length) { const a = todo.pop()!; for (const b of WORLDS) if (!got.has(b.id) && v(...a.at).distanceTo(v(...b.at)) - a.R - b.R < LEAP * 0.8) { got.add(b.id); todo.push(b); } } expect(got.size).toBe(WORLDS.length);
  });
  it('has ground everywhere, and an up that is one long', () => {
    const up = v(); for (const b of balls) for (const d of dirs) { const p = d.clone().multiplyScalar(b.def.R).add(b.c), f = b.floor(p); expect(Number.isFinite(f)).toBe(true); expect(Math.abs(f)).toBeLessThan(b.def.id === 'mountain' ? 14 : 5.5); expect(b.up(p, up).length()).toBeCloseTo(1, 5); b.setHeight(p, 3); expect(b.height(p)).toBeCloseTo(3, 4); }
  });
  it('keeps the places where things happen out of the water and off the cliffs', () => {
    for (const [id, k] of [['step', 'door'], ['step', 'gardener'], ['storm', 'catcher'], ['desert', 'twig'], ['desert', 'sphinx'], ['unripe', 'stump'], ['bruise', 'pip'], ['city', 'mayor'], ['mountain', 'climber']] as const) { const b = balls.find((x) => x.def.id === id)!, u = SPOT[k].clone().normalize(), h = b.ground(u); for (let a = 0; a < 6; a++) expect(Math.abs(b.ground(off(u, 0.6 / b.def.R, a)) - h), `${id} ${k}`).toBeLessThan(0.75); }
  });
  it('does not put the seed down a hole', () => { for (const w of WORMHOLES) expect(w.angleTo(SPOT.pip.clone().normalize()) * WORLD.bruise.R).toBeGreaterThan(1.3); });
});
describe('getting about', () => {
  it('sets down where it said it would, slowly enough to look at', () => {
    for (const a of balls) for (const b of balls) if (a !== b) { const p = b.c.clone().sub(a.c).setLength(a.def.R).add(a.c), e = b.land(p, v()), u = v(), w = v(), A = new Arc(p, a.up(p, u), e, b.up(e, w)); expect(A.at(0, v()).distanceTo(p)).toBeLessThan(1e-4); expect(A.at(1, v()).distanceTo(e)).toBeLessThan(1e-4); expect(u.angleTo(w) / A.secs).toBeLessThan(1.9); }
  });
  it('turns up over without a jerk, even when it is exactly upside down', () => {
    const a = v(0, 1, 0), b = v(0, -1, 0); let was = a.clone(), left = 9; for (let i = 0; i < 200 && left > 0; i++) { left = turnTo(a, b, 0.03, v(0, 0, 1)); expect(a.angleTo(was)).toBeLessThan(0.0301); expect(a.length()).toBeCloseTo(1, 6); was = a.clone(); } expect(a.angleTo(b)).toBeLessThan(1e-3);
  });
  it('has two sides to its hoop, and a down on both', () => { const h = new Hoop(WORLD.ring, v(0, 0, 0)), n = v(), m = v(); const p = v(17.4, 0, 0).applyQuaternion(h_q()), q = p.clone(); p.addScaledVector(tilt, 2); q.addScaledVector(tilt, -2); expect(h.up(p, n).dot(h.up(q, m))).toBeCloseTo(-1, 4); });
  it('has a way through the wall of the hollow one, from both sides', () => { const b = balls.find((x) => x.def.id === 'hollow')!, w = new Within(WORLD.hollow, b.c), p = SPOT.hole.clone().multiplyScalar(17).add(b.c); expect(b.floor(p)).toBeLessThan(-2); expect(w.floor(p)).toBeLessThan(-2); expect(w.gap(SPOT.hole.clone().multiplyScalar(17.5).add(b.c))).toBeLessThan(3); expect(HOLE * b.def.R).toBeGreaterThan(2); });
});
import * as THREE from 'three';
import { RING } from '../src/game/strange/orchard/plan';
const tilt = RING.tilt, h_q = () => new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), RING.tilt);

describe('the tree', () => {
  it('is the same tree every time, and leaves room for the worlds that are walked on', () => {
    const g = grow(); let r = g.next(); while (!r.done) r = g.next(); const T = r.value; expect(T.fruit.length).toBeGreaterThan(400); expect(T.blooms.length).toBeGreaterThan(300); for (const f of T.fruit) expect(f.p.distanceTo(HERE) - f.r).toBeGreaterThan(110); for (const L of T.limbs) for (const p of L.pts) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
  });
  it('has names to choose from, and a sun that takes a lap or two', () => { expect(new Set(NAMES).size).toBe(NAMES.length); expect(TURNS / (Math.PI * 2)).toBeLessThan(2); });
});
