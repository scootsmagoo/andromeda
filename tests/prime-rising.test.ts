import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { DEEDS, WARDS, WARD_IDS, metropole, type PlotAt, type WardId } from '../src/universe/capital';
import { CITY_SCENES, sceneSpot } from '../src/universe/capital/rising/spots';
import { CHAPTERS, GATES, LAST, SOAP, STAND, chapterOf, freshTale, has, loose, mendTale, nextOf, poll, ready, weight, type City, type Job, type Tale } from '../src/universe/capital/rising/tale';
import { CAME, CUE } from '../src/universe/capital/rising/words';
import { TOLD_AFTER, asNow } from '../src/universe/capital/rising/after';
import { CityLayout } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { netOf, trammed } from '../src/universe/transit';
import { Terrain } from '../src/universe/terrain';

interface State { side: City['side']; end: string | null; g: Record<WardId, number>; d: Record<string, number>; m: [number, number, number] }
const city = (s: State): City => ({ get side() { return s.side; }, get end() { return s.end; }, grip: (w) => s.g[w], did: (k) => s.d[k] ?? 0, moon: (i) => s.m[i]! });
const fresh = (): State => ({ side: 'none', end: null, g: Object.fromEntries(WARD_IDS.map((w) => [w, WARDS[w].grip])) as State['g'], d: {}, m: [0, 0, 0] });
/** Does what the objective line says, and nothing else. */
function obey(s: State, t: Tale, key: string) {
  const job = (j: Job) => { if (!has(t, j)) t.did.push(j); }, sway = (w: WardId, n: number) => { s.g[w] = Math.max(0, Math.min(100, s.g[w] + n)); };
  if (key === 'join') s.side = 'rising'; else if (key === 'bram') t.met.push('bram'); else if (['air', 'raid', 'van', 'desk', 'train', 'curtain', 'eve'].includes(key)) job(key as Job); else if (key === 'coup') s.end = 'free'; else if (key === 'back') { s.end = 'free'; t.back = true; }
  else if (key === 'morning' || key.startsWith('gate')) t.aft.push(key); else if (key.startsWith('soap')) t.vow[+key.slice(4)] = 1; else if (key === 'vote') t.mayor = 'bram';
  else if (key.startsWith('chalk:')) { const w = key.slice(6) as WardId; t.chalk[w] = (t.chalk[w] ?? 0) + 1; sway(w, -7); job('chalk'); }
  else { const d = DEEDS.find((q) => q.key === key); if (!d) throw new Error(`nobody knows how to do ${key}`); s.d[key] = (s.d[key] ?? 0) + 1; if (d.ward) sway(d.ward, d.sway); else s.m[+d.plot.slice(5)] = 1; }
}
function play(s: State, t: Tale, each?: (i: number) => void) { const c = city(s), seen: number[] = []; for (let i = 0; i < 400; i++) { t.ch = Math.max(t.ch, chapterOf(c, t)); seen.push(t.ch); const n = nextOf(c, t); if (!n) return { i, seen }; expect(n.title.length).toBeGreaterThan(2); expect(n.step.length).toBeGreaterThan(8); expect(n.at, n.key).toBeTruthy(); obey(s, t, n.key); each?.(i); } throw new Error(`never ends: ${JSON.stringify({ s, t, n: nextOf(c, t) })}`); }

describe('the story of getting him out', () => {
  it('ends, for somebody who does just what the line says', () => { const s = fresh(), t = freshTale(); t.seen = 1; const r = play(s, t); expect(s.end).toBe('free'); expect(r.seen.at(-1)).toBe(LAST); for (let c = 1; c <= LAST; c++) expect(r.seen, `chapter ${c}`).toContain(c); expect(r.i).toBeLessThan(60); });
  it('has no dead end, from five thousand states of the city', () => {
    const r = new Rng(41); for (let k = 0; k < 5000; k++) {
      const s = fresh(), t = freshTale(); for (const w of WARD_IDS) if (r.chance(0.6)) s.g[w] = Math.round(r.range(0, 100)); for (const d of DEEDS) if (r.chance(0.5)) s.d[d.key] = r.int(1, 4); s.m = [r.int(0, 3), r.int(0, 3), r.int(0, 3)]; s.side = r.pick(['none', 'rising', 'rising', 'rising']); if (r.chance(0.1)) s.end = r.pick(['free', 'usurped']);
      t.seen = 1; for (const j of ['chalk', 'air', 'raid', 'van', 'desk', 'train', 'curtain', 'eve'] as Job[]) if (r.chance(0.35)) t.did.push(j); t.ch = r.int(0, 6); if (r.chance(0.3)) t.met.push('bram');
      const u = mendTale(JSON.parse(JSON.stringify(t))); play(s, u); expect(s.end).toBe('free');
    }
  });
  it('survives his side taking wards back in the middle of it', () => { const r = new Rng(9); for (let k = 0; k < 300; k++) { const s = fresh(), t = freshTale(); t.seen = 1; let left = 40; play(s, t, () => { if (left-- > 0 && !s.end) { const w = r.pick(WARD_IDS); s.g[w] = Math.min(100, s.g[w] + r.range(0, 8)); } }); expect(s.end).toBe('free'); } });
  it('counts what was done before anybody asked', () => { const s = fresh(), t = freshTale(); s.side = 'rising'; for (const w of WARD_IDS.slice(0, 8)) s.g[w] = 10; s.m = [1, 1, 1]; expect(chapterOf(city(s), t)).toBe(2); t.did.push('air'); expect(chapterOf(city(s), t)).toBe(3); t.did.push('van'); expect(chapterOf(city(s), t)).toBe(4); t.did.push('desk', 'train'); expect(chapterOf(city(s), t)).toBe(5); });
  it('never goes back a chapter', () => { const s = fresh(), t = freshTale(); s.side = 'rising'; t.ch = 5; expect(chapterOf(city(s), t)).toBe(5); expect(weight(city(s), t)).toBe(0); expect(ready(city(s))).toBe(false); });
  it('needs six wards and a moon, or nine', () => { const s = fresh(); for (const w of WARD_IDS) s.g[w] = 60; for (const w of WARD_IDS.slice(0, 6)) s.g[w] = 0; expect(ready(city(s))).toBe(false); s.m[1] = 2; expect(ready(city(s))).toBe(true); s.m[1] = 0; for (const w of WARD_IDS.slice(0, 9)) s.g[w] = 0; expect(ready(city(s))).toBe(true); expect(loose(city(s))).toHaveLength(9); });
  it('says nothing to those on his side, or who gave the reel back', () => { const s = fresh(), t = freshTale(); expect(nextOf(city(s), t)).toBe(null); t.seen = 2; expect(nextOf(city(s), t)).toBe(null); s.side = 'regime'; t.seen = 1; expect(nextOf(city(s), t)).toBe(null); s.side = 'none'; expect(nextOf(city(s), t)?.key).toBe('join'); });
});
describe('what it remembers', () => {
  it('mends anything', () => { expect(mendTale({} as Tale)).toEqual(freshTale()); const x = mendTale({ seen: 9, ch: -4, did: ['air', 'air', 'dance', null], met: 'bram', chalk: { stacks: 2.2, nowhere: 4, voice: 'x' }, air: [9, 1, NaN], nibb: 'eaten', vow: [1, 2, 0, 1], back: 1, mayor: 3 } as unknown as Tale); expect(x).toMatchObject({ seen: 2, ch: 0, did: ['air'], met: [], chalk: { stacks: 2 }, air: [2, 1, 0], nibb: '', vow: [1, 2, 0], back: false, mayor: '' }); });
});
describe('the election', () => {
  it('has a winner whatever is promised, and not always the same one', () => { const won = new Set<string>(); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) for (const s of STAND) { const p = poll([a, b, c], s.id); expect(p).toHaveLength(STAND.length); for (const q of p) expect(q.n).toBeGreaterThan(0); won.add(p[0]!.id); } expect(won.size).toBe(STAND.length); });
});
describe('the words', () => {
  it('has somebody from every ward', () => { for (const w of WARD_IDS) { const q = CAME[w]; for (const v of Object.values(q)) expect(v.length).toBeGreaterThan(2); } expect(CUE).toHaveLength(4); });
  it('keeps to the rules of the house', () => { const all = JSON.stringify([CAME, CUE, CHAPTERS, GATES, SOAP, STAND]); expect(all).not.toMatch(/—|[a-z]'[a-z]/); });
});
describe('where it happens', () => {
  const d = generateSystem(capitalStars()[DOMINION]!.star).planets.find((p) => p.prime)!, L = new CityLayout(new Terrain(d), 'iron');
  it('has a real crossing for every scene, and no two at the same', () => { const at = CITY_SCENES.map((k) => sceneSpot(L, k)); for (const q of at) { expect(q).toBeTruthy(); for (const v of [...q!.dir, q!.turn]) expect(Number.isFinite(v)).toBe(true); } expect(new Set(at.map((q) => q!.dir.map((v) => v.toFixed(6)).join())).size).toBe(at.length); });
  it('has the curtain shop on a block of its own', () => { const P = metropole(L)!.plots.find((p) => p.def.id === 'curtains')!; expect(P).toBeTruthy(); const o = L.block(4, P.cx, P.cy)!; expect(o.vols.length).toBeGreaterThan(20); for (const v of o.vols) { expect(Math.abs(v.x) + v.hx).toBeLessThan(95); expect(Math.abs(v.z) + v.hz).toBeLessThan(95); } });
});

describe('the palace square', () => {
  it('has no tram through the middle of it, where everybody is going to stand', () => {
    const d = generateSystem(capitalStars()[DOMINION]!.star).planets.find((p) => p.prime)!, L = new CityLayout(new Terrain(d), 'iron'), M = metropole(L)!, [C, T] = ['court', 'throne'].map((id) => M.plots.find((p) => p.def.id === id)!) as [PlotAt, PlotAt];
    const n = netOf(L, { face: M.face, cx: C.cx, cy: C.cy, site: null }), row = C.cx === T.cx, line = row ? Math.max(C.cy, T.cy) : Math.max(C.cx, T.cx), at = row ? C.cx : C.cy;
    expect(n.lines.length).toBeGreaterThan(2); expect(trammed(L, M.face, row ? 1 : 0, line, at)).toBe(false); expect(n.stations.some((s) => (s.mode === 'tram' || s.mode === 'rail') && s.axis === (row ? 1 : 0) && s.street === line && s.at === at)).toBe(false);
  });
});

describe('the city once he is out of it', () => {
  it('describes places that exist, in new words, and only once he is gone', () => {
    const all = WARD_IDS.flatMap((w) => WARDS[w].plots);
    for (const id of TOLD_AFTER) { const p = all.find((q) => q.id === id); expect(p, id).toBeTruthy(); expect(asNow(p!, null)).toBe(p); expect(asNow(p!, 'straight')).toBe(p); const q = asNow(p!, 'free'); expect(q.what + q.todo, id).not.toBe(p!.what + p!.todo); }
  });
});
