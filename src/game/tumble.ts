import * as THREE from 'three';

/**
 * How loose things fall, bounce, roll and stop. Pure sums: no drawing, no sound, no idea what any of it is. A body is a shape
 * with a weight; where it is lies in the axes of whatever it stands on, a planet or a room, and `Ground` answers for that.
 */
export interface Ground {
  readonly gravity: number; readonly sea: number;
  up(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  height(p: THREE.Vector3): number; setHeight(p: THREE.Vector3, h: number): void;
  floor(p: THREE.Vector3): number; ceiling(p: THREE.Vector3): number;
  collide(p: THREE.Vector3, r: number): void;
}
export interface Shape {
  /** A ball of radius `r`; a box `r` from its middle to each face; a drum of radius `r`, half `h` tall, standing on its end. */
  form: 'ball' | 'box' | 'drum'; r: number; h: number;
  mass: number;
  /** 0 lands like a sandbag, 1 never stops. */ bounce: number;
  /** How readily it stops rolling. */ grip: number;
}
export interface Body {
  readonly shape: Shape; readonly pos: THREE.Vector3; readonly vel: THREE.Vector3; readonly quat: THREE.Quaternion; readonly spin: THREE.Vector3;
  still: boolean; /** Seconds it has been all but stopped. */ calm: number; touching: boolean;
}
export const body = (shape: Shape, pos: THREE.Vector3): Body => ({ shape, pos: pos.clone(), vel: new THREE.Vector3(), quat: new THREE.Quaternion(), spin: new THREE.Vector3(), still: false, calm: 0, touching: false });

const U = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), foot = new THREE.Vector3(), was = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion();
/** From the middle to the lowest point, the way it lies now. */
export function under(b: Body, up: THREE.Vector3): number {
  const s = b.shape;
  if (s.form === 'ball') return s.r;
  A.copy(up).applyQuaternion(qi.copy(b.quat).invert());
  return s.form === 'box' ? s.r * (Math.abs(A.x) + Math.abs(A.y) + Math.abs(A.z)) : Math.abs(A.y) * s.h + Math.sqrt(Math.max(0, 1 - A.y * A.y)) * s.r;
}
/** The nearest way for it to lie flat: which of its own directions ought to be up. */
function flat(b: Body, up: THREE.Vector3, out: THREE.Vector3) {
  const s = b.shape;
  A.copy(up).applyQuaternion(qi.copy(b.quat).invert());
  if (s.form === 'box') { const x = Math.abs(A.x), y = Math.abs(A.y), z = Math.abs(A.z); return x > y && x > z ? out.set(Math.sign(A.x), 0, 0) : y > z ? out.set(0, Math.sign(A.y), 0) : out.set(0, 0, Math.sign(A.z)); }
  // On its end if it is nearly there already. Otherwise on its side, from where it can roll.
  return Math.abs(A.y) > 0.8 ? out.set(0, Math.sign(A.y), 0) : out.set(A.x, 0, A.z).normalize();
}

/** Hardest knock of the step, metres a second, or 0; and which way it was turned back. */
export interface Knock { speed: number; normal: THREE.Vector3; wall: boolean }
export const knock = (): Knock => ({ speed: 0, normal: new THREE.Vector3(), wall: false });

export function tumble(b: Body, g: Ground, dt: number, hit: Knock): void {
  hit.speed = 0;
  if (b.still) return;
  const n = Math.min(6, Math.max(1, Math.ceil((b.vel.length() * dt) / (b.shape.r * 0.8))));
  for (let i = 0; i < n; i++) step(b, g, dt / n, hit);
}
function step(b: Body, g: Ground, dt: number, hit: Knock) {
  const s = b.shape, up = g.up(b.pos, U), G = g.gravity;
  was.copy(b.pos);
  b.vel.addScaledVector(up, -G * dt);
  b.pos.addScaledVector(b.vel, dt);
  let low = under(b, up);
  // Walls are asked about at foot height, as they are for people.
  foot.copy(b.pos).addScaledVector(up, -Math.min(low, 0.3)); T.copy(foot);
  g.collide(foot, s.r);
  T.subVectors(foot, T); T.addScaledVector(up, -T.dot(up));
  const out = T.length();
  if (out > 1e-4) {
    b.pos.add(T); T.divideScalar(out);
    const into = -b.vel.dot(T);
    if (into > 0) { b.vel.addScaledVector(T, into * (1 + s.bounce)); if (into > hit.speed) { hit.speed = into; hit.normal.copy(T); hit.wall = true; } b.spin.multiplyScalar(0.7).addScaledVector(E.copy(up).cross(T), into * 0.5 / s.r * (s.form === 'ball' ? 0.4 : 0.6)); }
  }
  const lid = g.ceiling(b.pos), h = g.height(b.pos);
  if (h + s.r > lid && lid - low * 2 > g.floor(b.pos)) { g.setHeight(b.pos, lid - s.r); const v = b.vel.dot(up); if (v > 0) b.vel.addScaledVector(up, -v * (1 + s.bounce)); }
  foot.copy(b.pos).addScaledVector(up, -low + 0.35);
  let f = g.floor(foot);
  // Over the edge of everything: that is a wall too.
  if (f === -Infinity) { b.pos.copy(was); T.copy(b.vel).addScaledVector(up, -b.vel.dot(up)); b.vel.addScaledVector(T, -1.4); return; }
  const wet = f < g.sea - 0.2 && g.height(b.pos) - low < g.sea;
  if (wet) {
    // Most things float, once they have thought about it.
    const deep = g.sea - (g.height(b.pos) - s.r * 0.2);
    b.vel.addScaledVector(up, (G + 3 * Math.min(deep, 1.5) * Math.max(G * 0.3, 1)) * dt).multiplyScalar(Math.exp(-dt * 1.8)); b.spin.multiplyScalar(Math.exp(-dt * 2));
    if (s.mass > 60) f = Math.max(f, -1e9);
  }
  const deep = f + low - g.height(b.pos);
  b.touching = deep > -0.012;
  if (deep > 0) {
    g.setHeight(b.pos, f + low);
    slope(b, g, up, f, low);
    const into = -b.vel.dot(N);
    if (into > 0) {
      // Below this it is not a bounce, only weight.
      const soft = 0.35 + G * 0.06, e = into > soft ? s.bounce : 0;
      b.vel.addScaledVector(N, into * (1 + e));
      if (into > hit.speed && into > soft) { hit.speed = into; hit.normal.copy(N); hit.wall = false; }
      // Corners catch, and turn a fall into a tumble.
      if (s.form !== 'ball' && into > soft) { T.copy(b.vel).addScaledVector(N, -b.vel.dot(N)); b.spin.lerp(E.copy(N).cross(T).multiplyScalar(0.8 / s.r), 0.6); b.spin.x += (Math.sin(b.pos.x * 91) * into) / (s.r * 9); b.spin.z += (Math.cos(b.pos.z * 77) * into) / (s.r * 9); }
    }
  }
  if (b.touching) {
    T.copy(b.vel).addScaledVector(N, -b.vel.dot(N));
    const v = T.length(), roller = s.form === 'ball' || (s.form === 'drum' && Math.abs(A.copy(up).applyQuaternion(qi.copy(b.quat).invert()).y) < 0.5), slow = (roller ? s.grip * (1 + v * 0.5) : 0.55 + s.grip) * Math.max(G, 3) * dt;
    if (v > slow) b.vel.addScaledVector(T, -slow / v); else b.vel.sub(T);
    if (roller) {
      E.copy(N).cross(b.vel).divideScalar(s.r);
      // A drum only rolls the one way.
      if (s.form === 'drum') { A.set(0, 1, 0).applyQuaternion(b.quat); const k = E.dot(A); E.copy(A).multiplyScalar(k); }
      b.spin.lerp(E, 1 - Math.exp(-dt * 18));
    } else {
      b.spin.multiplyScalar(Math.exp(-dt * (v > 1.5 ? 4 : 11)));
      if (v < 2.5) { const lie = flat(b, N, F).applyQuaternion(b.quat); q.setFromUnitVectors(lie, N); E.set(q.x, q.y, q.z).multiplyScalar(2 * Math.sign(q.w || 1)); b.quat.premultiply(q.identity().slerp(qi.setFromUnitVectors(lie, N), 1 - Math.exp(-dt * 9))); if (E.lengthSq() < 1e-3 && v < 0.05) b.spin.set(0, 0, 0); }
    }
    if (s.form === 'drum' && roller) { const lie = flat(b, N, F).applyQuaternion(b.quat); b.quat.premultiply(q.identity().slerp(qi.setFromUnitVectors(lie, N), 1 - Math.exp(-dt * 9))); }
    if (b.vel.lengthSq() < 0.02 && b.spin.lengthSq() < 0.3) { if ((b.calm += dt) > 0.45) { b.still = true; b.vel.set(0, 0, 0); b.spin.set(0, 0, 0); } } else b.calm = 0;
  } else b.calm = 0;
  const w = b.spin.length();
  if (w > 1e-3) b.quat.premultiply(q.setFromAxisAngle(Bv.copy(b.spin).divideScalar(w), Math.min(w, 40) * dt)).normalize();
  // Turning over puts a corner down.
  if (!b.still && g.height(b.pos) < f + (low = under(b, up))) g.setHeight(b.pos, f + low);
}
/** Which way the ground faces, into N. Steps and edges count as level: a wall is somebody else's business. */
function slope(b: Body, g: Ground, up: THREE.Vector3, f: number, low: number) {
  N.copy(up);
  if (b.vel.lengthSq() < 0.0004 && b.calm > 0.1) return;
  E.set(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize(); F.copy(up).cross(E);
  const d = 0.4, at = (e: THREE.Vector3, k: number) => { foot.copy(b.pos).addScaledVector(up, -low + 0.35).addScaledVector(e, k); const h = g.floor(foot); return h === -Infinity || Math.abs(h - f) > 0.5 ? null : h; };
  const grad = (e: THREE.Vector3) => { const p = at(e, d), m = at(e, -d); return p === null || m === null ? 0 : (p - m) / (2 * d); };
  const gx = grad(E), gy = grad(F);
  N.addScaledVector(E, -gx).addScaledVector(F, -gy).normalize();
}
export const wake = (b: Body) => { b.still = false; b.calm = 0; };
