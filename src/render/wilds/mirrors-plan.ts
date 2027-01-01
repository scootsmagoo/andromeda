import * as THREE from 'three';
import { Rng } from '../../core/rng';

/** Where everything is among the Thousand Mirrors, and the sums light goes by. Metres from the middle of the star. No drawing here. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const STAR = 1800, CAGE = 22e3, COUNT = 1000;

/** The big mirrors that the light is led along, one after another. `from`: whose light reaches it (-1 the star's own). */
export interface KeyDef { name: string; p: V3; r: number; from: number; /** Where it ought to send the light: another key, or a place. */ to: number | PlaceId; }
export type PlaceId = 'town' | 'lily' | 'prism' | 'garden' | 'slate';
export const PLACE: Record<PlaceId, { p: V3; r: number }> = {
  town: { p: V(9e3, -3e3, 33e3), r: 900 }, lily: { p: V(0, 34e3, 10e3), r: 1500 }, prism: { p: V(-32e3, -12e3, 4e3), r: 620 }, garden: { p: V(-38.5e3, -3e3, -2e3), r: 1450 }, slate: { p: V(-20e3, 42e3, -14e3), r: 7000 },
};
export const KEYS: readonly KeyDef[] = [
  { name: 'The Morning Mirror', p: V(-8e3, 4e3, 25e3), r: 1150, from: -1, to: 'town' },
  { name: 'The Shoulder', p: V(14e3, 22e3, 12e3), r: 1150, from: -1, to: 2 },
  { name: 'The High Mirror', p: V(-6e3, 52e3, 16e3), r: 1150, from: 1, to: 'lily' },
  { name: 'First relay', p: V(16e3, -22e3, 8e3), r: 1000, from: -1, to: 4 }, { name: 'Second relay', p: V(8e3, -31e3, 0), r: 1000, from: 3, to: 5 }, { name: 'Third relay', p: V(-4e3, -33e3, 8e3), r: 1000, from: 4, to: 6 },
  { name: 'Fourth relay', p: V(-16e3, -29e3, 0), r: 1000, from: 5, to: 7 }, { name: 'Last relay', p: V(-25e3, -22e3, 10e3), r: 1000, from: 6, to: 'prism' },
];
export const RELAYS = [3, 4, 5, 6, 7] as const;
export const targetOf = (k: number) => { const t = KEYS[k]!.to; return typeof t === 'number' ? KEYS[t]!.p : PLACE[t].p; };
/** Which way the flower faces when it is open: up at the High Mirror, but not quite. */
export const LILY_UP = KEYS[2]!.p.clone().sub(PLACE.lily.p).normalize();
/** Out of the flower and toward where the fleet comes from. */
export const FLEET = V(4e3, 16e3, 100e3).normalize();

const a = V(), b = V(), c = V();
/** Which way a mirror at `p` has to face to throw the star's light along `out`: half way between the two. */
export function facing(p: V3, out: V3, n: V3): V3 { n.copy(p); if (n.lengthSq() < 1) n.set(0, 1, 0); n.normalize(); n.subVectors(out, n); return n.lengthSq() < 1e-8 ? n.copy(p).normalize().negate() : n.normalize(); }
/** The same with the light coming from anywhere: `along` is the way it is going. */
export function facingFrom(along: V3, out: V3, n: V3): V3 { n.subVectors(out, along); return n.lengthSq() < 1e-8 ? n.copy(out) : n.normalize(); }
/** Light going along `d` meets a mirror facing `n`. */
export const bounce = (d: V3, n: V3, out: V3) => { const k = 2 * d.dot(n); return out.set(d.x - k * n.x, d.y - k * n.y, d.z - k * n.z); };
/** Metres from a point to a piece of straight line, and how far along that was. */
export function segGap(p: V3, s: V3, e: V3): number { a.subVectors(e, s); b.subVectors(p, s); const t = Math.min(1, Math.max(0, b.dot(a) / Math.max(a.lengthSq(), 1))); return b.addScaledVector(a, -t).length(); }
/** How far along a line it comes nearest to a point, if it passes within `r` of it. */
export function meets(from: V3, dir: V3, p: V3, r: number): number { c.subVectors(p, from); const t = c.dot(dir); return t > 0 && c.addScaledVector(dir, -t).lengthSq() < r * r ? t : Infinity; }

export interface Glass { p: V3; r: number; /** At rest: which way it leans, and how it wanders. */ lean: V3; seed: number }
/** Straight lines that have to stay clear: the light to each big mirror, and from it. */
export const lanes = (): [V3, V3, number][] => KEYS.flatMap((k, i) => [...(k.from < 0 ? [[V(), k.p, k.r * 1.1] as [V3, V3, number]] : []), [k.p, targetOf(i), 1050] as [V3, V3, number]]);
/** The thousand. Spread as evenly as seeds in a sunflower, then shaken. */
export function layout(seed: number): Glass[] {
  const r = new Rng(seed), L = lanes(), out: Glass[] = [], M = 1230;
  for (let i = 0; i < M && out.length < COUNT; i++) {
    const k = (i * 617) % M, y = 1 - (2 * (k + 0.5)) / M, w = k * 2.39996323, s = Math.sqrt(1 - y * y), size = r.range(620, 1080), p = V(Math.cos(w) * s, y, Math.sin(w) * s).multiplyScalar(CAGE + r.gauss() * 900 + (r.chance(0.06) ? r.range(1500, 4500) : 0)); p.x += r.range(-260, 260); p.z += r.range(-260, 260);
    if (L.some(([s0, e0, w0]) => segGap(p, s0, e0) < w0 + size) || KEYS.some((q) => q.p.distanceTo(p) < q.r + size + 500)) { r.next(); continue; }
    // Most still look more or less at the star. Some have long since lost interest.
    const off = r.chance(0.2) ? 1.1 : 0.42, lean = p.clone().normalize().negate().add(V(r.gauss(), r.gauss(), r.gauss()).multiplyScalar(off)).normalize(); out.push({ p, r: size, lean, seed: r.next() });
  }
  return out;
}
/** Two directions square to the way a mirror faces, turned by its seed: the same sums as in the shader. */
export function basis(n: V3, seed: number, x: V3, y: V3) { x.set(0, 1, 0); if (Math.abs(n.y) > 0.9) x.set(1, 0, 0); x.cross(n).normalize(); y.crossVectors(n, x); const w = seed * 6.2831853, cs = Math.cos(w), sn = Math.sin(w), ax = x.x, ay = x.y, az = x.z; x.multiplyScalar(cs).addScaledVector(y, sn); y.multiplyScalar(cs); y.x -= ax * sn; y.y -= ay * sn; y.z -= az * sn; }
/** Metres from a point to a flat round plate. */
export function plateGap(p: V3, at: V3, n: V3, r: number, thick = 45): number { const dx = p.x - at.x, dy = p.y - at.y, dz = p.z - at.z, h = dx * n.x + dy * n.y + dz * n.z, q = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)); return Math.hypot(Math.max(q - r, 0), h) - thick; }
/** Where a line goes through a plate: metres, or Infinity. */
export function plateHit(from: V3, dir: V3, at: V3, n: V3, r: number): number { const k = dir.x * n.x + dir.y * n.y + dir.z * n.z; if (Math.abs(k) < 1e-5) return Infinity; const t = ((at.x - from.x) * n.x + (at.y - from.y) * n.y + (at.z - from.z) * n.z) / k; if (t < 0) return Infinity; const x = from.x + dir.x * t - at.x, y = from.y + dir.y * t - at.y, z = from.z + dir.z * t - at.z; return x * x + y * y + z * z < r * r ? t : Infinity; }

/** What somebody has written in light, as short a word as can be: three letters a point, a dot where the pen was lifted. */
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export type Stroke = [number, number][];
export function pack(s: Stroke[]): string { const q = (v: number) => Math.round((Math.min(1, Math.max(-1, v)) * 0.5 + 0.5) * 511); return s.filter((l) => l.length).map((l) => l.map(([x, y]) => { const n = q(x) * 512 + q(y); return DIGITS[n >> 12]! + DIGITS[(n >> 6) & 63]! + DIGITS[n & 63]!; }).join('')).join('.'); }
export function unpack(w: string): Stroke[] { return w.split('.').filter(Boolean).map((l) => { const o: Stroke = []; for (let i = 0; i + 2 < l.length; i += 3) { const n = Math.max(0, DIGITS.indexOf(l[i]!)) * 4096 + Math.max(0, DIGITS.indexOf(l[i + 1]!)) * 64 + Math.max(0, DIGITS.indexOf(l[i + 2]!)); o.push([((n >> 9) / 511) * 2 - 1, ((n & 511) / 511) * 2 - 1]); } return o; }); }
