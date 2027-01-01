import { Rng } from '../src/core/rng';
import { Trail, about, drinks, notices, straggler, toward, trek } from '../src/universe/lair-wild';
import { describe, expect, it } from 'vitest';
import { Clay } from '../src/render/life-plans/kit/clay';
import { Pose, Stance } from '../src/render/life-plans/kit/pose';
import type { GiantHide, GiantShape, Part } from '../src/render/steads/lair-body';
import { grasperParts, grasperShape } from '../src/render/steads/lair-grasper';
import { motherParts, motherShape } from '../src/render/steads/lair-mother';
import { mothParts, mothShape } from '../src/render/steads/lair-moth';
import { singerParts, singerShape } from '../src/render/steads/lair-singer';
import { sitterParts, sitterShape } from '../src/render/steads/lair-sitter';
import { sleeperParts, sleeperShape } from '../src/render/steads/lair-sleeper';
import { stokerParts, stokerShape } from '../src/render/steads/lair-stoker';
import { swimmerParts, swimmerShape } from '../src/render/steads/lair-swimmer';
import { tenantParts, tenantShape } from '../src/render/steads/lair-tenant';
import { backAt, walkerParts, walkerShape } from '../src/render/steads/lair-walker';
import { GIANTS, giantAt, heard, hillAt, mendDeeds, phrase } from '../src/universe/lair';
import type { PlanetType } from '../src/universe/types';

const hide: GiantHide = { a: [0.2, 0.2, 0.2], b: [0.1, 0.1, 0.1], belly: [0.4, 0.4, 0.3], glow: [0.2, 0.8, 1], flush: [1, 0.3, 0.1], pattern: 0, wide: 8, strong: 0.5, cover: [0.2, 0.3, 0.1], lies: 0.4, seed: 0.3 };
const ALL: [string, GiantShape, Part[], number, number][] = [['walker', walkerShape(hide, 7), walkerParts, 30, 90], ['moth', mothShape(hide), mothParts, 15, 70], ['singer', singerShape(hide), singerParts, 15, 70], ['sleeper', sleeperShape(hide), sleeperParts, 15, 70], ['stoker', stokerShape(hide), stokerParts, 30, 80], ['swimmer', swimmerShape(hide), swimmerParts, 100, 105], ['tenant', tenantShape(hide), tenantParts, 15, 60], ['sitter', sitterShape(hide), sitterParts, 15, 80], ['mother', motherShape(hide, false), motherParts, 15, 80], ['grasper', grasperShape(hide, [0.1, 0.2, 0.05]), grasperParts, 60, 120]];
describe('who lives where', () => {
  it('never puts the same giant twice on one world, and always the same ones', () => { for (const type of ['terran', 'ocean', 'desert', 'ice', 'toxic', 'molten', 'barren', 'exotic'] as PlanetType[]) for (let seed = 1; seed < 60; seed++) { const d = { seed, type, atmosphere: type === 'barren' ? null : ({} as never) }; const a = giantAt(d, 0), b = giantAt(d, 1); if (type !== 'molten') expect(a).not.toBe(b); expect(giantAt(d, 0)).toBe(a); } });
  it('finds a home for every one of them', () => { const seen = new Set<string>(); for (const type of ['terran', 'ocean', 'desert', 'ice', 'toxic', 'molten', 'barren', 'exotic'] as PlanetType[]) for (let seed = 1; seed < 80; seed++) seen.add(giantAt({ seed, type, atmosphere: type === 'barren' ? null : ({} as never) }, 0)); expect([...seen].sort()).toEqual([...GIANTS].sort()); });
});
describe('what has been done is kept, and mended', () => { it('throws out what it does not know', () => { expect(mendDeeds({ a: { slair0: 'friend', x: 'eaten' }, b: 3, c: null })).toEqual({ a: { slair0: 'friend' } }); expect(mendDeeds('no')).toEqual({}); }); });
describe('tunes', () => { it('get longer and never repeat a note at once', () => { for (let s = 1; s < 40; s++) for (let r = 0; r < 3; r++) { const p = phrase(s, r); expect(p).toHaveLength(3 + r); p.forEach((n, i) => { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThan(5); if (i) expect(n).not.toBe(p[i - 1]); }); } }); it('are heard note by note', () => { expect(heard([1, 2, 3], [1, 2])).toBe(2); expect(heard([1, 2, 3], [1, 3])).toBe(-1); }); });
describe('the hill', () => { const H = { x: 0, z: 0, R: 92, h: 42, way: 0, top: 15, seed: 3 }; it('can be walked up on its easy side, and is nowhere outside itself', () => { let most = 0; for (let r = 0; r < 91; r++) most = Math.max(most, Math.abs(hillAt(H, 0, r) - hillAt(H, 0, r + 1))); expect(most).toBeLessThan(0.95); expect(hillAt(H, 0, 93)).toBe(0); expect(hillAt(H, 0, 0)).toBeGreaterThan(38); }); });
describe('bodies', () => {
  for (const [name, s, parts, lo, hi] of ALL) it(`${name} hangs together`, () => {
    for (const q of parts) { expect(q.bone).toBeLessThan(s.bones.length); for (const p of [q.a, q.b]) for (const v of p) expect(Number.isFinite(v)).toBe(true); } expect(parts.some((q) => q.soft > 1.5)).toBe(true); const P = new Pose(s.bones); expect(P.m.every(Number.isFinite)).toBe(true);
    const c = new Clay(true, hide.a); s.build(c); const g = c.fire(s.cell * 1.15); let r = g.next(); while (!r.done) r = g.next(); r.value.computeBoundingBox(); const b = r.value.boundingBox!, size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) * s.size; expect(size).toBeGreaterThan(lo); expect(size).toBeLessThan(hi * 1.15); const B = r.value.getAttribute('aBone').array; for (let i = 0; i < B.length; i += 4) { expect(B[i]!).toBeLessThan(s.bones.length); expect(B[i + 1]!).toBeLessThan(s.bones.length); } const p = r.value.getAttribute('position').array; for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i]!)) throw new Error(`not a number in ${name}`);
  });
  it('the back of the one that walks ends where the shell does', () => { expect(backAt(0, 0, 1)).toBeGreaterThan(2); expect(backAt(3, 0, 1)).toBeNull(); });
  it('a stance keeps its numbers numbers', () => { const S = new Stance(); S.dt = 0.05; for (let i = 0; i < 50; i++) expect(Number.isFinite(S.spring(0, 1, 2))).toBe(true); });
});

describe('ordinary animals', () => {
  it('say where things are', () => { expect(toward(0, 1)).toBe('north'); expect(toward(1, 0)).toBe('east'); expect(toward(-1, -1)).toBe('south-west'); expect(about(7)).toBe('5 m'); expect(about(233)).toBe('240 m'); expect(about(2310)).toBe('2.3 km'); });
  it('drink when the sun is low', () => { expect(drinks(0.1)).toBe(true); expect(drinks(0.6)).toBe(false); expect(drinks(-0.3)).toBe(false); });
  it('keep a lookout that can be crept up on', () => { expect(notices(10, 0, 0, false)).toBeGreaterThan(notices(40, 0, 0, false)); expect(notices(40, 0, 1, false)).toBeLessThan(notices(40, 0, 0, false)); expect(notices(20, 3, 0, false)).toBe(0); expect(notices(60, 0, 0, true)).toBe(0); });
  it('walk to the pole in spring and back in autumn', () => { const a = trek('spring', 0.5, 9)!, b = trek('autumn', 0.5, 9)!; expect(Math.cos(a)).toBeGreaterThan(0.8); expect(Math.cos(b)).toBeLessThan(-0.8); expect(Math.cos(trek('spring', -0.5, 9)!)).toBeLessThan(-0.8); expect(trek('summer', 0.5, 9)).toBe(null); });
  it('never lose a calf', () => { const w = (x: number, s: number, lame = 0) => ({ x, z: 0, s, lame }); expect(straggler([w(0, 1), w(1, 1), w(30, 0.5)], 1)).toBe(0); expect(straggler([w(0, 1), w(9, 1), w(2, 1, 5)], 1)).toBe(2); expect(straggler([w(0, 0.5)], 1)).toBe(-1); });
  it('leave trails that get where they went', () => { const t = new Trail(10, 20, 310, -140, new Rng(4)); const a = t.at(0), b = t.at(t.long); expect(Math.hypot(a.x - 10, a.z - 20)).toBeLessThan(0.01); expect(Math.hypot(b.x - 310, b.z + 140)).toBeLessThan(0.01); for (let s = 0; s < t.long - 1; s += 7) { const p = t.at(s), q = t.at(s + 0.1); expect(Math.cos(Math.atan2(q.x - p.x, q.z - p.z) - p.head)).toBeGreaterThan(0.99); expect(t.near(p.x, p.z).d).toBeLessThan(30); } });
});
