import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bend, carry, floorOf, Ground, hallBends, PASS, tunnel, UP, type Pass } from '../src/game/strange/house/ground';
import { along, ARC, DECK, fall, H, hallPlan, HALF, home, LEG, out, ROUND, solve } from '../src/game/strange/house/plan';
import { CORNER, LINEN, linenPlan, SHAFT, stairPlan, VOID } from '../src/game/strange/house/rooms';
import { Solid } from '../src/game/strange/house/solid';
import { courier, DINNER, next, reach, SHOTS, SHOUTS, speak, type Line } from '../src/game/strange/house/story';
import { spotOn, STARTS } from '../src/game/strange/house/spots';

const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]), boxes = hallPlan(), near = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
describe('the hall', () => {
  it('has six floors that are each other’s walls and ceilings', () => { for (let k = 0; k < 6; k++) { const p = [3, -7, 11] as [number, number, number]; expect(near(home(k, out(k, p)), p)).toBeLessThan(1e-9); expect(floorOf(V(out(k, [0, 1, 0])))).toBe(k); } });
  it('has a carpet with no gaps that comes back to where it began', () => { let a = along(0).p; for (let s = 0.25; s <= ROUND; s += 0.25) { const b = along(s).p, d = near(a, b); expect(d).toBeGreaterThan(0.2); expect(d).toBeLessThan(0.3); a = b; } expect(near(along(ROUND - 1e-6).p, along(0).p)).toBeLessThan(1e-3); });
  it('can be walked all the way round, always standing on something', () => {
    const S = new Solid(boxes), G = new Ground(S); G.bends = hallBends(); G.bends.forEach((b) => (b.open = true)); const p = V(along(2).p), seen = new Set<number>(), up = new THREE.Vector3();
    for (let s = 2; s < ROUND + 2; s += 0.08) { const q = along(s % ROUND); p.copy(V(q.p)); G.step(p, 1 / 60, () => {}); seen.add(G.down); const was = p.clone(); G.collide(p, 0.35); expect(p.distanceTo(was)).toBeLessThan(0.02); const h = G.height(p), f = G.floor(p); expect(Number.isFinite(f)).toBe(true); expect(Math.abs(h - f)).toBeLessThan(0.06); G.upAt(p, up); expect(up.dot(V(q.up))).toBeGreaterThan(0.99); G.setHeight(p, f); expect(p.distanceTo(V(q.p))).toBeLessThan(0.07); }
    expect(seen.size).toBe(6);
  });
  it('keeps people off corners with no carpet on them', () => { const G = new Ground(new Solid(boxes)); G.bends = hallBends(); const p = V(along(ARC + 4).p); G.collide(p, 0.35); const g = home(0, [p.x, p.y, p.z]); expect(g[0]).toBeGreaterThan(-H + 1.5); expect(G.floor(p)).toBeGreaterThan(-1000.5); });
  it('has a floor under every place anybody can be', () => { const S = new Solid(boxes), G = new Ground(S); G.bends = hallBends(); for (let k = 0; k < 6; k++) { G.set(k); for (let x = -21; x <= 21; x += 3) for (let z = -21; z <= 21; z += 3) for (const h of [1, 12, 30]) expect(G.floor(V(out(k, [x, h - H, z])))).toBeGreaterThan(-Infinity); } });
});
describe('things that fall', () => {
  const order = { clock: { at: 3, downs: [0, 1, 2, 3] }, piano: { at: 4, downs: [0, 1, 2, 3, 4] }, ball: { at: 5, downs: [0, 1, 2, 3, 4, 5] } } as const;
  it('can always be got home', { timeout: 60000 }, () => { for (const [id, o] of Object.entries(order)) { const w = solve(STARTS[id as 'clock'], spotOn(o.at), o.downs, boxes, 9); expect(w, id).not.toBeNull(); expect(w!.length, id).toBeGreaterThan(1); } });
  it('rest clear of each other, and never land in a wall', { timeout: 60000 }, () => {
    for (const [id, o] of Object.entries(order)) { const seen = new Map<string, readonly number[]>(), go = [STARTS[id as 'clock'] as [number, number, number]]; while (go.length && seen.size < 600) { const p = go.shift()!; for (const d of o.downs) { const q = fall(p, d, boxes, HALF), k = q.map((x) => x.toFixed(1)).join(); if (seen.has(k)) continue; seen.set(k, q); go.push(q); for (const c of q) expect(Math.abs(c)).toBeLessThanOrEqual(H - HALF + 0.01); } } expect(seen.size, id).toBeGreaterThan(3); }
    for (let i = 3; i < 6; i++) for (let j = i + 1; j < 6; j++) expect(near(spotOn(i), spotOn(j))).toBeGreaterThan(HALF * 2 + 0.5);
  });
  it('gets the wardrobe off the corner with the first cord', () => { const p = fall(STARTS.wardrobe, 0, boxes); expect(p[1]).toBeLessThan(-H + 2); });
});
describe('doors', () => {
  it('carry people from one mouth to the other the right way up', () => {
    const b = (k: number) => ({ at: V(out(k, [14.8, DECK - H, H])), into: V(out(k, [0, 0, 1])) }), A = b(0), B = b(3), q: Pass = { from: A.at, into: A.into, fromUp: 0, to: B.at, onto: B.into, toUp: 3, long: PASS.long, open: true, key: '' }, M = carry(q);
    expect(M.determinant()).toBeCloseTo(1, 6); const far = A.at.clone().addScaledVector(A.into, PASS.long).applyMatrix4(M); expect(far.distanceTo(B.at)).toBeLessThan(1e-6); expect(UP[0]!.clone().transformDirection(M).dot(UP[3]!)).toBeCloseTo(1, 6); expect(A.into.clone().transformDirection(M).dot(B.into)).toBeCloseTo(-1, 6);
  });
  it('have a floor all the way through', () => { const S = new Solid([...boxes, ...tunnel(V(out(0, [14.8, DECK - H, H])), V([0, 0, 1]), 0)]), G = new Ground(S); for (let z = 19; z < H + 7.5; z += 0.25) expect(G.floor(V([14.8, DECK - H + 0.05, z]))).toBeCloseTo(DECK - H, 1); });
});
describe('rooms', () => {
  it('has stairs that go up a turn at a time and never stop', () => {
    const G = new Ground(new Solid(stairPlan())), m = (VOID + SHAFT) / 2, p = V([m, 0.05, m]); let h = 0;
    for (let i = 0; i < 4; i++) { const a = CORNER[i]!, b = CORNER[(i + 1) % 4]!; for (let k = 0; k <= 80; k++) { p.set((a[0] + ((b[0] - a[0]) * k) / 80) * m, h + 0.05, (a[1] + ((b[1] - a[1]) * k) / 80) * m); const f = G.floor(p); expect(f - h).toBeLessThan(0.75); expect(f - h).toBeGreaterThan(-0.05); h = f; const was = p.clone(); G.collide(p.setY(h), 0.35); expect(Math.hypot(p.x - was.x, p.z - was.z)).toBeLessThan(0.05); } }
    expect(h).toBeCloseTo(12, 3);
  });
  it('has a way to the chest over the wall and the ceiling', () => {
    const G = new Ground(new Solid(linenPlan())); G.bends = [bend(0, 4, V([LINEN.half, 0, LINEN.at])), bend(4, 3, V([LINEN.half, LINEN.high, LINEN.at]))]; G.bends.forEach((b) => (b.open = true)); const p = V([0, 0, LINEN.at]), dir = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(0, 1, 0); let n = 0;
    while (n++ < 2000 && !(G.down === 3 && p.x < LINEN.chest[0] + 1.9)) { const was = up.clone(); p.addScaledVector(dir, 0.08); G.step(p, 1 / 60, () => {}); G.upAt(p, up); dir.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(was, up)); dir.addScaledVector(up, -dir.dot(up)).normalize(); G.collide(p, 0.35); G.setHeight(p, G.floor(p)); expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); }
    expect(G.down).toBe(3); expect(p.y).toBeCloseTo(LINEN.high, 1);
  });
});
describe('the story', () => {
  /** Does what it is told until dinner, or gives up. */
  const play = () => {
    const w = new Set<string>(), has = (x: string) => w.has(x), log: string[] = [];
    const visit = (say: (page: string) => Line) => { const seen = new Set<string>(), go = [''], take: string[] = []; while (go.length) { const p = go.pop()!; if (seen.has(p)) continue; seen.add(p); for (const r of say(p).replies) { if (r.does) take.push(r.does); if (r.to !== undefined) go.push(r.to); } } take.forEach((t) => w.add(t)); };
    for (let i = 0; i < 80 && !has('over'); i++) {
      const s = next(has); log.push(s.step); const n = reach(has);
      if (s.at === 'who') { w.add(`met${s.floor}`); visit((p) => speak(s.floor, p, has)); } else if (s.at === 'roll') { expect(s.floor).toBe(n); w.add(`c${n}`); } else if (s.at === 'cord') w.add(n === 1 ? 'wardrobe' : n === 2 ? 'c2' : 'clock').add(n === 3 ? 'c3' : 'x');
      else if (s.at === 'board') { if (n === 4) w.add('piano'); else w.add('gong').add('c5'); } else if (s.at === 'thing') { if (!has('wkey')) visit((p) => speak(3, p, has)); expect(has('wkey')).toBe(true); w.add('wound'); } else if (s.at === 'stand') { expect(has('cord')).toBe(true); w.add('cordfit'); } else if (s.at === 'door') { if (s.floor === 2) visit((p) => courier(p, has)); else { expect(has('lkey')).toBe(true); w.add('cloth'); } } else if (s.at === 'winder') { for (const q of ['parcel', 'cloth', 'lamp', 'c5']) expect(has(q)).toBe(true); w.add('over'); }
    }
    return { w, log };
  };
  it('gets to dinner by doing what the goal says', () => { const { w, log } = play(); expect(w.has('over'), log.slice(-3).join(' | ')).toBe(true); expect(log.length).toBeLessThan(40); });
  it('says everything plainly', () => {
    const bad = /[\u2014\u2013]/, words: string[] = [...SHOTS, ...DINNER.map((d) => d[1]), ...SHOUTS.map((s) => s[1])]; for (const s of [() => false, () => true]) for (let k = 0; k < 6; k++) for (const p of ['', 'house', 'carpet', 'bun', 'cords', 'key', 'cord', 'ball', 'lamp', 'cat']) { const l = speak(k, p, s); words.push(l.line, ...l.replies.map((r) => r.say)); expect(l.replies.length).toBeLessThanOrEqual(6); } for (const q of words) { expect(q).not.toMatch(bad); expect(q.length).toBeGreaterThan(2); }
    const dir = new URL('../src/game/strange/house/', import.meta.url); for (const f of readdirSync(dir)) expect(readFileSync(new URL(f, dir), 'utf8'), f).not.toMatch(/\u2014/);
  });
  it('is laid the whole way round', () => { expect(LEG * 6).toBeCloseTo(ROUND, 6); });
});
