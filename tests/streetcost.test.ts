import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { capitalStars, FACTIONS } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { CityLayout, type Block } from '../src/universe/citylayout';
import type { Purpose } from '../src/universe/character';
import { CityStreet, Draw } from '../src/render/citystreet';
import { PrismBag, type KitUniforms } from '../src/render/citykit';

import { Soup } from '../src/render/streetkit';
import { makeLit } from '../src/render/lit';

// Only the size of the lettering sheet is needed here, never the letters.
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => null }), fonts: { load: () => Promise.resolve() } };

/** Towns to look at, one of each purpose at least, of whatever people. */
function towns(most: number) {
  const out: { L: CityLayout; blocks: Block[]; purpose: Purpose; F: (typeof FACTIONS)[number]; seed: number }[] = [], had = new Set<string>();
  for (const F of FACTIONS) for (const s of starsNear(F.seat, 60).slice(0, 30)) for (const p of generateSystem(s).planets) {
    if (!p.cities.length || p.type === 'city' || out.filter((t) => t.F === F).length >= most) continue;
    const L = new CityLayout(new Terrain(p), F.style);
    for (const site of L.terrain.cities.slice(0, 2)) {
      const q = L.toCell(site.x, site.y, site.z), S = L.scheme({ ...q, site }); if (had.has(F.style + S.purpose)) continue;
      had.add(F.style + S.purpose);
      const blocks: Block[] = []; for (let r = 1; r < 9 && blocks.length < 16; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r || blocks.length >= 16) continue; const b = L.brief(S.face, S.cx + i, S.cy + j); if (b?.kind === 'built' && !b.zone) blocks.push(L.block(S.face, S.cx + i, S.cy + j)!); }
      if (blocks.length > 5) out.push({ L, blocks, purpose: S.purpose, F, seed: p.seed });
    }
  }
  return out;
}
void capitalStars;

describe('what an ordinary street costs', () => {
  it('stays inside its budget of triangles', () => {
    const kit: KitUniforms = { uClock: { value: 0 }, uCLight: { value: new THREE.Color(1, 0.8, 0.6) }, uDetail: { value: new THREE.Texture() } } as KitUniforms, rows: string[] = []; let all = 0, n = 0, pr = 0, time = 0;
    const T = towns(4), by = new Map<string, [number, number]>();
    // COST=file also says which things the triangles go on.
    if (process.env.COST) for (const k of Object.getOwnPropertyNames(Draw.prototype)) { const P = Draw.prototype as unknown as Record<string, (...a: unknown[]) => unknown>, was = P[k]!; if (k === 'constructor' || k === 'at0') continue; P[k] = function (this: Draw, ...a) { const t = this.g.size, r = was.apply(this, a), e = by.get(k) ?? [0, 0]; e[0] += this.g.size - t; e[1]++; by.set(k, e); return r; }; }
    for (let k = 0; k < 2; k++) for (const t of T) {
      const S = new CityStreet(t.L, t.F, kit, makeLit(), t.seed, 380, false); let tri = 0, bagN = 0; const t0 = performance.now();
      for (const o of t.blocks) { const soup = new Soup(), bag = new PrismBag(true); for (const _ of S.dress(o, 0, 0, 0, bag, soup, [], () => [0.3, 0.3, 0.3], new Map())) void _; tri += soup.size; bagN += bag.size; }
      const ms = performance.now() - t0; if (!k) continue;
      rows.push(`${t.purpose}/${t.F.style}: ${Math.round(tri / t.blocks.length)} tri, ${Math.round(bagN / t.blocks.length)} prisms, ${(ms / t.blocks.length).toFixed(1)} ms`); all += tri; pr += bagN; n += t.blocks.length; time += ms;
    }
    if (process.env.COST) writeFileSync(process.env.COST, [...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 24).map(([k, [t, c]]) => `${k} ${Math.round(t / n / 2)} (${(c / n / 2).toFixed(1)} of ${Math.round(t / c)})`).join(', ') + '\n' + rows.join('\n') + `\nMEAN ${Math.round(all / n)} tri, ${Math.round(pr / n)} prisms (${Math.round(all / n + (pr / n) * 12)} in all), ${(time / n).toFixed(2)} ms a block\n`);
    expect(all / n).toBeLessThan(60000);
  }, 120000);
});
