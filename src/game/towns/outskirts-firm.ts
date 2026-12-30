import type { Kit } from '../../render/stationkit';
import { inTo, type Slab } from '../../universe/solids';
import { Spans } from '../spans';

/** Lots with outlines nobody would describe in boxes. What is drawn there is what is in the way, column by column, on top of whatever boxes there are. */
export const FIRM: ReadonlySet<string> = new Set(['solar', 'quarry', 'hulks', 'villa', 'wayside', 'scopes', 'icerig', 'landing', 'crystals', 'waves']);

/** Everything in a kit big enough to bump into, a few triangles at a time. Wire, bunting and the like let people by. */
export function* firm(k: Kit, R: number, slabs: readonly Slab[] = []): Generator<void, Spans | null> {
  const P = k.pos, I = k.idx, lo: [number, number, number] = [1e9, 1e9, 1e9], hi: [number, number, number] = [-1e9, -1e9, -1e9];
  for (let i = 0; i < k.nv * 3; i += 3) { const x = P[i]!, y = P[i + 1]!, z = P[i + 2]!; if (Math.hypot(x, z) > R + 8) continue; lo[0] = Math.min(lo[0], x); hi[0] = Math.max(hi[0], x); lo[1] = Math.min(lo[1], y); hi[1] = Math.max(hi[1], y); lo[2] = Math.min(lo[2], z); hi[2] = Math.max(hi[2], z); }
  if (hi[0] < lo[0]) return null; yield;
  // Nobody walks into what is eighteen metres up, and heights are told apart better without it.
  const top = Math.min(hi[1], lo[1] + 18), S = new Spans(lo, [hi[0], top, hi[2]], R > 60 ? 0.45 : 0.35); let work = 0;
  for (let t = 0; t < k.ni; t += 3) {
    const a = I[t]! * 3, b = I[t + 1]! * 3, c = I[t + 2]! * 3, ax = P[a]!, ay = P[a + 1]!, az = P[a + 2]!, bx = P[b]!, by = P[b + 1]!, bz = P[b + 2]!, cx = P[c]!, cy = P[c + 1]!, cz = P[c + 2]!;
    if (Math.min(ay, by, cy) > top || Math.hypot(ax, az) > R + 8) continue;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, twice = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz));
    if (twice < 0.05 || twice / long < 0.085) { if ((work += 1) > 2500) { work = 0; yield; } continue; }
    S.tri(ax, ay, az, bx, by, bz, cx, cy, cz); if ((work += 4 + (long / S.cell) ** 2 * 2) > 2500) { work = 0; yield; }
  }
  for (let m = 0; m < S.nz; m += 14) { S.close(1.2, m, m + 14); yield; }
  // Stairs and ramps have a floor of their own already. A steep one seen as columns would be a wall.
  for (const s of slabs) { if (Math.abs(s.sx ?? 0) + Math.abs(s.sz ?? 0) < 0.25) continue; const r = Math.hypot(s.hx, s.hz) + 0.3; for (let m = 0; m < S.nz; m++) { const z = lo[2] + m * S.cell; if (Math.abs(z - s.z) > r) continue; for (let i = 0; i < S.nx; i++) { const x = lo[0] + i * S.cell; if (Math.abs(x - s.x) > r) continue; const [u, v] = inTo(s, x, z); if (Math.abs(u) > s.hx || Math.abs(v) > s.hz + 0.1) continue; const y = s.y + (s.sx ?? 0) * u + (s.sz ?? 0) * v; S.sweep(i, m, y - 0.45, y + 1.9); } } }
  return S;
}
