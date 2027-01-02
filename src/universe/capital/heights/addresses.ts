import * as THREE from 'three';
import { CityLayout } from '../../citylayout';
import { hash32 } from '../../../core/rng';
import { corner, metropole, plotOn } from '../index';
import type { WardId } from '../kit';
import type { Stead } from '../../steads';
import type { Terrain } from '../../terrain';
import type { PeopleId } from '../../peoples';
import { tray } from './forms';

/** Flats of the Metropole that somebody can live in: each a deck on a real roof, with the real city round it. Pure, and the same every time. */
export type FlatId = 'tank' | 'loft' | 'half' | 'pent';
export interface Ad { id: FlatId; name: string; ward: WardId; /** Block of its ward to look in first. */ at: readonly [number, number]; price: number; people: PeopleId | null; way: 'tank' | 'glass' | 'folk' }
export const FLATS: readonly Ad[] = [
  { id: 'tank', name: 'The Tank Room', ward: 'stacks', at: [7, 7], price: 400, people: null, way: 'tank' },
  { id: 'loft', name: 'The Loft over the Low Lights', ward: 'lowlights', at: [2, 5], price: 2600, people: null, way: 'glass' },
  { id: 'half', name: 'Half a house in Korrum Yard', ward: 'folk1', at: [5, 5], price: 1800, people: 'korrum', way: 'folk' },
  { id: 'pent', name: 'The Penthouse', ward: 'heights', at: [5, 5], price: 14000, people: null, way: 'glass' },
];
/** Half the side of the deck a flat stands on. */ export const DECK = 14;
export interface Address { ad: Ad; /** Goes by this id wherever places go by one. */ id: string; dir: THREE.Vector3; /** Of the deck, metres over the datum. */ h: number; turn: number; /** How far down the street is, and how far out along +z its door, in the flat's own metres. */ drop: number; out: number }
export const isAddress = (id: string) => id.startsWith('flat@');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), kept = new WeakMap<Terrain, Map<FlatId, Address | null>>();
/** The way a seat has to be turned to lie along a block's sides. */
function along(L: CityLayout, face: number, cx: number, cy: number, dir: THREE.Vector3) { const x = V(0, 1, 0).cross(dir).normalize(), eu = V(...L.spot(face, cx + 0.5, cy)).sub(V(...L.spot(face, cx - 0.5, cy))).normalize(); return Math.atan2(V().crossVectors(x, eu).dot(dir), x.dot(eu)); }
function find(T: Terrain, L: CityLayout, ad: Ad): Address | null {
  const M = metropole(L); if (!M) return null; const id = `flat@${ad.id}`;
  if (ad.id === 'pent') { const p = M.plots.find((q) => q.def.id === 'terraces'), t = tray('home'); if (!p) return null; const mid = V(...L.spot(M.face, p.cx, p.cy)), turn = along(L, M.face, p.cx, p.cy, mid), b = L.fetch(M.face, p.cx, p.cy); if (!b) return null; const o: [number, number, number] = [0, 0, 0]; L.at(b, t.x, -t.z, o); return { ad, id, dir: V(...o).normalize(), h: T.height(mid.x, mid.y, mid.z) + t.y, turn, drop: t.y, out: 0 }; }
  const [bx, by] = corner(M, ad.ward), cells = Array.from({ length: 64 }, (_, i) => [i % 8, i >> 3] as const).sort((p, q) => Math.hypot(p[0] - ad.at[0], p[1] - ad.at[1]) - Math.hypot(q[0] - ad.at[0], q[1] - ad.at[1]));
  for (const [i, j] of cells) {
    const cx = bx + i, cy = by + j; if (plotOn(L, M.face, cx, cy)) continue; const b = L.fetch(M.face, cx, cy); if (!b || b.plot || b.kind !== 'built') continue; let best: { k: number; x: number; z: number; t: number; out: number; way: number } | null = null;
    for (const v of b.vols) {
      if (v.hx < 8.5 || v.hz < 8.5 || v.t < 14 || v.taper < 0.85 || v.hx > 45) continue; const over = b.vols.filter((o) => o.t > v.t - 0.5 && Math.abs(o.x - v.x) < o.hx + DECK + 1 && Math.abs(o.z - v.z) < o.hz + DECK + 1), t = Math.max(...over.map((o) => o.t)); if (t > v.t + 7) continue;
      // The porch looks out over the nearest street, and the front door is down there.
      const px = v.x, pz = -v.z, way = Math.round(Math.atan2(px, pz) / (Math.PI / 2)) * (Math.PI / 2), s = Math.round(Math.sin(way)), c = Math.round(Math.cos(way)), out = s ? (s > 0 ? b.lot[1] - px : px - b.lot[0]) : c > 0 ? -b.lot[2] - pz : pz + b.lot[3], k = Math.min(v.hx, DECK) + Math.min(v.hz, DECK) - (t - v.t) * 2 + Math.min(t, 80) * 0.1; if (out < DECK * 0.6 || out > 60) continue; if (!best || k > best.k) best = { k, x: v.x, z: v.z, t: t + 1.1, out: out + 1.4, way };
    }
    if (!best) continue; const o: [number, number, number] = [0, 0, 0]; L.at(b, best.x, best.z, o); const dir = V(...o).normalize(); return { ad, id, dir, h: b.ground + best.t, turn: along(L, M.face, cx, cy, V(...L.spot(M.face, cx, cy))) + best.way, drop: best.t, out: best.out };
  }
  return null;
}
/** Where a plot of the Metropole stands, its sides along its block's. */
export function plotSpot(T: Terrain, L: CityLayout, id: string): { dir: THREE.Vector3; h: number; turn: number } | null { const M = metropole(L), p = M?.plots.find((q) => q.def.id === id); if (!M || !p) return null; const dir = V(...L.spot(M.face, p.cx, p.cy)); return { dir, h: T.height(dir.x, dir.y, dir.z), turn: along(L, M.face, p.cx, p.cy, dir) }; }
/** Where one of them is, or null anywhere but on Venar Prime. */
export function addressOf(T: Terrain, id: FlatId, L?: CityLayout): Address | null { if (!T.def.prime) return null; let m = kept.get(T); if (!m) kept.set(T, (m = new Map())); const had = m.get(id); if (had !== undefined) return had; const ad = FLATS.find((q) => q.id === id), a = ad ? find(T, L ?? new CityLayout(T, 'iron'), ad) : null; m.set(id, a); return a; }
/** As somewhere people live, for whatever goes by that. */
export const steadOf = (T: Terrain, a: Address): Stead & { aloft: true } => ({ id: a.id, kind: 'village', nth: 90 + FLATS.indexOf(a.ad), seed: hash32(T.def.seed, 0xf1a7, FLATS.indexOf(a.ad)) >>> 0, name: a.ad.name, hint: a.ad.name, radius: 16, dir: a.dir, h: a.h, turn: a.turn, tier: 1, town: null, people: a.ad.people, aloft: true }) as unknown as Stead & { aloft: true };
/** A place by its id, for a mark that was kept. */
export const flatSpot = (T: Terrain | null, id: string): Stead | null => { if (!T || !isAddress(id)) return null; const a = addressOf(T, id.slice(5) as FlatId); return a && steadOf(T, a); };
