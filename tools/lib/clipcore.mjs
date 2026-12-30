// What is drawn against what can be walked into. Pure: used by tools/clip.mjs in the page and by tests/clip.test.ts without one.
//   compare(tris, { R, step, ground(x, z), foot(x, y, z), why? }) → { red, blue, H, keep }
// `tris`: arrays of nine numbers, y up. `foot` says where feet come to rest near a spot, or NaN if there is no standing there.
// `why(x, y, z)`: true if there is a good reason besides the drawing for being stopped there. `pause`: awaited now and then.
export async function compare(tris, { R, step = 0.4, ground, foot, why = () => false, pause = null }) {
  const N = Math.ceil((R * 2) / step) + 1, at = (i) => i * step - R, C = 0.5, cells = new Map(), key = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C), keep = [];
  for (const t of tris) {
    const ux = t[3] - t[0], uy = t[4] - t[1], uz = t[5] - t[2], vx = t[6] - t[0], vy = t[7] - t[1], vz = t[8] - t[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, A = Math.hypot(nx, ny, nz); if (A < 1e-9) continue;
    const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)); if ((A / long < 0.045 && long > 0.4) || Math.abs(ny / A) > 0.85) continue; // ropes, and floors
    keep.push(t); const x0 = Math.min(t[0], t[3], t[6]), x1 = Math.max(t[0], t[3], t[6]), z0 = Math.min(t[2], t[5], t[8]), z1 = Math.max(t[2], t[5], t[8]);
    for (let x = Math.floor(x0 / C); x <= Math.floor(x1 / C); x++) for (let z = Math.floor(z0 / C); z <= Math.floor(z1 / C); z++) { const k = x * 4096 + z; let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(keep.length - 1); }
  }
  /** Whether a line from one spot to another meets anything drawn. */
  const cross = (ax, y0, az, bx, y1, bz) => {
    const dx = bx - ax, dy = y1 - y0, dz = bz - az, seen = new Set(); for (let i = 0; i <= 4; i++) seen.add(key(ax + dx * i / 4, az + dz * i / 4));
    for (const k of seen) for (const n of cells.get(k) ?? []) {
      const t = keep[n], e1x = t[3] - t[0], e1y = t[4] - t[1], e1z = t[5] - t[2], e2x = t[6] - t[0], e2y = t[7] - t[1], e2z = t[8] - t[2], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
      const sx = ax - t[0], sy = y0 - t[1], sz = az - t[2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; const s = (e2x * qx + e2y * qy + e2z * qz) / det; if (s >= 0 && s <= 1) return true;
    } return false; };
  // Everything drawn as dots a hand apart, thin things and flat things as well: a body is stopped by something if there is a dot within reach of it.
  const dots = new Map(), had = new Set();
  for (const t of tris) {
    const n = Math.min(80, Math.max(1, Math.ceil(Math.max(Math.hypot(t[3] - t[0], t[4] - t[1], t[5] - t[2]), Math.hypot(t[6] - t[0], t[7] - t[1], t[8] - t[2]), Math.hypot(t[6] - t[3], t[7] - t[4], t[8] - t[5])) / 0.22)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, x = t[0] * w + t[3] * u + t[6] * v, y = t[1] * w + t[4] * u + t[7] * v, z = t[2] * w + t[5] * u + t[8] * v, q = `${Math.round(x * 9)},${Math.round(y * 9)},${Math.round(z * 9)}`; if (had.has(q)) continue; had.add(q); const k = key(x, z); let l = dots.get(k); if (!l) dots.set(k, (l = [])); l.push([x, y, z]); }
  }
  const drawnNear = (x, y, z, r) => { for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const d of dots.get(i * 4096 + j) ?? []) if (d[1] > y + 0.12 && d[1] < y + 1.85 && (d[0] - x) ** 2 + (d[2] - z) ** 2 < r * r) return true; return false; };
  // One spot can have more than one floor: `H` holds every height that has been stood at there.
  const H = Array.from({ length: N * N }, () => null), line = [], red = [], blue = [], add = (k, y) => { (H[k] ??= []).push(y); line.push([k, y]); };
  for (let i = 0; i < N; i++) for (const [a, b] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) { const k = b * N + a; if (H[k]) continue; const y = foot(at(a), ground(at(a), at(b)) + 0.1, at(b)); if (y === y) add(k, y); }
  for (let n = 0; n < line.length; n++) {
    const [k, y] = line[n], i = k % N, j = (k - i) / N, x = at(i), z = at(j); if (pause && n % 400 === 0) await pause();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const o = b * N + a, X = at(a), Z = at(b); let h = H[o]?.find((q) => Math.abs(q - y) < 1.2);
      if (h === undefined) {
        h = foot(X, y + 0.1, Z);
        if (h !== h) {
          // Stopped. By what? A body is 0.4 wide, and a hand's breadth more is forgiven.
          const low = ground(X, Z), seen = drawnNear(X, y, Z, 0.7) || (low < y - 0.5 && drawnNear(X, low, Z, 0.7)); // over an edge, what is below counts
          if (!seen && Math.abs(ground(X, Z) - ground(x, z)) < 0.45 && !why(X, y + 0.1, Z)) blue.push([X, y, Z]); continue;
        }
        if (!H[o]?.some((q) => Math.abs(q - h) < 1.2)) add(o, h);
      }
      if (Math.abs(h - y) < 0.8) { let c = 0; for (const u of [0.7, 1.1, 1.5]) if (cross(x, y + u, z, X, h + u, Z)) c++; if (c >= 2) red.push([(x + X) / 2, (y + h) / 2, (z + Z) / 2]); }
    }
  }
  return { red, blue, H, keep, N, at, walked: line.length };
}
export const heap = (l) => { const out = []; for (const c of l) { const o = out.find((q) => Math.hypot(q.x - c[0], q.z - c[2]) < 1.6 && Math.abs(q.y - c[1]) < 1.5); if (o) o.n++; else out.push({ x: +c[0].toFixed(1), y: +c[1].toFixed(1), z: +c[2].toFixed(1), n: 1 }); } return out.sort((a, b) => b.n - a.n); };
