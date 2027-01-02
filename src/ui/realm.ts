import { FACTIONS } from '../universe/civ';
import { heldAt } from '../universe/war';
import type { Vec3 } from '../core/math';

/** Red, green and blue of a "#rrggbb", 0 to 255. */
const rgb = (css: string) => [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16));
export interface Realm { faction: number; rival: number | null; strength: number }
/** Who holds what, as a square of the disc `half` light years to each side, row by row. The same reading for the galaxy map and for the page about the war. */
export function realms(size: number, half: number, mid: Vec3 = [0, 0, 0]): (Realm | null)[] {
  const out: (Realm | null)[] = [];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const h = heldAt([mid[0] + ((i + 0.5) / size - 0.5) * 2 * half, 0, mid[2] + ((j + 0.5) / size - 0.5) * 2 * half]);
    out.push(h.faction ? { faction: h.faction.id, rival: h.rival?.id ?? null, strength: h.strength } : null);
  }
  return out;
}
/** A map of the powers seen from above, with the space being fought over in stripes of both colours. */
export function warMap(size: number, half: number, here: Vec3, battles: readonly Vec3[]): HTMLCanvasElement {
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!, S = 170, k = size / S, cols = FACTIONS.map((f) => rgb(f.css)), R = realms(S, half);
  cv.width = cv.height = size;
  const small = document.createElement('canvas'), px = new ImageData(S, S); small.width = small.height = S;
  R.forEach((r, n) => {
    if (!r) return; const x = n % S, y = (n / S) | 0, near = [R[n - 1], R[n + 1], R[n - S], R[n + S]], edge = near.some((q) => q && q.faction !== r.faction), c = cols[r.rival !== null && (x + y) % 6 < 3 ? r.rival : r.faction]!, a = edge ? 1 : r.rival !== null ? 0.8 : 0.2 + 0.32 * Math.min(1, r.strength * 1.6);
    px.data.set([c[0]!, c[1]!, c[2]!, a * 255], n * 4);
  });
  small.getContext('2d')!.putImageData(px, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, S * k, S * k);
  const at = (p: Vec3) => [(p[0] / half / 2 + 0.5) * size, (p[2] / half / 2 + 0.5) * size] as const;
  for (const b of battles) { const [x, y] = at(b); g.fillStyle = '#ff8468'; g.strokeStyle = '#14121a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.stroke(); }
  const [x, y] = at(here); g.strokeStyle = '#14121a'; g.lineWidth = 6; const ring = () => { g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); }; ring(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; ring();
  return cv;
}
