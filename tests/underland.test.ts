import { createHash } from 'node:crypto';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { mend } from '../src/game/steads/underland/save';
import { TALE } from '../src/game/steads/underland/words';
import { WORDS } from '../src/game/steads/layers/hollows/words';
import { planCave, themeOf } from '../src/universe/cave';
import { starsNear } from '../src/universe/galaxy';
import { Hollow, finish } from '../src/universe/hollow';
import { Country } from '../src/universe/outskirts';
import { explorable } from '../src/universe/sites';
import { enrol } from '../src/universe/steads';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { GROT_CELL, SMALL, grotAt, grotCell, grotCells, type Grot } from '../src/universe/underhollow';
import { settled } from '../src/universe/underdig';
import { SORTS, planUnder, shapeOf, sortOf, type Sort } from '../src/universe/underland';

/** Spots that are in the air, in the water or on something the rock knows nothing about. */
const LOOSE: Record<string, readonly string[]> = { glowwood: ['w0', 'w1', 'w2'], stillsea: ['boat', 'w1'], hanging: ['slowly'], age: ['sun', 'w2'], plumb: ['sun'] };
const dug = (sort: Sort, seed: number) => { const u = planUnder(sort, seed), R = new Hollow(u.min, u.max, u.cell); finish(R.fill(shapeOf(u))); return { u, R }; };
function look(sort: Sort, seed: number): string[] {
  const { u, R } = dug(sort, seed), spots = settled(u, R), bad: string[] = [], stand = (x: number, y: number, z: number, give: number) => { const f = R.floor(x, y + 1, z, 90); return f !== null && Math.abs(f - y) < give && R.ceiling(x, f + 0.2, z, 90) - f > 2; };
  for (const [k, p] of Object.entries(spots)) { if (LOOSE[sort]?.includes(k)) continue; if (Number.isNaN(p[1])) { const f = R.floor(p[0], u.h(p[0], p[2]) + 7, p[2], 90); if (f === null || R.ceiling(p[0], f + 0.2, p[2], 90) - f < 2) bad.push(`${k} has nowhere to stand`); } else if (!stand(p[0], p[1], p[2], 1.8)) bad.push(`${k} ${p.map((q) => q.toFixed(1))} floor ${R.floor(p[0], p[1] + 1, p[2], 90)?.toFixed(1)}`); }
  // Wide enough for a body, too.
  for (const [k, p] of Object.entries(spots)) { if (LOOSE[sort]?.includes(k)) continue; const f = R.floor(p[0], Number.isNaN(p[1]) ? u.h(p[0], p[2]) + 7 : p[1] + 1, p[2], 90); if (f !== null && R.at(p[0], f + 1.1, p[2]) < 0.45) bad.push(`${k} is tight: ${R.at(p[0], f + 1.1, p[2]).toFixed(2)}`); }
  let off = 0, all = 0; for (const q of u.roads) q.at.forEach((p, i) => { const b = q.at[i + 1]; for (const t of b ? [0, 0.5] : [0]) { all++; const x = b ? p[0] + (b[0] - p[0]) * t : p[0], y = b ? p[1] + (b[1] - p[1]) * t : p[1], z = b ? p[2] + (b[2] - p[2]) * t : p[2]; if (!stand(x, y, z, 1.6)) off++; } }); if (off > Math.max(1, all * 0.04)) bad.push(`${off} of ${all} steps of the ways are not there`);
  if (!stand(0, u.door[1], -6, 0.6)) bad.push('the way in is shut'); return bad;
}

describe('countries under the ground', () => {
  it('can be walked in, whichever it is', () => { expect(SORTS.flatMap((s) => [1234, 8, 5150].flatMap((n) => look(s, n).map((q) => `${s} ${n}: ${q}`)))).toEqual([]); }, 60000);
  it('are the same every time, and two on a world are never alike', () => { for (const s of SORTS) { const a = planUnder(s, 5), b = planUnder(s, 5); expect(JSON.stringify(a.spots)).toBe(JSON.stringify(b.spots)); } for (let w = 0; w < 200; w++) expect(sortOf(w, 0)).not.toBe(sortOf(w, 1)); expect(new Set(Array.from({ length: 200 }, (_, w) => sortOf(w, 0))).size).toBe(8); });
  it('mend what was written badly', () => { for (const q of [undefined, null, 7, 'x', [], { w: 'a', e: 9, s: -1, m: {}, t: NaN }]) { const m = mend(q); for (const k of ['m', 'w', 'e', 's', 't'] as const) expect(Number.isInteger(m[k]) && m[k] >= 0).toBe(true); expect([0, 1, 2]).toContain(m.e); } expect(mend({ m: 1, w: 3, e: 2, s: 5, t: 1 })).toEqual({ m: 1, w: 3, e: 2, s: 5, t: 1 }); });
  it('are written as the house writes', () => { const all = JSON.stringify([TALE, WORDS]); expect(all).not.toMatch(/[\u2014\u2013]/); expect(all).not.toMatch(/[a-z]'[a-z]/); for (const s of SORTS) { const p = planUnder(s, 3), T = TALE[s]; if (s !== 'fog') for (const w of T.works) expect(p.spots[w.key], `${s} ${w.key}`).toBeTruthy(); T.secrets.forEach((_, i) => expect(p.spots[`s${i}`]).toBeTruthy()); } });
});

describe('small caves', () => {
  it('can be walked in, whichever it is', () => { expect(SMALL.flatMap((s) => [3, 77, 901].flatMap((seed) => look(s, seed).map((q) => `${s} ${seed}: ${q}`)))).toEqual([]); }, 60000);
  it('keep clear of everything that was there before, and are where their id says', () => {
    const worlds = starsNear([24000, 30, 9000], 25).flatMap((s) => generateSystem(s).planets).filter((p) => explorable(p) && p.type !== 'city').slice(0, 3); let n = 0; const sorts = new Set<string>();
    for (const d of worlds) {
      const C = new Country(new Terrain(d)), steads = finish(enrol(C)), R = C.terrain.R, got: Grot[] = []; for (let k = 0; k < 9; k++) { const dir = new Vector3(Math.cos(k * 2.4), 0.8 - k * 0.2, Math.sin(k * 2.4)).normalize(); for (const id of grotCells(R, dir)) { const g = grotAt(C, steads, id); if (g && !got.some((q) => q.id === id)) got.push(g); } }
      for (const g of got) { n++; sorts.add(g.sort); expect(grotCell(R, g.dir)).toBe(g.id); expect(grotAt(C, steads, g.id)!.name).toBe(g.name); for (const s of C.sites.around(g.dir, 900)) expect(s.dir.distanceTo(g.dir) * R).toBeGreaterThan(s.radius + 290); for (const s of steads) expect(s.dir.distanceTo(g.dir) * R).toBeGreaterThan(s.radius + 300); }
    } expect(n).toBeGreaterThan(15); expect(sorts.size).toBeGreaterThan(4); expect(GROT_CELL).toBe(4200);
  }, 60000);
  it('leave the old caves exactly as they were', () => { const h = createHash('sha1'); for (let i = 0; i < 12; i++) h.update(JSON.stringify(planCave(i * 7919, ((i % 3) + 1) as 1, themeOf('terran', i)))); expect(h.digest('hex').slice(0, 12)).toMatchInlineSnapshot(`"f57d1d344515"`); });
});
