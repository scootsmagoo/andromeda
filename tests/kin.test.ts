import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { shape, unpack } from '../src/render/figure-load';
import { Bone, Frame, gait, joints, pose, type Doing } from '../src/render/figure-pose';
import { Clay, PART, pull, sew, type V3 } from '../src/render/kin-clay';
import { HEADS } from '../src/render/kin-heads';
import { BODIES } from '../src/render/kin-parts';
import { kinSelf, wayOf } from '../src/render/kin';
import { KIN_LINES, kinTalk } from '../src/universe/kinlines';
import { COMMON, Passers, bustle, deckKin, WITHIN } from '../src/universe/passers';
import { PEOPLES, PEOPLE_IDS, kinCast, kinOf, type PeopleId } from '../src/universe/peoples';
import type { Block, CityLayout } from '../src/universe/citylayout';

const z = gunzipSync(readFileSync('src/assets/people.bin')), { meta, raw, moves } = unpack(z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) as ArrayBuffer), out = new Float32Array(23 * 12);
const at = (b: number) => [joints[b * 3]!, joints[b * 3 + 1]!, joints[b * 3 + 2]!] as const;
const all = PEOPLE_IDS.flatMap((p, k) => BODIES[p].map((B, n) => [`${p} ${n}`, B, k] as const));

describe('bodies of the peoples', () => {
  it.each(all)('%s stands, walks and sits on its own proportions', (_, B, k) => {
    const src = meta.bodies.find((b) => b.name === B.from)!; expect(src, B.from).toBeTruthy();
    const F = new Frame(pull(src.joints, B.build).joints), d = (o: Partial<Doing>): Doing => ({ phase: 0, speed: 0, idle: 0, luck: 0.3, time: 5, act: null, o: 0, head: 1, way: wayOf(k), ...o });
    pose(F, moves, d({}), out, 0); expect(out.every(Number.isFinite)).toBe(true);
    for (const b of [Bone.footR, Bone.footL]) expect(Math.abs(at(b)[1] - F.ankle)).toBeLessThan(0.03);
    expect(at(Bone.handR)[0]).toBeGreaterThan(0); expect(at(Bone.head)[1]).toBeGreaterThan(at(Bone.chest)[1]);
    const v = 1.3, round = gait(moves, F.leg, v, 0.3).round; expect(round).toBeGreaterThan(0.5);
    for (let i = 0; i < 12; i++) { pose(F, moves, d({ speed: v, phase: i / 12 }), out, 0); let low = 9; for (const b of [Bone.footR, Bone.footL, Bone.toeR, Bone.toeL]) low = Math.min(low, at(b)[1] - F.at[b * 3 + 1]!); expect(Math.abs(low)).toBeLessThan(0.05); }
    const act = new Float32Array(12); act[8] = 3; pose(F, moves, d({ act, chair: 0.55 / PEOPLES[PEOPLE_IDS[k]!].tall }), out, 0); expect(at(0)[1]).toBeLessThan(F.at[1]! + 0.02);
  });
  it.each(PEOPLE_IDS)('%s has a head in three sizes, within reason', (p) => {
    let last = 1e9;
    for (const l of [0, 1, 2]) {
      const c = new Clay(l); for (const _ of HEADS[p](c)); const t = c.I.length / 3; expect(t).toBeGreaterThan(60); expect(t).toBeLessThan(l === 0 ? 14000 : l === 1 ? 5000 : 1800); expect(t).toBeLessThan(last); last = t;
      expect(c.P.every(Number.isFinite) && c.N.every(Number.isFinite)).toBe(true); expect(Math.max(...c.I)).toBeLessThan(c.n);
      const box = new THREE.Box3(); for (let i = 0; i < c.P.length; i += 4) box.expandByPoint(new THREE.Vector3(c.P[i]!, c.P[i + 1]!, c.P[i + 2]!)); expect(box.max.y).toBeLessThan(0.45); expect(box.min.y).toBeGreaterThan(-0.3);
      if (l === 0) expect(c.P.some((x, i) => i % 4 === 3 && (x === PART.eye || x === PART.glow))).toBe(true);
    }
  });
  it.each(all)('%s is sewn with every normal pointing somewhere', (_, B) => {
    const m = meta.bodies.find((b) => b.name === B.from)!, src = { ...m, lods: m.lods.map((l) => shape(raw, m, l)) }, P = pull(src.joints, B.build), J = P.to as V3[]; let bare = 0;
    for (const l of [0, 1, 2]) {
      const c = new Clay(l); B.add(c, J, (_b, x, y, z) => [x, y, z], !!B.short); const run = sew(src as never, l, P, null, c, null); let r = run.next(); while (!r.done) r = run.next();
      const N = r.value.getAttribute('normal').array, A = r.value.getAttribute('aAt').array; for (let i = 0; i < N.length; i += 4) { if (!N[i] && !N[i + 1] && !N[i + 2]) bare++; } expect(Array.from(A).every(Number.isFinite)).toBe(true);
    }
    expect(bare).toBe(0);
  });
  it('come in sorts', () => { for (let k = 0; k < 8; k++) expect(new Set(Array.from({ length: 200 }, (_, i) => { const s = kinSelf(k, i * 7919 + 3); return `${s.body} ${s.sort}`; })).size).toBeGreaterThan(24); });
  it('casts go there and back', () => { for (const p of PEOPLE_IDS) expect(kinOf(kinCast(p))).toBe(p); expect(kinOf(255)).toBe(null); expect(kinOf(5)).toBe(null); });
  it('leaves feet on the floor when pulled about', () => { const J = meta.bodies[0]!.joints, P = pull(J, { thigh: [0.7, 1.6], shin: [0.7, 1.6], foot: [1.5, 1.2, 1.3] }); expect(P.to[17]![1]).toBeCloseTo(J[17]![1]! * 1.2, 5); expect(P.move(17, [0.2, 0, 0] as V3)[1]).toBeCloseTo(0, 5); });
});

describe('who goes by', () => {
  const town = (enclave: PeopleId | null, far = 9) => ({ style: 'brass', scheme: () => ({ purpose: 'bazaar', enclaves: enclave ? [{ people: enclave, face: 0, cx: 50, cy: 50, r: 2, name: 'x', key: 1 }] : [] }) }) as unknown as CityLayout & { far: typeof far };
  const block = (cx: number, inside: PeopleId | null) => ({ key: cx, face: 0, cx, cy: 50, zone: inside ? { civic: null, enclave: { people: inside, name: 'x' } } : null }) as unknown as Block;
  const share = (L: CityLayout, o: Block, f: (p: PeopleId | null) => boolean) => { const P = new Passers(L); let n = 0; for (let i = 0; i < 4000; i++) if (f(P.who(o, i * 2654435 + 11))) n++; return n / 4000; };
  it('is mostly the people whose quarter it is, inside it', () => { const s = share(town('nuumi'), block(50, 'nuumi'), (p) => p === 'nuumi'); expect(s).toBeGreaterThan(WITHIN - 0.03); expect(s).toBeLessThan(0.86); });
  it('thins out round it', () => { const s = [53, 54, 55, 60].map((x) => share(town('nuumi'), block(x, null), (p) => p === 'nuumi')); expect(s[0]).toBeGreaterThan(s[1]!); expect(s[1]).toBeGreaterThan(s[2]!); expect(s[2]).toBeGreaterThan(s[3]!); expect(s[3]).toBeLessThan(0.08); });
  it('is a quarter of the street elsewhere, some of everybody', () => { const L = town(null), o = block(9, null), s = share(L, o, (p) => !!p); expect(Math.abs(s - COMMON)).toBeLessThan(0.03); for (const p of PEOPLE_IDS) expect(share(L, o, (q) => q === p), p).toBeGreaterThan(0.003); expect(share(L, o, (q) => q === 'tessar')).toBeGreaterThan(share(L, o, (q) => q === 'nuumi')); });
  it('and on decks', () => { let n = 0; for (let i = 0; i < 3000; i++) if (deckKin('clean', i * 77 + 1)) n++; expect(n / 3000).toBeGreaterThan(0.25); expect(n / 3000).toBeLessThan(0.35); });
  it('keeps its own hours', () => { expect(bustle('nuumi', 1)).toBeGreaterThan(bustle('nuumi', 0)); expect(bustle('tessar', 0)).toBeGreaterThan(bustle('tessar', 1)); expect(bustle('veshi', 0.5)).toBeGreaterThan(Math.max(bustle('veshi', 0), bustle('veshi', 1))); });
});

describe('what they say', () => {
  it('has eight to ten lines each, none twice, none shouted', () => { const seen = new Set<string>(); for (const p of PEOPLE_IDS) { expect(KIN_LINES[p].length).toBeGreaterThanOrEqual(8); for (const l of KIN_LINES[p]) { expect(l).not.toMatch(/[!—–]/); expect(seen.has(l)).toBe(false); seen.add(l); } } });
  it('gives a name and says something else next time', () => { for (const p of PEOPLE_IDS) { const a = kinTalk(p, 1234, 0), b = kinTalk(p, 1234, 1); expect(a.name).toContain(PEOPLES[p].name); expect(a.name).toBe(b.name); expect(a.line).not.toBe(b.line); } });
});
