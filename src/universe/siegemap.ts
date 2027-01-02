import type { Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { CityLayout } from './citylayout';
import { faceDir } from './cubesphere';
import type { CitySite } from './terrain';

/** Where in a town a battle for it is fought: a straight street of crossings beside the port, where everybody who comes by ship comes in. */

export interface Corner { face: number; x: number; y: number }
export const cornerDir = (N: number, c: Corner, out: Vec3 = [0, 0, 0]): Vec3 => faceDir(c.face, (c.x * 2) / N - 1, (c.y * 2) / N - 1, out);
/** Metres between one crossing and the next, near enough. */
export const faceSpan = (L: CityLayout) => (L.R * Math.PI) / 2 / L.N;

/** `n` crossings in a row, the attackers' first, or null if the town is too small to have a battle in. */
export function warStreet(L: CityLayout, site: CitySite, n: number, seed: number): Corner[] | null {
  // Of several ports, the one ships are sent to.
  const pad = L.pad(site.x, site.y, site.z, 14_000), all = L.docks(site), port = pad && L.toCell(...pad.dir), dock = all.find(([f, x, y]) => !!port && f === port.face && x === port.cx && y === port.cy) ?? all[0]; if (!dock) return null;
  const [face, px, py] = dock, N = L.N, r = new Rng(hash32(seed, 0x57ee7)), heart = L.toCell(site.x, site.y, site.z);
  const built = (x: number, y: number) => { if (x < 0 || y < 0 || x >= N || y >= N) return 0; const o = L.fetch(face, x, y); return !o || (o.site && o.site !== site) ? 0 : o.kind === 'built' || o.kind === 'port' || o.kind === 'quarter' ? 1 : 0.3; };
  let best: Corner[] | null = null, top = -Infinity;
  // Either side of the port, either way, and slid along so that the port is somewhere in it.
  for (const axis of [0, 1]) for (const side of [0, 1]) for (let from = -n + 1; from <= 1; from++) {
    const at = (i: number): Corner => (axis ? { face, x: px + from + i, y: py + side } : { face, x: px + side, y: py + from + i });
    const row = Array.from({ length: n }, (_, i) => at(i)); let score = r.next() * 0.5;
    for (const c of row) { const all = [built(c.x - 1, c.y - 1), built(c.x, c.y - 1), built(c.x - 1, c.y), built(c.x, c.y)], k = all[0]! + all[1]! + all[2]! + all[3]!; score += k < 1.5 ? -12 : k; }
    // The ship is best left somewhere near the middle, and not at one end.
    score -= Math.abs(from + (n - 1) / 2 - 0.5) * 0.8;
    if (score > top) { top = score; best = row; }
  }
  if (!best || top < n) return null;
  const far = (c: Corner) => (heart.face === face ? Math.hypot(c.x - heart.cx, c.y - heart.cy) : 0);
  return far(best[0]!) < far(best[n - 1]!) ? best.reverse() : best;
}
