/** The line of the cable car: from one end to the other over whatever is highest on the way, where it is held up by a mast. All in shares of the way and metres. */
export interface Line { /** Where the mast is, 0 to 1. */ at: number; /** How high the car's floor is there. */ y: number; /** The roof it stands on. */ foot: number }
const CLEAR = 7, SAG = 9;
export function lineOver(y0: number, y1: number, roof: (t: number) => number): Line { let at = 0.5, foot = -1e9; for (let i = 8; i <= 92; i++) { const r = roof(i / 100) - (y0 + ((y1 - y0) * i) / 100); if (r > foot) { foot = r; at = i / 100; } } const r = roof(at), base = y0 + (y1 - y0) * at; return { at, y: Math.max(base - 2, r + CLEAR), foot: r }; }
/** How high the floor of the car is. */
export function carY(l: Line, y0: number, y1: number, t: number): number { const a = t < l.at, u = a ? t / l.at : (t - l.at) / (1 - l.at), p = a ? y0 : l.y, q = a ? l.y : y1, w = a ? l.at : 1 - l.at; return p + (q - p) * u - SAG * w * w * 4 * u * (1 - u); }
