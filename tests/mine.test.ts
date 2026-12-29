import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { formNow, hanging } from '../src/render/lodeform';
import { RECIPES, SUIT, bareSuit, cutSpeed, improve, nextOf, spend, suitPart, wanting } from '../src/universe/bench';
import { ITEM } from '../src/universe/items';
import { FORM_PIECES, Lodes, MINED_MOST, REGROW, REGROW_MOTHER, lodeOf, minedBits, noteMined, oresOf, type LodeForm, type Mined } from '../src/universe/lodes';
import { collector, offer, sellKind, sellOne } from '../src/universe/pawn';
import { explorable } from '../src/universe/sites';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { freshPurse } from '../src/game/dealings';
import { loadSave } from '../src/game/save';

const worlds = starsNear([26_000, 0, 4000], 40).flatMap((s) => generateSystem(s).planets).filter(explorable), one = (t: string) => worlds.find((d) => d.type === t)!;
const dirs = Array.from({ length: 40 }, (_, k) => { const a = k * 2.4, z = 0.8 - k * 0.04, r = Math.sqrt(1 - z * z); return new THREE.Vector3(Math.cos(a) * r, z, Math.sin(a) * r); });

describe('ore in the ground', () => {
  it('is the same every time, and stands on dry land', () => {
    const d = worlds.find((w) => w.ocean) ?? worlds[0]!, a = new Lodes(new Terrain(d)), b = new Lodes(new Terrain(d));
    for (const dir of dirs.slice(0, 6)) {
      const x = a.around(dir, 300).list, y = b.around(dir, 300).list;
      expect(x.map((s) => [s.id, s.ore, s.form, s.units])).toEqual(y.map((s) => [s.id, s.ore, s.form, s.units]));
      if (d.ocean) for (const s of x) { const h = a.terrain.height(s.dir.x, s.dir.y, s.dir.z); expect(h > 0 || h < -4).toBe(true); }
    }
  });
  it('turns up on any walk of 200 m on open ground', () => {
    const T = new Terrain(one('desert')), L = new Lodes(T), n = dirs.map((d) => L.around(d, 200).list.length);
    expect(n.filter((k) => k === 0).length).toBeLessThan(5);
    expect(n.reduce((p, q) => p + q, 0) / n.length).toBeGreaterThan(5);
  });
  it('suits the world, and the dear sorts are rare', () => {
    const has = (t: string, ore: string) => oresOf(one(t)).some(([id]) => id === ore);
    expect(has('ice', 'frost')).toBe(true); expect(has('molten', 'sulphur')).toBe(true); expect(has('molten', 'frost')).toBe(false); expect(has('ice', 'sulphur')).toBe(false);
    const L = new Lodes(new Terrain(one('barren') ?? one('desert'))), n: Record<string, number> = {};
    for (const d of dirs) for (const s of L.around(d, 700).list) n[s.ore] = (n[s.ore] ?? 0) + 1;
    expect(n.iron! + n.titanium!).toBeGreaterThan(5 * ((n.voidglass ?? 0) + (n.lumen ?? 0)));
  });
  it('comes to a few hundred credits, and a motherlode to far more', () => {
    const worth = (f: LodeForm, tier: 1 | 3) => Array.from({ length: 30 }, (_, i) => { const l = lodeOf(i * 77, 'titanium', f, tier); return l.units * ITEM.titanium!.worth; }).reduce((a, b) => a + b, 0) / 30;
    expect(worth('vein', 1)).toBeGreaterThan(90); expect(worth('vein', 1)).toBeLessThan(400); expect(worth('mother', 3)).toBeGreaterThan(5 * worth('vein', 1));
  });
  it('has the pieces it says it has, all of them standing on something', () => {
    const f = formNow('vein', 0);
    expect(f.pieces.length).toBe(FORM_PIECES.vein);
    expect(hanging(f, 0)).toBe(0);
    // With every foot gone the rest has nothing to stand on.
    const feet = f.pieces.reduce((m, p, i) => m | (p.foot ? 1 << i : 0), 0);
    expect(hanging(f, feet)).toBe((2 ** f.pieces.length - 1) & ~feet);
  });
  it('stays mined, grows back, and never fills the save', () => {
    const m: Mined = {};
    noteMined(m, 'a', 100, 7);
    expect(minedBits(m, 'a', 100 + REGROW - 1, 'vein')).toBe(7);
    expect(minedBits(m, 'a', 100 + REGROW + 1, 'mother')).toBe(7);
    expect(minedBits(m, 'a', 100 + REGROW_MOTHER + 1, 'mother')).toBe(0);
    for (let i = 0; i < 900; i++) noteMined(m, `k${i}`, i, 1);
    expect(Object.keys(m).length).toBe(MINED_MOST);
    expect(minedBits(m, 'k899', 899, 'vein')).toBe(1);
  });
});

describe('the bench', () => {
  it('asks only for things there are', () => {
    for (const n of [...RECIPES.map((r) => r.needs), ...SUIT.flatMap((p) => p.levels)]) for (const [id, k] of Object.entries(n)) { expect(ITEM[id], id).toBeTruthy(); expect(k).toBeGreaterThan(0); }
    for (const r of RECIPES) if ('item' in r.makes) expect(ITEM[r.makes.item]).toBeTruthy();
  });
  it('does not turn a profit out of nothing', () => {
    const at = { id: 'x', faction: 0 };
    for (const r of RECIPES) if ('item' in r.makes) expect(r.makes.n * offer(at, r.makes.item)).toBeLessThan(3 * Object.entries(r.needs).reduce((s, [id, n]) => s + n * offer(at, id), 0));
  });
  it('takes all of it or none', () => {
    const o = { pack: { scrapmetal: 2, copper: 1 } as Record<string, number>, suit: bareSuit() }, n = RECIPES[0]!.needs;
    expect(spend(o, n)).toBe(false); expect(o.pack).toEqual({ scrapmetal: 2, copper: 1 }); expect(wanting(o, n)).toBe('Needs 1 more copper');
    o.pack.copper = 3;
    expect(spend(o, n)).toBe(true); expect(o.pack).toEqual({ copper: 1 });
  });
  it('improves a part until there is no better', () => {
    const o = { pack: Object.fromEntries(Object.keys(ITEM).map((id) => [id, 500])), suit: bareSuit() };
    for (let i = 0; i < 3; i++) { const was = cutSpeed(o.suit); expect(improve(o, 'cutter')).toBe(true); expect(cutSpeed(o.suit)).toBeGreaterThan(was); }
    expect(nextOf(o, suitPart('cutter'))).toBeNull(); expect(improve(o, 'cutter')).toBe(false);
  });
});

describe('over the counter', () => {
  it('pays about what it says, and most to whoever wants it', () => {
    const at = (faction: number, k = 0) => ({ id: `star/${k}`, faction });
    for (let k = 0; k < 20; k++) { const p = offer(at(0, k), 'iron'); expect(p).toBeGreaterThanOrEqual(8); expect(p).toBeLessThanOrEqual(10); }
    const plain = Array.from({ length: 40 }, (_, k) => k).filter((k) => !collector(at(0, k))), k = plain[0]!;
    expect(offer(at(3, k), 'mask')).toBeGreaterThan(2 * offer(at(0, k), 'mask')); expect(offer(at(2, k), 'coil')).toBeGreaterThan(offer(at(0, k), 'coil')); expect(plain.length).toBeLessThan(40);
  });
  it('hands over the money and takes the goods', () => {
    const p = { id: 's', faction: 1 }, t = { credits: 10, pack: { iron: 5, gold: 2, idol: 1 } as Record<string, number> };
    const g = sellOne(t, p, 'iron', 2);
    expect(g).toBe(2 * offer(p, 'iron')); expect(t.pack.iron).toBe(3);
    const all = sellKind(t, p, 'ore');
    expect(t.pack).toEqual({ idol: 1 }); expect(t.credits).toBe(10 + g + all); expect(sellOne(t, p, 'iron')).toBe(0);
  });
});

describe('old saves', () => {
  it('get a bare suit and an empty ledger, and keep what they had', () => {
    const store: Record<string, string> = {}, was = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: () => {} } });
    const { mined: _m, suit: _s, ...old } = { ...freshPurse(), credits: 77, pack: { iron: 3 } }, load = (purse: object) => { store['andromeda.save'] = JSON.stringify({ v: 1, purse }); return loadSave().purse; };
    expect(load(old)).toMatchObject({ credits: 77, pack: { iron: 3 }, mined: {}, suit: bareSuit() });
    expect(load({ ...old, suit: { cutter: 2 } }).suit).toEqual({ ...bareSuit(), cutter: 2 });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: was });
  });
});
