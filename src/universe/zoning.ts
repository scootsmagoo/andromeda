import { Rng, hash32 } from '../core/rng';
import { purposeOf, type Purpose } from './character';
import { flavourOf, folkPlaces, metropole, plotOn } from './capital';
import type { BlockKind, CityLayout } from './citylayout';
import type { CitySite } from './terrain';
import { PEOPLES, PEOPLE_IDS, type PeopleId } from './peoples';

/**
 * Who lives where in a town and what stands on its public ground. Laid over the plan of citylayout.ts: only ordinary
 * building blocks are ever claimed, so ports, parks, squares and the ground shader's picture of them stay as they are.
 */
export type Civic =
  /** The great building of the town and the lesser one: character.ts. */ 'great' | 'lesser'
  /** Law. */ | 'precinct'
  /** Where all the lines meet. */ | 'hub'
  /** The middle of a people's quarter: their market, shrine or hearth. */ | 'heart'
  /** On Venar Prime, a block given over to one thing: universe/capital. */ | 'plot';
/** A people's own quarter. `r` in blocks from its heart, square corners cut. */
export interface Enclave { key: number; people: PeopleId; name: string; face: number; cx: number; cy: number; r: number }
/** Whose hands built a block, if not the town's own: only public buildings in a quarter keep the town's look. */
export const folkOf = (o: { zone?: Zone | null }): PeopleId | null => (o.zone?.enclave && (!o.zone.civic || o.zone.civic === 'heart') ? o.zone.enclave.people : null);
export interface Zone { enclave: Enclave | null; civic: Civic | null }
/** A whole town, or one district of a city world. */
export interface Scheme {
  key: number; seed: number; purpose: Purpose; site: CitySite | null; face: number;
  /** Landmark block, and how far out the town goes, in blocks. */ cx: number; cy: number; reach: number;
  enclaves: Enclave[]; /** Where each public building is; `heart`s are in their enclaves. */ civic: Partial<Record<Exclude<Civic, 'heart' | 'plot'>, [number, number]>>;
}

export const inside = (e: Enclave, cx: number, cy: number) => { const a = Math.abs(cx - e.cx), b = Math.abs(cy - e.cy); return Math.max(a, b) <= e.r && a + b <= e.r * 1.6; };

export class Zoning {
  private schemes = new Map<number, Scheme>();
  constructor(private L: CityLayout, private seat: (face: number, cx: number, cy: number, site: CitySite | null) => { cx: number; cy: number }, private kind: (face: number, cx: number, cy: number) => { kind: BlockKind; H: number; site: CitySite | null } | null) {}

  /** The town at an address. `site` null means a district of a city world. */
  scheme(face: number, cx: number, cy: number, site: CitySite | null): Scheme {
    const key = site ? site.index : 1e6 + (face * 4096 + (cx >> 5)) * 4096 + (cy >> 5);
    let s = this.schemes.get(key);
    if (!s) { if (this.schemes.size > 400) this.schemes.clear(); this.schemes.set(key, (s = this.lay(key, face, cx, cy, site))); }
    return s;
  }

  private lay(key: number, face: number, cx: number, cy: number, site: CitySite | null): Scheme {
    const L = this.L, look = L.look({ face, ...this.seat(face, cx, cy, site), site }), seat = this.seat(face, cx, cy, site), r = new Rng(hash32(look.seed, 0x20e1));
    const across = (L.R * Math.PI * 0.5) / L.N, reach = site ? Math.max(3, Math.floor(site.radius / across)) : 15;
    const s: Scheme = { key, seed: look.seed, purpose: purposeOf(look.temper, look.seed), site, face: site ? L.plan(site).face : face, ...seat, reach, enclaves: [], civic: {} };
    const used = new Set<number>(), id = (x: number, y: number) => x * 8192 + y, M = site ? null : metropole(L), mine = M && M.face === face && M.x0 === (cx >> 5) * 32 && M.y0 === (cy >> 5) * 32; if (mine) for (const p of M.plots) used.add(id(p.cx, p.cy));
    const free = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= L.N || y >= L.N || used.has(id(x, y)) || (!site && (x >> 5 !== cx >> 5 || y >> 5 !== cy >> 5))) return false;
      const k = this.kind(s.face, x, y); return !!k && k.kind === 'built' && k.site === site;
    };
    /** The free block nearest a spot, starting so many out from it. */
    const near = (x: number, y: number, from: number, to: number): [number, number] | null => {
      for (let q = from; q <= to; q++) { const ring: [number, number][] = []; for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) if (Math.max(Math.abs(i), Math.abs(j)) === q && free(x + i, y + j)) ring.push([x + i, y + j]); if (ring.length) return r.pick(ring); }
      return null;
    };
    const claim = (c: Exclude<Civic, 'heart' | 'plot'>, from: number, to: number) => { const p = near(s.cx, s.cy, from, to); if (p) { s.civic[c] = p; used.add(id(...p)); } };
    claim('great', 1, 4); claim('hub', 1, 5); claim('precinct', 2, 6); claim('lesser', 2, 7);
    // The Metropole's own quarters were registered, so they are where the map says.
    if (mine) { for (const f of folkPlaces(L)) { const p = near(f.cx, f.cy, 0, 2); if (p) { s.enclaves.push({ key: hash32(look.seed, s.enclaves.length, 0xe9c), people: f.people, name: f.name, face: s.face, cx: p[0], cy: p[1], r: f.r }); used.add(id(...p)); } } return s; }
    // The quarters stand round the middle, well apart, where roofs are low. Peoples are drawn without putting one back.
    const style = L.style, pool = PEOPLE_IDS.map((p) => [p, PEOPLES[p].among[style] ?? 0.3] as [PeopleId, number]);
    // The Dominion says nobody else wanted to live there.
    const own = style === 'iron' ? flavourOf(L, face, cx, cy) : null, want = style === 'iron' ? (own === 'folk' ? 4 : own === 'market' || own === 'green' ? 1 : 0) : site ? (site.radius < 900 ? 1 : site.radius < 1700 ? 2 : site.radius < 2600 ? 3 : 4) : 3, a0 = r.range(0, 6.2832);
    for (let i = 0; i < want; i++) {
      const size = site && site.radius < 1300 ? 1 : 2, people = r.weighted(pool), a = a0 + (i / want) * 6.2832 + r.range(-0.3, 0.3);
      let done = false;
      for (let t = 0; t < 8 && !done; t++) {
        const d = Math.max(size + 1.5, reach * (0.46 + 0.05 * t * (t & 1 ? 1 : -1))), x = Math.round(s.cx + Math.cos(a) * d), y = Math.round(s.cy + Math.sin(a) * d);
        if (s.enclaves.some((e) => Math.max(Math.abs(e.cx - x), Math.abs(e.cy - y)) <= e.r + size + 1)) continue;
        const p = near(x, y, 0, 2); if (!p) continue;
        const e: Enclave = { key: hash32(look.seed, i, 0xe9c), people, name: r.pick(PEOPLES[people].quarters), face: s.face, cx: p[0], cy: p[1], r: size };
        s.enclaves.push(e); used.add(id(...p)); done = true;
      }
      if (done) pool.splice(pool.findIndex(([q]) => q === people), 1);
    }
    return s;
  }

  /** The quarter whose outline a block lies in, park or square or not. */
  host(face: number, cx: number, cy: number, site: CitySite | null): Enclave | null { const s = this.scheme(face, cx, cy, site); return face === s.face ? s.enclaves.find((e) => inside(e, cx, cy)) ?? null : null; }

  /** What an ordinary building block has been claimed for. */
  zone(face: number, cx: number, cy: number, site: CitySite | null): Zone | null {
    const s = this.scheme(face, cx, cy, site);
    if (face !== s.face) return null;
    if (!site && plotOn(this.L, face, cx, cy)) return { enclave: null, civic: 'plot' };
    for (const k in s.civic) { const p = s.civic[k as 'great']!; if (p[0] === cx && p[1] === cy) return { civic: k as Civic, enclave: s.enclaves.find((e) => inside(e, cx, cy)) ?? null }; }
    const e = s.enclaves.find((q) => inside(q, cx, cy));
    return e ? { enclave: e, civic: e.cx === cx && e.cy === cy ? 'heart' : null } : null;
  }
}
