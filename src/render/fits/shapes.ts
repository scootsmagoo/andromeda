import type { Soup } from '../streetkit';

/** A box by its middle and half sizes, turned by `a` about the upright, in whatever has been put on the brush. Without a floor: nobody lies under these. */
export function cube(g: Soup, x: number, y: number, z: number, hx: number, hy: number, hz: number, a = 0, floor = false) {
  const c = Math.cos(a), s = Math.sin(a), X = (i: number, k: number) => x + i * hx * c - k * hz * s, Z = (i: number, k: number) => z + i * hx * s + k * hz * c, t = y + hy, b = y - hy;
  for (const [i, k, j, l] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]] as const) g.quad(X(i, k), t, Z(i, k), X(j, l), t, Z(j, l), X(j, l), b, Z(j, l), X(i, k), b, Z(i, k));
  g.quad(X(-1, -1), t, Z(-1, -1), X(1, -1), t, Z(1, -1), X(1, 1), t, Z(1, 1), X(-1, 1), t, Z(-1, 1));
  if (floor) g.quad(X(-1, 1), b, Z(-1, 1), X(1, 1), b, Z(1, 1), X(1, -1), b, Z(1, -1), X(-1, -1), b, Z(-1, -1));
}
