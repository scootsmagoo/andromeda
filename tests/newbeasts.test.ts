import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Life } from '../src/render/life';
import { PLANS, Odd, birthplace, deal } from '../src/render/life-plans';
import { Clay } from '../src/render/life-plans/kit/clay';
import { draft, raise } from '../src/render/life-plans/kit/odd';
import { Pose, Stance } from '../src/render/life-plans/kit/pose';
import { makeLit } from '../src/render/lit';
import { Rng } from '../src/core/rng';
import { decodeAddress, starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import type { PlanetDef } from '../src/universe/types';
import was from './newbeasts.fixture.json';

const KNOWN = was as unknown as Record<string, [number, number]>, LIVING = ['terran', 'ocean', 'exotic'];
const hash = (s: string) => { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619) >>> 0; return x; };
const world = { tex: { detail: new THREE.Texture() }, seas: { set() {} }, under: new THREE.Scene(), fx: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), pipe: { depthUniforms: {} } };
const live = (d: PlanetDef) => new Life(world as never, { def: d, group: new THREE.Group(), lit: makeLit(), terrain: null, giant: false, view: { under: {} }, clutter: { add() {} } } as never);
const s0 = decodeAddress('6PS-7P3-BKO-0')!, worlds: PlanetDef[] = [];
for (const s of [s0, ...starsNear(s0.pos, 60)]) { if (worlds.length >= 41) break; for (const p of generateSystem(s).planets) if (String(p.seed) in KNOWN) worlds.push(p); }

describe('new body plans', () => {
  it('leaves everybody who was there before as they were, and adds several on every living world', () => {
    expect(worlds.length).toBe(Object.keys(KNOWN).length); const seen = new Set<string>();
    for (const d of worlds) {
      const all = (live(d) as unknown as { species: { plan: string; name: string; note: string; salt: number; spec?: { seed?: number; size?: number } }[] }).species, [n, h] = KNOWN[d.seed]!;
      expect(hash(all.slice(0, n).map((q) => `${q.plan}|${q.name}|${q.note}|${q.salt}|${q.spec?.seed ?? ''}|${q.spec?.size ?? ''}`).join('\n')), d.name).toBe(h);
      const more = all.slice(n); expect(more.every((q) => q instanceof Odd)).toBe(true); for (const q of more) seen.add((q as unknown as Odd).kin.id); if (LIVING.includes(d.type)) expect(more.length).toBeGreaterThanOrEqual(6);
      expect(new Set(more.map((q) => q.name)).size).toBe(more.length);
    }
    expect(seen.size).toBeGreaterThanOrEqual(Math.min(14, PLANS.size));
  }, 60000);
  it('has at least twelve, each with words in order', () => {
    expect(PLANS.size).toBeGreaterThanOrEqual(12); for (const p of PLANS.values()) { expect(p.notes.length).toBeGreaterThan(1); for (const n of p.notes) { expect(n).not.toMatch(/[\u2014']/); expect(n.length).toBeLessThan(110); } }
  });
  const d = worlds.find((w) => w.type === 'terran')!;
  it('deals the same hand twice', () => { for (const w of worlds.slice(0, 12)) expect(deal(w).map((p) => p.id)).toEqual(deal(w).map((p) => p.id)); });
  it.each([...PLANS.keys()])('%s: same genes again, flesh without holes in its numbers, and a pose for whatever happens', (id) => {
    const p = PLANS.get(id)!; for (const seed of [1, 2, 3]) {
      const w = birthplace(d, new Rng(seed)), q = draft(p, seed, w, 'calm', true, false), o = JSON.parse(JSON.stringify(q.spec.odd)); expect(raise(p, o)).toEqual(JSON.parse(JSON.stringify(raise(p, o)))); expect(q.spec.size).toBeGreaterThan(0.3); const g = raise(p, o), B = p.bones(g);
      for (const far of [false, true]) { const c = new Clay(far, [0.3, 0.2, 0.1]); p.build(c, g); if (seed === 1 || far) { const it = c.fire((p.cell ?? 0.04) * (far ? 1 : 2)); let r = it.next(); while (!r.done) r = it.next(); const G = r.value; for (const a of ['position', 'normal', 'aBone', 'aTint', 'aSurf']) for (const v of G.getAttribute(a).array) if (!Number.isFinite(v)) throw new Error(`${id} ${a}`); const on = G.getAttribute('aBone').array; for (let i = 0; i < on.length; i += 4) expect(Math.max(on[i]!, on[i + 1]!)).toBeLessThan(B.length); expect(G.index!.count / 3).toBeLessThan(far ? 5200 : 24000); } }
      const P = new Pose(B), S = new Stance(); S.s = 1.7; S.ph = seed * 0.29; S.walk = 1; S.high = (x, z) => 0.3 * Math.sin(x * 0.2) + 0.2 * z; p.begin?.(S, g);
      for (let i = 0; i < 500; i++) { S.dt = i % 97 === 0 ? 0 : 0.03; S.t += S.dt; S.v = i < 100 ? 0 : i < 250 ? 1 : 6; S.spin = Math.sin(i * 0.05) * 2; S.head += S.spin * S.dt; S.x += Math.sin(S.head) * S.v * S.dt; S.z += Math.cos(S.head) * S.v * S.dt; S.y = S.high(S.x, S.z); S.pd = Math.abs(200 - i) * 0.1; S.px = S.pd; S.pz = 0; S.down = +(i % 120 < 40); S.low = +(i % 200 > 160); S.limp = i > 450 ? Math.min(1, (i - 450) / 20) : 0; S.dark = i % 300 > 150 ? 1 : 0; S.mood = (['calm', 'wary', 'afraid', 'cross', 'asleep', 'keen'] as const)[Math.floor(i / 40) % 6]!; S.tick++; p.pose(P, S, g); let worst = 0; for (const v of P.m) { if (!Number.isFinite(v)) throw new Error(`${id} at ${i}`); worst = Math.max(worst, Math.abs(v)); } expect(worst, `${id} at ${i}`).toBeLessThan(60); }
    }
  }, 60000);
});
