import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Firefight, Kit, type FightInput } from '../src/game/firefight';
import { PARTS, Wreck } from '../src/game/gore';
import { RAG, Rag, Ragdoll } from '../src/game/ragdoll';
import { onset, unpackSounds } from '../src/game/samples';
import type { ArmId } from '../src/universe/smallarms';
import { boxArena } from '../tools/dev/box-arena';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const standing = () => new Ragdoll(null, V(), V(0, 0, -1));
const point = (r: Ragdoll, i: number) => r.at(i, V());

describe('those who have given up', () => {
  const room = (arm: ArmId, o = {}) => {
    const kit = new Kit(); kit.give(arm); kit.current = arm;
    const f = new Firefight(boxArena(['hand', 'hand', 'hand']), { seed: 5, kit, ...o }), feet = V(0, 0, 8);
    f.yieldAll();
    return { f, feet, shoot: (i: number) => {
      const g = f.guards[i]!; g.pos.set(0, 0, 4.5);
      const eye = V(0, 1.6, 8), look = V(0, g.look.crouch > 0.5 ? 0.7 : 1.15, 4.5).sub(eye).normalize(), inp: FightInput = { eye, look, feet, trigger: true, pressed: true, aim: false, reload: false, moving: false, sprint: false };
      f.update(1 / 30, inp); f.update(1 / 30, { ...inp, trigger: false, pressed: false });
    } };
  };
  it('can be shot all the same, once and for all', () => {
    const { f, shoot } = room('scatter'); let clear = 0, murders = 0;
    f.onClear = () => clear++; f.onMurder = () => murders++;
    for (let k = 0; k < 6 && f.guards[0]!.state !== 'down'; k++) { shoot(0); for (let i = 0; i < 40; i++) f.update(1 / 30, { eye: V(0, 1.6, 8), look: V(0, 0, 1), feet: V(0, 0, 8), trigger: false, pressed: false, aim: false, reload: false, moving: false, sprint: false }); }
    expect(f.guards[0]!.state).toBe('down'); expect(murders).toBe(1); expect(clear).toBe(0);
    // The others are upset. They do not take it back.
    expect(f.guards.slice(1).every((g) => g.state === 'surrender')).toBe(true); expect(f.kit.hull).toBeGreaterThan(99);
  });
  it('get down on their knees sooner or later instead of standing about', () => {
    const { f, feet } = room('sidearm');
    for (let i = 0; i < 200; i++) f.update(1 / 30, { eye: V(0, 1.6, 8), look: V(0, 0, 1), feet, trigger: false, pressed: false, aim: false, reload: false, moving: false, sprint: false });
    expect(f.guards.every((g) => g.look.crouch > 0.6)).toBe(true);
  });
  it('have nothing to fear from the player’s friends', () => {
    const { f, feet } = room('sidearm', { allies: [{ id: 'x', name: 'Pal', seed: 9, arm: 'carbine' as const, pos: V(1.5, 0, 8), face: V(0, 0, -1), skill: 1 }] }), hull = f.guards.map((g) => g.hull);
    for (let i = 0; i < 300; i++) f.update(1 / 30, { eye: V(0, 1.6, 8), look: V(0, 0, -1), feet, trigger: false, pressed: false, aim: false, reload: false, moving: false, sprint: false });
    expect(f.guards.map((g) => g.hull)).toEqual(hull);
  });
});

describe('what comes off', () => {
  it('is whatever was shot, and what hangs from it goes too', () => {
    const r = standing(), w = new Wreck(), at = point(r, Rag.shR).lerp(point(r, Rag.elR), 0.7);
    expect(w.hurt(r.p, { at, damage: 20, how: 'shot', dead: true })).toEqual([]);
    expect(w.hurt(r.p, { at, damage: 40, how: 'shot', dead: true })).toEqual(['armR']);
    expect(w.has('foreR')).toBe(false); expect(w.has('armL')).toBe(true);
    expect(w.hurt(r.p, { at, damage: 40, how: 'shot', dead: true })).not.toContain('armR');
  });
  it('is never the head or a leg of somebody who still needs it', () => {
    const r = standing(), w = new Wreck();
    for (let i = 0; i < 9; i++) for (const [a, b] of [[Rag.neck, Rag.head], [Rag.hiL, Rag.knL], [Rag.knR, Rag.ftR]] as const) expect(w.hurt(r.p, { at: point(r, a).lerp(point(r, b), 0.8), damage: 60, how: 'blade', dead: false, head: a === Rag.neck })).toEqual([]);
    expect(w.hurt(r.p, { at: point(r, Rag.elL).lerp(point(r, Rag.haL), 0.6), damage: 60, how: 'blade', dead: false })).toEqual(['foreL']);
  });
  it('is everything, near enough to a big enough bang', () => {
    const r = standing(), w = new Wreck();
    expect(w.hurt(r.p, { at: point(r, Rag.pelvis), damage: 30, how: 'blast', dead: true }, () => 0.5)).toEqual([]);
    expect(w.hurt(r.p, { at: point(r, Rag.pelvis), damage: 160, how: 'blast', dead: true, fatal: true }, () => 1).length).toBeGreaterThan(4);
    expect(w.gone).toBe(true);
  });
  it('leaves the rest able to lie down', () => {
    const r = standing(), foot = point(r, Rag.ftL).lerp(point(r, Rag.knL), 0.2); r.lose(PARTS.legL.lost);
    expect(r.ray(foot.clone().add(V(0, 0, 3)), V(0, 0, -1), 6)).toBeNull();
    r.push(point(r, Rag.neck), V(4, 2, 1), 0.5);
    for (let i = 0; i < 600; i++) r.update(1 / 60, { floor: () => 0 });
    for (const x of r.p) expect(Number.isFinite(x)).toBe(true);
    expect(r.p).toHaveLength(RAG * 3); expect(point(r, Rag.neck).y).toBeLessThan(0.6);
  });
});

describe('the recordings', () => {
  const pack = unpackSounds(readFileSync(new URL('../src/assets/sounds.bin', import.meta.url)));
  it('are all there, and are all mp3s', () => {
    expect(pack.size).toBeGreaterThan(90);
    for (const [k, b] of pack) { expect(b.length, k).toBeGreaterThan(400); expect((b[0] === 0xff && (b[1]! & 0xe0) === 0xe0) || (b[0] === 0x49 && b[1] === 0x44), k).toBe(true); }
  });
  it('include everything the game asks for', () => {
    const src = readFileSync(new URL('../src/game/audio.ts', import.meta.url), 'utf8'), kinds = new Set([...pack.keys()].map((k) => k.replace(/\d+$/, '')));
    const asked = [...src.matchAll(/(?:\bP|this\.play)\('(\w+)'/g)].map((m) => m[1]!);
    expect(asked.length).toBeGreaterThan(60); for (const k of asked) expect(kinds.has(k), k).toBe(true);
  });
  it('start where the noise does', () => { const d = new Float32Array(1000); d[400] = 0.5; expect(onset(d, 1000)).toBeCloseTo(0.4, 2); expect(onset(new Float32Array(10), 1000)).toBe(0); });
});
