import type { Vec3 } from '../core/math';
import { faceDir } from '../universe/cubesphere';
import { MODE_WORD, gridOf, phase, pointAt, whereAt, type Net, type Station } from '../universe/transit';
import { across, wayWords } from '../universe/journey';
import type { CityLayout } from '../universe/citylayout';
import type { Lens } from './mapink';

/** The lines on a map: every route in its colour, the stations on them, and where the trains are this minute. */
type V3 = { x: number; y: number; z: number };
interface Plot { lines: Float64Array[]; stops: Float64Array }
const plots = new WeakMap<Net, Plot>(), at = { s: 0, v: 0 }, p0: Vec3 = [0, 0, 0], DARK = 'rgba(12,13,17,0.9)';
/** Corners as directions from the middle of the planet. Those who share a street are drawn side by side. */
function plot(n: Net, N: number): Plot {
  let p = plots.get(n); if (p) return p;
  const dir = (x: number, y: number) => faceDir(n.face, (x * 2) / N - 1, (y * 2) / N - 1, [0, 0, 0] as Vec3), lines = n.lines.map((l) => {
    const g = l.grid, m = g.length / 2, o = new Float64Array((m + 1) * 3), off = (l.id - (n.lines.length - 1) / 2) * 0.035;
    for (let i = 0; i <= m; i++) { const j = (i % m) * 2; o.set(dir(g[j]! + off, g[j + 1]! + off), i * 3); } return o;
  }), stops = new Float64Array(n.stations.length * 3);
  n.stations.forEach((s, i) => { const [x, y] = gridOf(s), off = (s.line - (n.lines.length - 1) / 2) * 0.035; stops.set(dir(x + (s.axis ? 0 : off), y + (s.axis ? off : 0)), i * 3); });
  plots.set(n, (p = { lines, stops })); return p;
}
/** `k` is canvas pixels to a CSS pixel, `R` metres from the middle of the planet. */
export function drawLines(c: CanvasRenderingContext2D, lens: Lens, L: CityLayout, nets: readonly Net[], R: number, k: number, wide: number, time: number) {
  c.lineCap = c.lineJoin = 'round';
  for (const n of nets) {
    const p = plot(n, L.N);
    for (const pass of [0, 1]) p.lines.forEach((o, i) => { c.beginPath(); for (let j = 0; j < o.length; j += 3) { lens.to(o[j]! * R, o[j + 1]! * R, o[j + 2]! * R); if (j) c.lineTo(lens.px, lens.py); else c.moveTo(lens.px, lens.py); } c.lineWidth = (pass ? wide : wide + 2.2) * k; c.strokeStyle = pass ? n.lines[i]!.css : DARK; c.stroke(); });
    for (const l of n.lines) for (let v = 0; v < l.n; v++) { whereAt(l, phase(l, v, time), at); pointAt(l, at.s, p0); lens.to(p0[0], p0[1], p0[2]); c.fillStyle = DARK; c.beginPath(); c.arc(lens.px, lens.py, wide * 1.15 * k, 0, 7); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(lens.px, lens.py, wide * 0.6 * k, 0, 7); c.fill(); }
  }
}
export function drawStops(c: CanvasRenderingContext2D, lens: Lens, L: CityLayout, nets: readonly Net[], R: number, k: number, size: number, each?: (s: Station, n: Net, x: number, y: number) => void) {
  for (const n of nets) { const p = plot(n, L.N).stops; for (const s of n.stations) { lens.to(p[s.id * 3]! * R, p[s.id * 3 + 1]! * R, p[s.id * 3 + 2]! * R); c.beginPath(); c.arc(lens.px, lens.py, size * k, 0, 7); c.fillStyle = '#f6f3ec'; c.fill(); c.lineWidth = size * 0.62 * k; c.strokeStyle = n.lines[s.line]!.css; c.stroke(); each?.(s, n, lens.px, lens.py); } }
}
/** Where one gets on, planet axes: on the street itself. */
export function stopAt(L: CityLayout, n: Net, s: Station, R: number): V3 { const p = plot(n, L.N).stops, i = s.id * 3; return { x: p[i]! * R, y: p[i + 1]! * R, z: p[i + 2]! * R }; }
export const stopSub = (n: Net, s: Station) => `${n.lines[s.line]!.name}, ${MODE_WORD[s.mode].toLowerCase()}`;
/** The way there by public transport, in words, or nothing if walking is as quick. Points on the grid. */
export function advice(nets: readonly Net[], face: number, x0: number, y0: number, x1: number, y1: number): string {
  const w = across(nets.filter((n) => n.face === face), x0, y0, x1, y1); return w ? wayWords(w) : '';
}
