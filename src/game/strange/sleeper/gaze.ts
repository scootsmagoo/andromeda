import * as THREE from 'three';

/**
 * What can really be seen, and so what must hold still. A thing is seen if any of it is inside the picture and nothing solid is in the way,
 * or if the picture has a looking-glass in it and the thing is in that. Everything else in the dream may do as it likes.
 */
type V3 = THREE.Vector3;
const a_ = new THREE.Vector3(), b_ = new THREE.Vector3(), c_ = new THREE.Vector3(), m_ = new THREE.Vector3(), q_ = new THREE.Quaternion();
/** A flat glass, upright: its middle, which way it faces, and half its width and height. */
export interface Glass { at: V3; n: V3; hw: number; hh: number }
export type Hides = (from: V3, to: V3) => boolean;

export class Gaze {
  readonly eye = new THREE.Vector3(); readonly right = new THREE.Vector3(1, 0, 0); readonly up = new THREE.Vector3(0, 1, 0); readonly ahead = new THREE.Vector3(0, 0, -1);
  private inv = new THREE.Quaternion(); private tx = 1; private ty = 1; private sx = 1; private sy = 1;
  glasses: readonly Glass[] = []; hides: Hides | null = null;
  /** `fov` is the whole height of the picture, degrees. A little is added all round, so that nothing is caught at the very edge. */
  set(eye: V3, quat: THREE.Quaternion, fov: number, aspect: number, spare = 1.06) {
    this.eye.copy(eye); this.inv.copy(quat).invert(); this.right.set(1, 0, 0).applyQuaternion(quat); this.up.set(0, 1, 0).applyQuaternion(quat); this.ahead.set(0, 0, -1).applyQuaternion(quat);
    this.ty = Math.tan((fov * Math.PI) / 360) * spare; this.tx = this.ty * aspect; this.sx = Math.hypot(1, this.tx); this.sy = Math.hypot(1, this.ty);
  }
  /** Whether any of a ball is within the edges of the picture, never mind what is in front of it. */
  framed(p: V3, r: number): boolean {
    a_.copy(p).sub(this.eye).applyQuaternion(this.inv); const z = -a_.z;
    return z > -r && Math.abs(a_.x) - z * this.tx < r * this.sx && Math.abs(a_.y) - z * this.ty < r * this.sy;
  }
  /** Straight at it, through nothing but air. */
  plain(p: V3, r: number): boolean {
    if (!this.framed(p, r)) return false; const h = this.hides; if (!h) return true;
    if (!h(this.eye, p)) return true; if (r < 0.2) return false;
    for (const [x, y] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]] as const) if (!h(this.eye, c_.copy(p).addScaledVector(this.right, x * r).addScaledVector(this.up, y * r))) return true;
    return false;
  }
  /** In a glass that is itself in view. */
  mirrored(p: V3, r: number): boolean { for (const g of this.glasses) if (this.inGlass(g, p, r)) return true; return false; }
  private inGlass(g: Glass, p: V3, r: number): boolean {
    const de = b_.copy(this.eye).sub(g.at).dot(g.n), dp = b_.copy(p).sub(g.at).dot(g.n); if (de <= 0 || dp <= -r) return false;
    // Where it seems to be, behind the glass; and where the line to that goes through.
    m_.copy(p).addScaledVector(g.n, -2 * dp); if (!this.framed(m_, r)) return false;
    const t = de / Math.max(1e-6, de + Math.max(dp, 0)), hit = c_.copy(this.eye).lerp(m_, t).sub(g.at), across = b_.set(g.n.z, 0, -g.n.x), w = r * t;
    if (Math.abs(hit.dot(across)) > g.hw + w || Math.abs(hit.y) > g.hh + w) return false;
    const h = this.hides; if (!h) return true; hit.add(g.at).addScaledVector(g.n, 0.05); const at = hit.clone(); return !h(this.eye, at) && !h(at, p);
  }
  sees(p: V3, r: number): boolean { return this.plain(p, r) || this.mirrored(p, r); }
  /** Whether they are looking at the front of something: `face` is which way it points. */
  fronted(p: V3, face: V3, r: number): boolean {
    if (this.plain(p, r) && b_.copy(this.eye).sub(p).dot(face) > 0) return true;
    for (const g of this.glasses) if (this.inGlass(g, p, r)) { const dp = b_.copy(p).sub(g.at).dot(g.n), n = face.dot(g.n); m_.copy(p).addScaledVector(g.n, -2 * dp); c_.copy(face).addScaledVector(g.n, -2 * n); if (b_.copy(this.eye).sub(m_).dot(c_) > 0) return true; }
    return false;
  }
}
void q_;

/** Something that may change behind your back: how long since anybody saw it. */
export class Unseen {
  /** Seconds out of sight, 0 while it is being watched. */ t = 0;
  /** Has been seen since it last changed. Nothing changes twice without having been looked at in between. */ met = false;
  constructor(readonly at: V3, public r: number) {}
  step(dt: number, g: Gaze): boolean { if (g.sees(this.at, this.r)) { this.t = 0; this.met = true; return true; } this.t += dt; return false; }
  /** True once, when it has been out of sight for `wait` seconds after having been seen. */
  turn(wait = 0.25): boolean { if (!this.met || this.t < wait) return false; this.met = false; return true; }
}

/** A box to be bumped into, stood on, and not seen through. `a` turns it about y. */
export interface Slab { x: number; z: number; hx: number; hz: number; b: number; t: number; a?: number; /** See-through, or too thin to hide anything. */ clear?: boolean; /** Can be taken away. */ off?: boolean }
const turn = (s: Slab, x: number, z: number): [number, number] => { const dx = x - s.x, dz = z - s.z, a = s.a ?? 0; if (!a) return [dx, dz]; const c = Math.cos(a), n = Math.sin(a); return [dx * c - dz * n, dx * n + dz * c]; };
/** Whether a straight line from one place to another goes through a box. */
export function pierces(s: Slab, p: V3, q: V3): boolean {
  const [ax, az] = turn(s, p.x, p.z), [bx, bz] = turn(s, q.x, q.z), o = [ax, p.y, az], d = [bx - ax, q.y - p.y, bz - az], lo = [-s.hx, s.b, -s.hz], hi = [s.hx, s.t, s.hz]; let t0 = 0.001, t1 = 0.999;
  for (let i = 0; i < 3; i++) { if (Math.abs(d[i]!) < 1e-9) { if (o[i]! < lo[i]! || o[i]! > hi[i]!) return false; continue; } let u = (lo[i]! - o[i]!) / d[i]!, v = (hi[i]! - o[i]!) / d[i]!; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false; }
  return true;
}
export const inside = (s: Slab, p: V3, r = 0) => { if (s.off || p.y < s.b - r || p.y > s.t + r) return false; const [x, z] = turn(s, p.x, p.z); return Math.abs(x) < s.hx + r && Math.abs(z) < s.hz + r; };
/** Pushes a body stood at `p` out sideways, if it cannot step up on to it. */
export function shove(s: Slab, p: V3, r: number, step = 0.62, tall = 1.75) {
  if (s.off || p.y > s.t - step || p.y + tall < s.b) return; const a = s.a ?? 0; let [x, z] = turn(s, p.x, p.z);
  if (Math.abs(x) >= s.hx + r || Math.abs(z) >= s.hz + r) return; const cx = Math.max(-s.hx, Math.min(s.hx, x)), cz = Math.max(-s.hz, Math.min(s.hz, z)); let dx = x - cx, dz = z - cz; const l = Math.hypot(dx, dz);
  if (l > 1e-6) { if (l >= r) return; dx /= l; dz /= l; x = cx + dx * r; z = cz + dz * r; } else { const px = s.hx + r - Math.abs(x), pz = s.hz + r - Math.abs(z); if (px < pz) x += px * (x < 0 ? -1 : 1); else z += pz * (z < 0 ? -1 : 1); }
  const c = Math.cos(a), n = Math.sin(a); p.x = s.x + x * c + z * n; p.z = s.z - x * n + z * c;
}
/** The highest of them under a point: `reach` is how far up a foot will go. */
export const under = (list: readonly Slab[], p: V3, base: number, reach = 0.75) => { let f = base; for (const s of list) { if (s.off || s.t <= f || s.t > p.y + reach) continue; const [x, z] = turn(s, p.x, p.z); if (Math.abs(x) < s.hx + 0.12 && Math.abs(z) < s.hz + 0.12) f = s.t; } return f; };
