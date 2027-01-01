import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { Noise } from '../../core/noise';
import { Rng } from '../../core/rng';

/** The ways through the hollow one: two winding tunnels and the chamber they meet in. Metres from its middle. No drawing here. */
export interface P { x: number; y: number; z: number }
export const HOLLOW = 5200, CORE = 900;
const STEP = 40;
const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a: P, b: P) => a.x * b.x + a.y * b.y + a.z * b.z, cross = (a: P, b: P): P => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: P): P => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; }, mix = (a: P, b: P, c: P, i: number, j: number, k: number): P => ({ x: a.x * i + b.x * j + c.x * k, y: a.y * i + b.y * j + c.y * k, z: a.z * i + b.z * j + c.z * k });
export const across = (d: P): [P, P] => { const u = unit(Math.abs(d.y) < 0.9 ? cross({ x: 0, y: 1, z: 0 }, d) : cross({ x: 1, y: 0, z: 0 }, d)); return [u, cross(d, u)]; };

export interface Near { /** Metres along, and out from the middle of the tunnel. */ s: number; d: number }
/** A tunnel: a line with a width, and which way is which along it. */
export class Route {
  readonly p: P[] = []; readonly t: P[] = []; readonly u: P[] = []; readonly v: P[] = []; readonly r: number[] = []; readonly length: number;
  constructor(line: P[], width: (s: number, all: number) => number) {
    // Walked in even steps, so that metres along it are metres.
    let left = 0, at = line[0]!; this.p.push(at); for (let i = 1; i < line.length; i++) { const b = line[i]!; let d = sub(b, at), l = Math.hypot(d.x, d.y, d.z); while (left + l >= STEP) { const k = (STEP - left) / l; at = { x: at.x + d.x * k, y: at.y + d.y * k, z: at.z + d.z * k }; this.p.push(at); left = 0; d = sub(b, at); l = Math.hypot(d.x, d.y, d.z); if (l < 1e-9) break; } left += l; at = b; }
    const n = this.p.length; this.length = (n - 1) * STEP;
    for (let i = 0; i < n; i++) this.t.push(unit(sub(this.p[Math.min(n - 1, i + 1)]!, this.p[Math.max(0, i - 1)]!)));
    let [u] = across(this.t[0]!); for (let i = 0; i < n; i++) { const t = this.t[i]!, k = dot(u, t); u = unit({ x: u.x - t.x * k, y: u.y - t.y * k, z: u.z - t.z * k }); this.u.push(u); this.v.push(cross(t, u)); this.r.push(width(i * STEP, this.length)); }
  }
  private pick(s: number): [number, number] { const k = clamp(s / STEP, 0, this.p.length - 1.0001), i = Math.floor(k); return [i, k - i]; }
  at(s: number, out: P): P { const [i, f] = this.pick(s), a = this.p[i]!, b = this.p[i + 1]!; out.x = lerp(a.x, b.x, f); out.y = lerp(a.y, b.y, f); out.z = lerp(a.z, b.z, f); return out; }
  dir(s: number, out: P): P { const [i, f] = this.pick(s), a = this.t[i]!, b = this.t[i + 1]!; out.x = lerp(a.x, b.x, f); out.y = lerp(a.y, b.y, f); out.z = lerp(a.z, b.z, f); return out; }
  wide(s: number) { const [i, f] = this.pick(s); return lerp(this.r[i]!, this.r[i + 1]!, f); }
  /** Off to one side: `a` round from `u`, `d` metres out. */
  side(s: number, a: number, d: number, out: P): P { const [i] = this.pick(s), u = this.u[i]!, v = this.v[i]!, c = Math.cos(a) * d, n = Math.sin(a) * d; this.at(s, out); out.x += u.x * c + v.x * n; out.y += u.y * c + v.y * n; out.z += u.z * c + v.z * n; return out; }
  /** The nearest place in it to a point. */
  near(x: number, y: number, z: number, o: Near): Near {
    const P = this.p, n = P.length, d2 = (i: number) => { const p = P[i]!; return (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; }; let b = 0, bd = Infinity; for (let i = 0; i < n; i += 4) { const d = d2(i); if (d < bd) { bd = d; b = i; } }
    for (let i = Math.max(0, b - 3), e = Math.min(n - 1, b + 3); i <= e; i++) { const d = d2(i); if (d < bd) { bd = d; b = i; } }
    let s = 0, m = Infinity; for (let i = Math.max(0, b - 1); i <= Math.min(n - 2, b); i++) { const a = P[i]!, c = P[i + 1]!, ux = c.x - a.x, uy = c.y - a.y, uz = c.z - a.z, f = clamp(((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / (ux * ux + uy * uy + uz * uz), 0, 1), d = Math.hypot(x - a.x - ux * f, y - a.y - uy * f, z - a.z - uz * f); if (d < m) { m = d; s = (i + f) * STEP; } }
    o.s = s; o.d = m; return o;
  }
}
/** Everything about one hollow mountain that has to be the same for everybody. `skin` is how far out the rock goes in a direction. */
export function dig(seed: number, skin: (d: P) => number): { way: Route; back: Route; /** Where the mountain will split, and across the split. */ gash: P; edge: P } {
  const r = new Rng(seed ^ 0x401e), n = new Noise(seed ^ 0x22), z = r.range(-0.5, 0.5), a = r.range(0, TAU), q = Math.sqrt(1 - z * z), m: P = { x: Math.cos(a) * q, y: z, z: Math.sin(a) * q };
  const [e, f] = across(m), curl = (from: P, u: P, w: P, turn: number, bend: number, R: number): P[] => {
    const out: P[] = [], N = 420; for (let i = 0; i <= N; i++) { const k = i / N, th = turn * smoothstep(0.06, 0.97, k), ps = bend * Math.sin(k * 5.4) + 0.12 * Math.sin(k * 17 + bend * 9), rad = lerp(R + 420, CORE - 60, k < 0.07 ? k * 1.6 : lerp(0.112, 1, ((k - 0.07) / 0.93) ** 0.92)), c = Math.cos(th), s = Math.sin(th); out.push(mix(from, u, w, rad * c, rad * s * Math.cos(ps), rad * s * Math.sin(ps))); } return out;
  };
  const halls = (seedling: number) => (s: number, all: number) => { const mouth = 1 + 0.75 * smoothstep(900, 380, s) + 0.5 * smoothstep(all - 380, all - 40, s), hall = Math.max(smoothstep(520, 260, Math.abs(s - all * 0.36)), smoothstep(560, 300, Math.abs(s - all * 0.7))); return (128 + 24 * n.get(s * 0.0021, seedling, 0.5) + 150 * hall) * mouth; };
  const way = new Route(curl(m, e, f, 3.5 * (r.chance(0.5) ? 1 : -1), 0.42, skin(m)), halls(1.5));
  let back = way, best = -1;
  for (let i = 0; i < 26; i++) {
    const th = r.range(0, TAU), up = r.range(-1, 1), g = Math.sqrt(1 - up * up), d: P = { x: Math.cos(th) * g, y: up, z: Math.sin(th) * g }, [u, w] = across(d), c = new Route(curl(d, u, w, 1.5 * (r.chance(0.5) ? 1 : -1), 0.3, skin(d)), halls(7.5)); let far = Infinity;
    const o = { s: 0, d: 0 }; for (let k = 0; k < c.p.length; k += 5) { const p = c.p[k]!; if (Math.hypot(p.x, p.y, p.z) < CORE + 260) continue; far = Math.min(far, way.near(p.x, p.y, p.z, o).d); } { const x = c.p[c.p.length - 1]!, y = way.p[way.p.length - 1]!; if (dot(unit(x), unit(y)) > -0.1) far *= 0.3; }
    if (far > best) { best = far; back = c; } if (best > 900) break;
  }
  let gash: P = m, gb = -2; for (let i = 0; i < 60; i++) { const th = r.range(0, TAU), up = r.range(-1, 1), g = Math.sqrt(1 - up * up), d: P = { x: Math.cos(th) * g, y: up, z: Math.sin(th) * g }; let w = 2; for (const R of [way, back]) for (let k = 0; k < R.p.length; k += 6) { const p = R.p[k]!; if (Math.hypot(p.x, p.y, p.z) > CORE + 400) w = Math.min(w, 1 - dot(unit(p), d)); } if (w > gb) { gb = w; gash = d; } }
  return { way, back, gash, edge: across(gash)[0] };
}
