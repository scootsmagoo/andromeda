import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Blocks, END, FOOT, FRONT, HEART, PARTS, angle, heave, kick, off, partAt, spot, tide, wall, wet, wide, wind } from '../src/game/strange/animal/plan';
import { PAPERS, speak } from '../src/game/strange/animal/words';
import { BITERS } from '../src/game/strange/animal/pests';
import { PINS, WORKS, drawTown, drawWorks } from '../src/render/strange/animal-town';
import { drawHeart, drawLungs, drawMind, drawMouth, drawRibs } from '../src/render/strange/animal-parts';
import type { Body } from '../src/game/strange/animal/folk';

const T = { breath: 0.3, beat: 0.1, vital: 1 }, all = <X>(g: Generator<unknown, X>): X => { for (;;) { const n = g.next(); if (n.done) return n.value; } };

describe('inside the Long Animal', () => {
  it('has a wall everywhere, with no steps in it anybody would trip on', () => {
    for (let s = FRONT; s <= END; s += 7) for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, r = wall(s, a); expect(Number.isFinite(r)).toBe(true); expect(r).toBeGreaterThan(4); expect(Math.abs(wall(s + 0.25, a) - r)).toBeLessThan(0.75); }
  });
  it('has parts that follow one another from the mouth to the eye', () => { for (let i = 1; i < PARTS.length; i++) expect(partAt(PARTS[i - 1]!.to + 0.5).id).toBe(PARTS[i]!.id); expect(partAt(FRONT).id).toBe('mouth'); expect(partAt(END).id).toBe('eye'); });
  it('puts a thing where it says, and finds it again', () => { const p = new THREE.Vector3(); for (const s of [10, 200, 500, 800, 1000, 1200]) for (const a of [-3, -1.5, 0, 1.2, 3]) { spot(s, a, 2, p); expect(p.z).toBeCloseTo(s, 5); expect(Math.cos(angle(p) - a)).toBeCloseTo(1, 5); expect(off(p)).toBeCloseTo(wall(s, a) - 2, 1); } });
  it('breathes and beats without tearing itself', () => { for (let b = 0; b < 1; b += 0.05) for (let s = FRONT; s < END; s += 40) { const h = heave(s, { ...T, breath: b, beat: b }); expect(Number.isFinite(h)).toBe(true); expect(Math.abs(h)).toBeLessThan(3); expect(Math.abs(wind(s, { ...T, breath: b }))).toBeLessThan(20); } expect(kick(0.09)).toBeGreaterThan(0.9); });
  it('blows both ways in the lungs', () => { const w = Array.from({ length: 20 }, (_, i) => wind(785, { ...T, breath: i / 20 })); expect(Math.min(...w)).toBeLessThan(-1); expect(Math.max(...w)).toBeGreaterThan(1); });
  it('leaves the tongue dry at any state of the tide', () => { for (let t = 0; t < 400; t += 5) for (const s of [-14, 20, 60, 100]) if (wet(s)) expect(-wall(s, FOOT)).toBeGreaterThan(tide(t)); });
  it('keeps people out of solid things', () => { const B = new Blocks(); B.add({ s: 230, a: FOOT, w: 2, l: 3, lo: 0, hi: 4, yaw: 0.4 }); const rho = wall(230, FOOT) - 0.1, q = B.push(230.5, FOOT + 0.01, rho, 0.4, 1.7)!; expect(q).toBeTruthy(); expect(B.push(230.5 + q.z, FOOT + 0.01 + q.x / wide(230), rho, 0.38, 1.7)).toBeNull(); });
  const S = new Blocks(); let plan!: ReturnType<typeof drawTown> extends Generator<unknown, infer X> ? X : never;
  it('leaves the way through clear, and the places people have to stand', () => {
    drawMouth(S); all(drawRibs(S)); all(drawLungs(S, BITERS)); drawHeart(S); all(drawMind(S)); plan = all(drawTown(S)); all(drawWorks(S));
    // Nobody has to jump: from the landing to the window there is a way, never more than a few metres from the middle of the floor.
    let x = 0; for (let s = -14; s < 1300; s += 1) { const R = wide(s), free = (d: number) => !S.in(s, FOOT + d / R, wall(s, FOOT + d / R) - 0.9, 0.35), was = x; let ok = false; for (let k = 0; k < 30 && !ok; k++) for (const m of [-1, 1]) if (free(was + m * k * 0.5)) { x = was + m * k * 0.5; ok = true; break; } expect(ok, `blocked at ${s}`).toBe(true); expect(Math.abs(x)).toBeLessThan(14); if (Math.abs(x) > 0.5 && free(x - Math.sign(x) * 0.5)) x -= Math.sign(x) * 0.5; }
    for (const p of [plan.gate, plan.clinic, ...PINS.map((q) => ({ s: q.s - 2.4, a: q.a }))]) expect(S.in(p.s, p.a, wall(p.s, p.a) - 0.9, 0.2)).toBe(false);
    expect(Math.abs(WORKS.s - HEART)).toBeLessThan(90);
  });
  it('has houses all the way round', () => { const q = new Set(plan.doors.map((d) => Math.floor((((d.a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)))); expect(q.size).toBe(8); });
});
describe('what is said there', () => {
  it('has something to say from everybody at every point, and no dashes in it', () => {
    const words = [{}, { town: 1 }, { town: 1, mayor: 1, horn: 1 }, { town: 1, mayor: 1, horn: 1, lungs: 1, tam: 1 }, { mind: 1 }, { mind: 1, out: 1, over: 1, draw: 1 }, { mind: 1, out: 1, over: 1, ease: 1 }] as Record<string, number>[], said: string[] = [];
    for (const w of words) for (const who of ['oona', 'quill', 'ferro', 'amadi', 'tam', 'pip', 'bram', 'lil', undefined] as const) {
      let open: { line: string; options: { label: string; note?: string; pick(): void }[] } | null = null; const c = { has: (k: string) => !!w[k], done: () => {}, talk: { open: (t: typeof open) => (open = t), close: () => (open = null) }, audio: new Proxy({}, { get: () => () => {} }), read: (a: string, b: string) => said.push(a, b) };
      speak({ c: c as never, folk: null as never, ticks: () => (w.lungs ? 0 : 5), stage: () => (w.out ? 'done' : w.mind ? 'choose' : 'before'), went: () => {}, school: () => {} }, { who, name: 'X', title: 'x', seed: 3 } as unknown as Body);
      expect(open).toBeTruthy(); const first = open!; said.push(first.line, ...first.options.map((o) => `${o.label} ${o.note ?? ''}`)); expect(first.options.length).toBeGreaterThan(0); for (const o of [...first.options]) { o.pick(); if (open) said.push((open as typeof first).line); }
    }
    for (const p of Object.values(PAPERS)) said.push(...p); for (const s of said) { expect(s).not.toMatch(/[—–]/); expect(s.length).toBeGreaterThan(0); }
  });
});
