import { describe, expect, it } from 'vitest';
import { CityLayout, Skin, roadHalf, walkWidth, type Block } from '../src/universe/citylayout';
import { FACTIONS } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { PEOPLE_IDS, type PeopleId } from '../src/universe/peoples';
import { floorAt, streetPlan, streetSolids, type Fit } from '../src/universe/streetplan';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { spotsOf } from '../src/universe/enclave/spots';
import { Draw } from '../src/render/citystreet';
import { FITS } from '../src/render/fits';
import { Soup } from '../src/render/streetkit';
import type { CitySigns } from '../src/render/citysigns';
import { Rng } from '../src/core/rng';

/** Blocks of every people's quarters, hearts first, from towns of every style. */
const some = new Map<PeopleId, { L: CityLayout; o: Block; heart: boolean }[]>(PEOPLE_IDS.map((p) => [p, []]));
for (const F of FACTIONS) for (const s of starsNear(F.seat, 90).slice(0, 7)) for (const p of generateSystem(s).planets) {
  if (!p.cities.length || p.type === 'city') continue;
  const L = new CityLayout(new Terrain(p), F.style);
  for (const site of L.terrain.cities.slice(0, 1)) for (const e of L.scheme({ ...L.toCell(site.x, site.y, site.z), site }).enclaves) {
    const l = some.get(e.people)!; if (l.length > 30) continue;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]] as const) { const o = L.block(e.face, e.cx + i, e.cy + j); if (o?.zone?.enclave?.people === e.people && (!o.zone.civic || o.zone.civic === 'heart')) l.push({ L, o, heart: !i && !j }); }
  }
}
const say = (o: Block, what: string, v: unknown) => new Error(`${o.zone!.enclave!.people} ${o.zone!.civic ?? 'block'} ${what} ${JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x))}`);
const plans = new Map<Block, Fit[]>(), planOf = (L: CityLayout, o: Block) => { let p = plans.get(o); if (!p) plans.set(o, (p = streetPlan(o, L.look(o), L.style))); return p; };
/** Every block, once its people have put anything of their own on it. */
const each = (f: (o: Block, L: CityLayout, plan: Fit[], heart: boolean) => void) => { for (const l of some.values()) for (const { L, o, heart } of l) { const p = planOf(L, o); if (p.some((q) => q.k[1] === ':')) f(o, L, p, heart); } };

describe('the peoples’ quarters', { timeout: 60000 }, () => {
  it('are found for everybody', () => { for (const [p, l] of some) expect(l.length, p).toBeGreaterThan(3); });
  it('are the same every time', () => each((o, L, plan) => { const q = L.block(o.face, o.cx, o.cy)!; expect(q.vols).toEqual(o.vols); expect(streetPlan(q, L.look(q), L.style)).toEqual(plan); }));
  it('keep their houses inside the plot and in proportion', () => each((o) => {
    const [x0, x1, z0, z1] = o.lot;
    if (o.vols.length > 1250 && !process.env.SHOW) throw say(o, 'too many prisms', o.vols.length);
    for (const v of o.vols) {
      if (![v.x, v.z, v.hx, v.hz, v.b, v.t, v.taper].every(Number.isFinite) || v.t <= v.b) throw say(o, 'nonsense', v);
      // Eaves and awnings above everybody's heads may lean out a little.
      const over = v.b > 2.4 ? 2 : 0.3, k = Math.max(1, v.n === 5 ? 1 : v.taper), kz = k * (v.n === 6 ? 1.1547 : 1);
      if (v.x - v.hx * k < x0 - over || v.x + v.hx * k > x1 + over || v.z - v.hz * kz < z0 - over || v.z + v.hz * kz > z1 + over) throw say(o, 'over the edge', { ...v, lot: o.lot });
      if (v.t > 80) throw say(o, 'too tall', v);
    }
  }));
  it('stand nothing solid inside a wall, on a crossing or in the middle of the pavement', () => each((o, L, plan) => {
    if (plan.length > 1600) throw say(o, 'too much street', plan.length);
    for (const f of plan) if (![f.x, f.z, f.a, f.hx, f.hz, f.t].every(Number.isFinite) || f.hx <= 0 || f.hz <= 0) throw say(o, 'nonsense', f);
    const w = [walkWidth(o.cx), walkWidth(o.cx + 1), walkWidth(o.cy), walkWidth(o.cy + 1)].map((v) => v * 0.42), line = [o.lot[0] - w[0]!, o.lot[1] + w[1]!, o.lot[2] - w[2]!, o.lot[3] + w[3]!];
    for (const s of streetSolids(o, L.look(o), L.style)) {
      const at = floorAt(o, s.x, s.z); for (const v of o.vols) { if (v.skin === Skin.Water || v.t - Math.max(v.b, 0) < 0.3 && v.t < 1.5) continue; if (v.t < at + 0.62 || v.b > at + Math.min(s.t, 2)) continue; const dx = v.hx + s.hx - Math.abs(s.x - v.x), dz = v.hz + s.hz - Math.abs(s.z - v.z); if (v.n === 4 && dx > 0.45 && dz > 0.45) throw say(o, 'stuck in a wall', [s, v]); }
      const gap = Math.min(Math.abs(s.x - line[0]!) - s.hx, Math.abs(s.x - line[1]!) - s.hx, Math.abs(s.z - line[2]!) - s.hz, Math.abs(s.z - line[3]!) - s.hz);
      if (gap < 0.95 && (s.x < o.lot[0] || s.x > o.lot[1] || s.z < o.lot[2] || s.z > o.lot[3])) throw say(o, 'in the way', s);
      const ax = o.lu / 2 - Math.abs(s.x) - s.hx, az = o.lv / 2 - Math.abs(s.z) - s.hz, rx = roadHalf(o.cx + (s.x > 0 ? 1 : 0)), rz = roadHalf(o.cy + (s.z > 0 ? 1 : 0));
      if (ax < rx || az < rz || (ax < rx + 4 && az < rz + 4)) throw say(o, 'on the crossing', s);
    }
  }));
  it('span a street with a gate only where both halves of it stand', () => { let met = 0; const rim = (f: (o: Block, L: CityLayout, plan: Fit[]) => void) => {
    for (const l of some.values()) for (const { L, o: h } of l.filter((q) => q.heart).slice(0, 2)) { const e = h.zone!.enclave!; for (let i = -e.r; i <= e.r; i++) for (let j = -e.r; j <= e.r; j++) if (Math.abs(i) + Math.abs(j) >= e.r) { const o = L.block(e.face, e.cx + i, e.cy + j); if (o?.zone?.enclave === e || o?.zone?.enclave?.people === e.people) f(o!, L, planOf(L, o!)); } }
  }; rim((o, L, plan) => {
    for (const f of plan) if (/^x:(veshi|korrum|ithiri|tessar)\.gate$/.test(f.k) && f.t === 1) {
      const wx = o.lu / 2 - Math.abs(f.x), wz = o.lv / 2 - Math.abs(f.z), i = wx < wz ? Math.sign(f.x) : 0, j = i ? 0 : Math.sign(f.z), b = L.block(o.face, o.cx + i, o.cy + j);
      if (!b || !streetPlan(b, L.look(b), L.style).some((g) => g.k === f.k && g.t === 1 && (i ? Math.sign(g.x) === -i && Math.abs(g.z - f.z) < 3 : Math.sign(g.z) === -j && Math.abs(g.x - f.x) < 3))) throw say(o, 'half a gate', f);
      met++;
    }
  }); if (process.env.SHOW) console.log("GATES", met); expect(met).toBeGreaterThan(0); });
  it('can be walked: most open ground is reached from the pavement, and no lane is a dead squeeze', () => each((o, L) => {
    const [x0, x1, z0, z1] = o.lot, q = 0.8, W = Math.floor((x1 - x0) / q) + 5, D = Math.floor((z1 - z0) / q) + 5, sol = streetSolids(o, L.look(o), L.style), shut = new Uint8Array(W * D), r = 0.34;
    const mark = (x: number, z: number, hx: number, hz: number, n = 4) => { for (let i = Math.max(0, Math.ceil((x - hx - x0) / q + 2)); i <= Math.min(W - 1, (x + hx - x0) / q + 2); i++) for (let j = Math.max(0, Math.ceil((z - hz - z0) / q + 2)); j <= Math.min(D - 1, (z + hz - z0) / q + 2); j++) { const a = Math.abs(x0 + (i - 2) * q - x) / hx, b = Math.abs(z0 + (j - 2) * q - z) / hz; if (n > 5 ? Math.hypot(a, b) < 1 : true) shut[i * D + j] = 1; } };
    for (const v of o.vols) { if (v.t < 1.5 || v.b > 2) continue; const k = v.taper < 1 && v.b <= 0 ? Math.max(0.5, 1 - (1 - v.taper) * Math.min(1, 1.2 / v.t)) : 1; mark(v.x, v.z, v.hx * k + r, v.hz * k + r, v.n); }
    for (const s of sol) mark(s.x, s.z, s.hx + r, s.hz + r);
    const seen = new Uint8Array(W * D), todo = [0]; seen[0] = 1; let got = 0, free = 0;
    while (todo.length) { const k = todo.pop()!, i = Math.floor(k / D), j = k % D; got++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= W || v >= D || shut[u * D + v] || seen[u * D + v]) continue; seen[u * D + v] = 1; todo.push(u * D + v); } }
    for (let k = 0; k < W * D; k++) if (!shut[k]) free++;
    if (got / free < 0.9) throw say(o, 'shut off', got / free);
  }));
  it('draw every thing they put down, and not at any price', () => {
    const S = { shops: [{ name: '', trade: 'bowl', cell: [0, 0, 1, 1] }], ways: [{ name: '', cell: [0, 0, 1, 1] }, { name: '', cell: [0, 0, 1, 1] }], arrow: [0, 0, 1, 1], emblem: [0, 0, 1, 1], plain: [0, 0, 1, 1] } as unknown as CitySigns;
    const cost = new Map<string, [number, number]>(), sum = new Map<string, number[]>();
    each((o, L, plan, heart) => {
      const look = L.look(o); let all = 0;
      for (const f of plan) {
        if (f.k[1] !== ':' || f.k === 'x:gone') continue;
        const drawer = FITS[f.k.slice(2)]; if (!drawer) throw say(o, 'nobody draws', f.k);
        const g = new Soup(); let prisms = 0; g.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]); g.at(f.x, f.z, f.a, 0);
        drawer(new Draw(new Rng(f.s), look, () => { prisms++; }, g, [0.1, 0.1, 0.1], [0.3, 0.2, 0.1], [1, 0.7, 0.4]), f, S);
        const n = g.size + prisms * 12, c = cost.get(f.k) ?? [0, 0]; c[0]++; c[1] += n; cost.set(f.k, c); all += n;
      }
      const key = `${o.zone!.enclave!.people}${heart ? ' heart' : ''}`; sum.set(key, [...(sum.get(key) ?? []), all]); sum.set(`${key} prisms`, [...(sum.get(`${key} prisms`) ?? []), o.vols.length]);
      if (all > 160_000 && !process.env.SHOW) throw say(o, 'dear', all);
    });
    if (process.env.SHOW) { const t = [...cost].sort((a, b) => b[1][1] - a[1][1]).slice(0, 60).map(([k, [n, c]]) => `${k} ${n} x ${Math.round(c / n)}`); throw new Error([...sum].map(([k, v]) => `${k}: ${Math.round(v.reduce((a, b) => a + b) / v.length)}, at most ${Math.max(...v)}`).join('\n') + '\n' + t.join('\n')); }
  });
  it('are laid out quickly', () => { const t = new Map<string, number>(); each((o, L) => { const a = performance.now(), q = L.block(o.face, o.cx, o.cy)!; const b = performance.now(); streetPlan(q, L.look(q), L.style); const c = performance.now(), k = o.zone!.enclave!.people; t.set(k + ' vols', Math.max(t.get(k + ' vols') ?? 0, b - a)); t.set(k + ' plan', Math.max(t.get(k + ' plan') ?? 0, c - b)); }); if (process.env.SHOW) throw new Error([...t].map(([k, v]) => `${k} ${v.toFixed(1)} ms`).join(', ')); for (const [k, v] of t) expect(v, k).toBeLessThan(60); });
  it('say where people may stand and trade', () => each((o, L, plan) => { const s = spotsOf(o, L.look(o), L.style), sol = streetSolids(o, L.look(o), L.style); void plan; for (const q of s) { if (![q.x, q.z, q.a].every(Number.isFinite)) throw say(o, 'nowhere', q); if (q.k !== 'sit' && sol.some((f) => Math.abs(f.x - q.x) < f.hx && Math.abs(f.z - q.z) < f.hz)) throw say(o, 'standing in it', q); } }));
});
