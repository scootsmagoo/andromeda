import type { CityLayout } from '../../citylayout';
import { faceDir } from '../../cubesphere';

/** Where the streets of a ward meet: eight by eight, each at the corner of its block that has the lower numbers, in the middle of both roads; and how a seat (render/seat.ts) has to turn for its x to run along the street. */
export function cross(L: Pick<CityLayout, 'N'>, face: number, x0: number, y0: number): { dir: [number, number, number]; turn: number }[] {
  const at = (x: number, y: number) => { const d: [number, number, number] = [0, 0, 0]; faceDir(face, (x * 2) / L.N - 1, (y * 2) / L.N - 1, d); return d; }, out: { dir: [number, number, number]; turn: number }[] = [];
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const d = at(x0 + i, y0 + j), n = at(x0 + i + 0.2, y0 + j), base = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = [base[1]! * d[2] - base[2]! * d[1], base[2]! * d[0] - base[0]! * d[2], base[0]! * d[1] - base[1]! * d[0]], l = Math.hypot(...x) || 1, e = [n[0] - d[0], n[1] - d[1], n[2] - d[2]]; for (let q = 0; q < 3; q++) x[q]! /= l;
    const c = [x[1]! * e[2]! - x[2]! * e[1]!, x[2]! * e[0]! - x[0]! * e[2]!, x[0]! * e[1]! - x[1]! * e[0]!]; out.push({ dir: d, turn: Math.atan2(c[0]! * d[0] + c[1]! * d[1] + c[2]! * d[2], x[0]! * e[0]! + x[1]! * e[1]! + x[2]! * e[2]!) }); } return out;
}
