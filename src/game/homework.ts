import type { Doing } from '../universe/enclave/home-life';

/**
 * What hands do in a quarter: twelve numbers a body, as `act` in render/crowd.ts has them. Right hand, left hand, how much of a
 * crouch, how far bent over. Whoever is doing a thing together does it to the same beat, whoever is at work keeps their own time.
 */
const beat = (t: number, k: number) => Math.abs(Math.sin(t * k)), hump = (x: number) => Math.max(0, Math.sin(x));

export function work(what: Doing, seed: number, sat: boolean, time: number, A: Float32Array, o: number) {
  const t = time + (seed % 89) * 0.37, low = sat ? 0.38 : 0;
  const R = (x: number, y: number, z: number, k = 1) => { A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = k; }, L = (x: number, y: number, z: number, k = 1) => { A[o + 4] = x; A[o + 5] = y; A[o + 6] = z; A[o + 7] = k; };
  const body = (crouch: number, lean: number, twist = 0) => { if (!sat) A[o + 8] = crouch; A[o + 9] = lean; A[o + 10] = twist; };
  switch (what) {
    // Wiping, wrapping, putting things straight that were straight already.
    case 'serve': { const w = Math.sin(t * 1.9), idle = Math.sin(t * 0.31) > 0.2; if (idle) { R(0.24, 1.02, -0.34); L(-0.24, 1.02, -0.34); body(0, 0.1); } else { R(0.16 + 0.12 * w, 1.06, -0.4); L(-0.14 + 0.05 * w, 1.06, -0.36); body(0, 0.14, w * 0.06); } return; }
    case 'stir': { const w = t * 2.6; R(0.12 + 0.11 * Math.cos(w), 1.08 + 0.03 * Math.sin(w * 0.5), -0.44 + 0.08 * Math.sin(w)); L(-0.26, 1.0, -0.26, 0.8); body(0, 0.16, 0.05 * Math.cos(w)); return; }
    // Up to the mouth now and then, and a while over each mouthful.
    case 'eat': { const k = Math.pow(hump(t * 1.1), 3); L(-0.1, 1.12 - low, -0.3); R(0.09 - 0.03 * k, 1.16 + 0.36 * k - low, -0.31 + 0.12 * k); body(0, 0.05); return; }
    case 'hammer': { const p = (t * 0.85) % 1, up = p < 0.6 ? Math.sin((p / 0.6) * 1.5708) : Math.max(0, 1 - (p - 0.6) / 0.1); R(0.14 + 0.1 * up, 0.98 + 0.72 * up, -0.46 + 0.24 * up); L(-0.16, 0.99, -0.42); body(0.06, 0.24 - 0.16 * up, -0.1 * up); return; }
    case 'pray': { const b = Math.sin(t * 0.42), k = 0.5 + 0.5 * b; R(0.045, 1.24 - 0.05 * k, -0.24); L(-0.045, 1.24 - 0.05 * k, -0.24); body((seed & 3) === 0 ? 1 : 0, 0.12 + 0.24 * k); if ((seed & 3) === 0) { A[o + 1] = A[o + 1]! - 0.42; A[o + 5] = A[o + 5]! - 0.42; } return; }
    case 'tend': { const w = Math.sin(t * 2.1), k = hump(t * 0.6); R(0.14 + 0.07 * w, 0.4 + 0.12 * k, -0.52); L(-0.15, 0.38 + 0.05 * w, -0.48); body(0.97, 0.4); return; }
    case 'mend': { const w = Math.sin(t * 3.1); R(0.12 + 0.1 * w, 0.98 + 0.05 * w, -0.4); L(-0.13, 0.94, -0.38); body(0.12, 0.3, 0.04 * w); return; }
    case 'draw': { const w = Math.sin(t * 1.3); R(0.1, 1.1 + 0.16 * w, -0.42 + 0.14 * w); L(-0.1, 1.1 - 0.16 * w, -0.42 - 0.14 * w); body(0, 0.12 - 0.08 * w); return; }
    // To one beat: these go by the time and not by whose arms they are.
    case 'sway': { const w = Math.sin(time * 1.5), h = 1.32 + 0.1 * Math.sin(time * 0.75); R(0.42 + 0.1 * w, h + 0.1 * w, -0.2); L(-0.42 + 0.1 * w, h - 0.1 * w, -0.2); body(0.03 + 0.03 * beat(time, 1.5), 0, 0.16 * w); return; }
    case 'stamp': { const k = beat(time, 2.4), d = Math.pow(1 - k, 2); R(0.36, 1.05 + 0.42 * k, -0.24); L(-0.36, 1.05 + 0.42 * k, -0.24); body(0.3 * d, 0.1 * d, ((Math.floor((time * 2.4) / Math.PI) & 1) ? 1 : -1) * 0.14 * k); return; }
    case 'trade': { const a = Math.pow(hump(t * 1.7), 2), b = Math.pow(hump(t * 1.7 + 2.4), 2); R(0.26 + 0.08 * b, 1.08 + 0.28 * a, -0.34 - 0.1 * a); L(-0.26 - 0.08 * a, 1.08 + 0.28 * b, -0.34 - 0.1 * b); body(0, 0.05 + 0.08 * a, 0.08 * (a - b)); return; }
    // Four counts: out, up, out, down. Nobody has ever been a count behind.
    case 'drill': { const p = (time * 0.5) % 1, q = p * 4, n = Math.floor(q), e = Math.min(1, (q - n) * 3), at = [[0.3, 0.8, -0.05], [0.72, 1.36, -0.05], [0.26, 1.86, -0.1], [0.72, 1.36, -0.05]] as const, a = at[n]!, b = at[(n + 1) % 4]!, m = (i: 0 | 1 | 2) => a[i] + (b[i] - a[i]) * e; R(m(0), m(1), m(2)); L(-m(0), m(1), m(2)); body(n === 3 ? 0.25 * Math.sin(e * 3.1416) : 0, 0); return; }
    case 'clap': { const k = beat(time, 3.2), w = 0.03 + 0.17 * k; R(w, 1.22 - low, -0.34); L(-w, 1.22 - low, -0.34); body(0, 0.04); return; }
    case 'tell': { const w = Math.sin(t * 0.8), k = hump(t * 0.53); R(0.34 + 0.12 * w, 1.2 + 0.4 * k, -0.34); L(-0.3 - 0.08 * w, 1.12 + 0.2 * hump(t * 0.8 + 1), -0.32); body(0, 0.06, 0.4 * Math.sin(t * 0.23)); return; }
    // A string in one hand and the wind at the other end of it.
    case 'kite': { const w = Math.sin(t * 2.2); R(0.2, 1.72 + 0.08 * w, -0.28); L(-0.14, 1.2 - 0.08 * w, -0.3); body(0, -0.06, 0.1 * w); return; }
  }
}
