import { describe, expect, it } from 'vitest';
import { WARD_IDS, corner, metropole } from '../src/universe/capital';
import { WAYS, fate, masts, regalia, walls, worth, type Fitting, type Kind } from '../src/universe/capital/insignia/plan';
import { CityLayout, type Block } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const star = capitalStars()[DOMINION]!.star, d = generateSystem(star).planets.find((p) => p.prime)!, L = new CityLayout(new Terrain(d), 'iron'), M = metropole(L)!, flat = () => 0, clear = () => false;
const put = (o: Block, w: keyof typeof WAYS) => regalia(o, WAYS[w], flat, clear);
const ward = (w: (typeof WARD_IDS)[number]) => { const [x, y] = corner(M, w), out: { o: Block; l: Fitting[] }[] = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const o = L.block(M.face, x + i, y + j); if (o) out.push({ o, l: put(o, w) }); } return out; };
const all = new Map(WARD_IDS.map((w) => [w, ward(w)])), count = (w: (typeof WARD_IDS)[number], ...k: Kind[]) => all.get(w)!.flatMap((b) => b.l).filter((f) => !f.more && (!k.length || k.includes(f.k))).length;
if (process.env.TELL) for (const w of WARD_IDS) { const t: Record<string, number> = {}; for (const f of all.get(w)!.flatMap((b) => b.l)) t[f.k + (f.more ? '+' : '')] = (t[f.k + (f.more ? '+' : '')] ?? 0) + 1; const ws = all.get(w)!.flatMap((b) => (b.o.plot ? [] : [walls(b.o)])); console.log(w.padEnd(9), JSON.stringify(t), 'blocks with walls', ws.filter((x) => x.length).length, 'of', ws.length, 'ground', ws.filter((x) => x.some((q) => q.b <= 0 && q.t > 24)).length); }
describe('the Paramount’s hand', () => {
  it('is the same every time, and every piece has a name of its own', () => { const o = all.get('palace')!.find((b) => b.l.length > 3)!.o; expect(put(o, 'palace')).toEqual(put(o, 'palace')); const ids = WARD_IDS.flatMap((w) => all.get(w)!.flatMap((b) => b.l.map((f) => f.id))); expect(new Set(ids).size).toBe(ids.length); });
  it('lies heaviest on the Straight Mile and hardly at all in the old streets', () => { const big: Kind[] = ['silk', 'screen', 'relief', 'seal', 'colossus']; for (const w of WARD_IDS) if (w !== 'palace') expect(count('palace', ...big)).toBeGreaterThan(count(w, ...big)); for (const w of WARD_IDS) { expect(count(w)).toBeGreaterThan(0); if (w !== 'oldtown' && w !== 'lowlights') for (const q of ['oldtown', 'lowlights'] as const) expect(count(w)).toBeGreaterThan(count(q)); } });
  it('shows pictures in the ward of the Voice, and leaves plots to their owners', () => { expect(count('voice', 'screen')).toBeGreaterThan(5); for (const w of WARD_IDS) for (const b of all.get(w)!) if (b.o.plot) expect(b.l.length).toBe(0); });
  it('is made of numbers, hangs clear of the street and no lower', () => { for (const w of WARD_IDS) for (const b of all.get(w)!) for (const f of b.l) { for (const n of [f.x, f.y, f.z, f.a, f.w, f.h, f.base]) expect(Number.isFinite(n)).toBe(true); expect(f.rank).toBeGreaterThanOrEqual(0); expect(f.rank).toBeLessThan(1); if (f.k === 'silk') expect(f.y - f.h - f.base).toBeGreaterThan(3); if (f.k === 'screen') expect(f.y - f.h / 2).toBeGreaterThan(f.free ? 4 : 6); } });
  it('puts masts at the kerbs of every famous place once he is in for good, and nowhere else', () => {
    for (const w of WARD_IDS) { const plots = all.get(w)!.filter((b) => b.o.plot), m = plots.flatMap((b) => masts(b.o, WAYS[w], flat, clear)); expect(plots.length).toBeGreaterThan(0); expect(m.length).toBe(plots.length * 24); expect(new Set(m.map((f) => f.id)).size).toBe(m.length); for (const f of m) { expect(f.more && f.free).toBe(true); expect(f.y - f.h - f.base).toBeGreaterThan(3); } for (const b of plots) for (const f of masts(b.o, WAYS[w], flat, clear)) { const [x0, x1, z0, z1] = b.o.lot; expect(f.x > x0 - 9 && f.x < x1 + 9 && f.z > z0 - 9 && f.z < z1 + 9).toBe(true); } }
    const other = all.get('stacks')!.find((b) => !b.o.plot)!; expect(masts(other.o, WAYS.stacks, flat, clear)).toEqual([]);
  });
});
describe('what becomes of it', () => {
  const kinds: Kind[] = ['silk', 'seal', 'inlay', 'lid', 'screen', 'relief', 'horn', 'colossus', 'finial', 'holo'], r = Array.from({ length: 20 }, (_, i) => i / 20);
  it('is all up while a ward is his, and all down when it is not', () => { for (const k of kinds) for (const x of r) { expect(fate(k, x, 90, null)).toBe('up'); expect(fate(k, x, 90, 'straight')).toBe('up'); expect(fate(k, x, 10, null)).not.toBe('up'); expect(fate(k, x, 90, 'free')).toBe(fate(k, x, 0, null)); } });
  it('goes a piece at a time, always the same ones first', () => { const well = (g: number) => r.filter((x) => fate('silk', x, g, null) === 'up').length; let was = 21; for (const g of [60, 50, 40, 30, 25]) { const n = well(g); expect(n).toBeLessThanOrEqual(was); was = n; } expect(was).toBeLessThan(6); expect(was).toBeGreaterThan(0); });
  it('among the peoples nobody waits', () => { expect(r.some((x) => fate('seal', x, 70, null, 'scrawl') === 'chalk')).toBe(true); expect(r.every((x) => fate('seal', x, 70, null, 'state') === 'up')).toBe(true); });
  it('takes the mark off when somebody else has the place', () => { expect(fate('silk', 0.4, 80, 'usurped')).toBe('blank'); });
  it('pays less for the tenth banner than the first', () => { expect(worth(1)).toBeGreaterThan(worth(4)); expect(worth(4)).toBeGreaterThan(worth(12)); expect(worth(50)).toBeGreaterThan(0); });
});
