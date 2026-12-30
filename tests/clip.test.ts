import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { draft } from '../src/render/colonykit';
import { drawProp, lookOf } from '../src/render/openkit';
import type { Kit, Signs } from '../src/render/stationkit';
import { SHAPE, floorAt, lidAt, seat, shove, type Placed } from '../src/universe/colonyplan';
import type { HouseKind } from '../src/universe/colony';
import { SIZE, floorOf, solidify, type Prop, type PropKind } from '../src/universe/openplan';
import { Solids } from '../src/universe/solids';
// @ts-expect-error plain js, shared with the browser script
import { compare, heap } from '../tools/lib/clipcore.mjs';

type Found = { red: [number, number, number][]; blue: [number, number, number][] };
const tris = (k: Kit) => { const out: number[][] = []; for (let i = 0; i < k.ni; i += 3) { const t: number[] = []; for (let j = 0; j < 3; j++) { const v = k.idx[i + j]! * 3; t.push(k.pos[v]!, k.pos[v + 1]!, k.pos[v + 2]!); } out.push(t); } return out; };
const say = (name: string, f: Found) => { if (f.red.length || f.blue.length) console.log(name, `${f.red.length} through`, JSON.stringify(heap(f.red).slice(0, 5)), `${f.blue.length} unseen`, JSON.stringify(heap(f.blue).slice(0, 6))); };
const signs = new Proxy({}, { get: () => () => Object.assign([0, 0, 1, 1], { uv: [0, 0, 1, 1], w: 1, h: 1, aspect: 1 }) }) as unknown as Signs, STEP = 0.2;

describe('what can be walked into is what is drawn', () => {
  const ground = (x: number, z: number) => 0.06 * x - 0.03 * z;
  it('for everything people put up in a hurry', async () => {
    const bad: string[] = [];
    // The skiff is drawn elsewhere, from the ship itself; washing can be walked through.
    for (const k of (Object.keys(SIZE) as PropKind[]).filter((k) => k !== 'skiff' && k !== 'line')) for (const seed of [5, 77]) {
      const p: Prop = { k, x: 0, z: 0, r: 0.4, n: seed % 3, seed }, S = new Solids(), kit = new (await import('../src/render/stationkit')).Kit(); solidify(S, p, ground);
      const y = ground(0, 0), cs = Math.cos(p.r), sn = Math.sin(p.r), house = k === 'hut' || k === 'shed';
      kit.at(0, y, 0, () => drawProp({ k: kit, rng: new Rng(seed), L: lookOf(3, [0.3, 0.3, 0.3], [0.3, 0.3, 0.3]), lamps: [], sparks: [], p, g: (u, v) => ground(cs * u + sn * v, cs * v - sn * u) - y, floor: house ? floorOf(p, ground) - y : 0, power: true, stretch: 1 }), p.r);
      const foot = (x: number, h: number, z: number) => { const f = Math.max(ground(x, z), S.floor(x, h, z)); return f - h > 0.75 || S.ceiling(x, f, z) - f < 1.75 || S.shove(x, f, z, 0.4) ? NaN : f; };
      const f = await compare(tris(kit), { R: Math.max(4, Math.hypot(SIZE[k][0], SIZE[k][1]) + 3), step: STEP, ground, foot }) as Found; say(`${k} ${seed}`, f);
      if (f.red.length > 8 || f.blue.length > 14) bad.push(`${k} ${seed}: ${f.red.length} through, ${f.blue.length} unseen`);
    }
    expect(bad).toEqual([]);
  });
  it('for every house in a colony', async () => {
    const bad: string[] = [], G = (x: number, z: number) => 0.05 * x + 0.02 * z;
    for (const k of Object.keys(SHAPE) as HouseKind[]) {
      const q = { k, x: 0, z: 0, r: 0, done: 0 } as unknown as Placed['q'], at = seat(k, q, G), s = SHAPE[k], list: Placed[] = [{ q, s, at }];
      const d = draft(k, { seat: at, seed: 9, yields: 'ore', name: 'X', signs, L: undefined as never, under: (x, z) => G(x, z) - at.y }, signs), y = at.y;
      const T = [...tris(d.k), ...tris(d.glass), ...(d.spin ? tris(d.spin.kit).map((t) => t.map((v, i) => v + [d.spin!.x, d.spin!.y, d.spin!.z][i % 3]!)) : [])].map((t) => t.map((v, i) => (i % 3 === 1 ? v + y : v)));
      const foot = (x: number, h: number, z: number) => { const f = Math.max(G(x, z), floorAt(list, x, h, z)); return f - h > 0.75 || lidAt(list, x, f, z) - f < 1.75 || shove(list, x, f, z, 0.4) ? NaN : f; };
      const f = await compare(T, { R: Math.hypot(s.hw, s.hd) + at.run + 3, step: STEP, ground: G, foot }) as Found; say(`house ${k}`, f);
      if (f.red.length > 10 || f.blue.length > 16) bad.push(`${k}: ${f.red.length} through, ${f.blue.length} unseen`);
    }
    expect(bad).toEqual([]);
  });
});
