import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Life } from '../render/life';
import type { Beastie, Ground, Herd } from '../render/life-ground';
import { crash } from '../universe/temperament';
import type { Ctx } from './field';
import type { RoverSim } from './rover-sim';
import type { Tame } from './fauna';

/** Animals as solid things: what shape they are, and what happens when something with an engine meets one. Planet axes throughout. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const f = V(), rel = V(), pt = V(), on = V(), nn = V(), up = V(), best = V(), bn = V(), t0 = V(), t1 = V();

/** The rover while it stands about somewhere, and the player's own beasts, for whoever has to get out of the way of them or would like to eat them. */
export const RIG: { at: V3 | null; time: number; sim: RoverSim | null; pets: readonly Tame[] } = { at: null, time: -9, sim: null, pets: [] };

/** Half its width, metres. */
export const girth = (g: Ground, w: Beastie) => { const G = g.spec.g; return Math.max(G.chest[0], G.belly[0], G.rump[0]) * (G.dome ? 1.38 : 1) * w.s; };
/** Lying on its side or its back it takes up more ground and less sky. */
const lying = (w: Beastie) => !!w.fall && Math.abs(Math.cos(w.fall.roll)) < 0.8;
export const tall = (g: Ground, w: Beastie) => g.height(w) ?? (lying(w) ? g.spec.g.T * 0.62 * w.s : (g.spec.g.hip + g.spec.g.chest[1]) * w.s);
export const facing = (h: Herd, w: Beastie, out: V3) => out.copy(h.e).multiplyScalar(Math.sin(w.head)).addScaledVector(h.n, Math.cos(w.head));
/** How far off the ground the belly is, for things small enough to go under it. */
export const under = (g: Ground, w: Beastie) => (w.fall ? 0 : g.beast.lie * w.s * (1 - w.crouch));

/** Every upright bit of it that something `high` metres tall could walk into: the whole barrel, or only the legs. Points at foot height. */
export function parts(h: Herd, w: Beastie, high: number, cb: (p: V3, r: number) => void) {
  const g = h.owner, G = g.spec.g; facing(h, w, f); up.copy(w.p).normalize();
  if (g.spec.odd) { t1.crossVectors(up, f).normalize(); if (g.posts(w, (x, z, r) => cb(pt.copy(w.p).addScaledVector(f, z * w.s).addScaledVector(t1, x * w.s), r * w.s))) return; }
  if (under(g, w) > high) {
    t1.crossVectors(up, f).normalize();
    for (const l of g.beast.legs) for (const s of [-1, 1]) cb(pt.copy(w.p).addScaledVector(f, l.foot[2] * w.s).addScaledVector(t1, Math.abs(l.foot[0]) * s * w.s), Math.max(0.12, 0.085 * G.thick * w.s));
    return;
  }
  const r = lying(w) ? Math.max(girth(g, w), G.T * 0.36 * w.s) : girth(g, w), half = Math.max(0, G.T * 0.5 * w.s + r * 0.35 - r * 0.5), n = half > r * 0.6 ? Math.min(5, 1 + Math.ceil(half / r)) : 1;
  for (let i = 0; i < n; i++) cb(pt.copy(w.p).addScaledVector(f, n === 1 ? 0 : lerp1(-half, half, i / (n - 1))), r);
}
const lerp1 = (a: number, b: number, k: number) => a + (b - a) * k;

/** Pushes somebody on foot out of any animal they are in. Returns the last one it was. */
export function shoulder(life: Life, p: V3, r: number, high: number): { h: Herd; w: Beastie } | null {
  let got: { h: Herd; w: Beastie } | null = null;
  for (const x of life.close) {
    const { h, w } = x, g = h.owner; if (w.p.distanceToSquared(p) > (r + w.s * 2.2 + 1) ** 2 || w.hide > 0.4 || w.lift > 0.4 || (w.fall && w.fall.air > 0.5)) continue;
    const top = tall(g, w); if (top < 0.42) continue;
    parts(h, w, high, (q, rr) => {
      up.copy(p).normalize(); rel.copy(p).sub(q); const y = rel.dot(up); if (y > top || y < -high) return;
      rel.addScaledVector(up, -y); const d = rel.length(), deep = r + rr - d; if (deep <= 0) return;
      if (d < 1e-3) rel.crossVectors(up, f).normalize(); else rel.divideScalar(d);
      // The little ones give way. The rest expect it of you.
      const k = w.fall ? 1 : clamp(w.mass / 60, 0.15, 1); p.addScaledVector(rel, Math.min(deep, 0.5) * k);
      if (k < 1) { w.x -= rel.dot(h.e) * deep * (1 - k); w.z -= rel.dot(h.n) * deep * (1 - k); }
      got = x;
    });
  }
  return got;
}

export interface Hull {
  /** Its middle, its own right and back, level or not. */ at: V3; X: V3; Z: V3;
  hw: number; hl: number; /** From its middle down to its floor, and up to its roof. */ down: number; roof: number;
  mass: number;
  /** How a point of it moves. */ vel(p: V3, out: V3): V3;
  /** Hit something that gives so little, 0 to 1, at `p`, facing `n`. */ knock(p: V3, n: V3, heavy: number, v: number): void;
  /** Moved out of the way. */ shift(d: V3): void;
  /** Something low enough to go over. */ over?(p: V3, r: number, h: number): void;
}
const last = new WeakMap<Beastie, number>();
export interface Struck { h: Herd; w: Beastie; v: number; at: V3; n: V3; dead: boolean; heavy: number; what: 'under' | 'nudge' | 'stagger' | 'down' }

/** Everything on legs that this is in, or on, or about to be: sorts out who goes where, by weight, and tells `met`. */
export function plough(life: Life, H: Hull, time: number, met: (s: Struck) => void) {
  const { hw, hl } = H;
  for (let i = life.close.length - 1; i >= 0; i--) {
    const { h, w } = life.close[i]!, g = h.owner; if (w.hide > 0.6 || w.p.distanceToSquared(H.at) > (hl + w.s * 2.6 + 2) ** 2) continue;
    up.copy(H.at).normalize(); const y = t0.copy(w.p).sub(H.at).dot(up) + (w.fall?.air ?? w.lift), top = tall(g, w), high = H.down + H.roof;
    if (y > H.roof || y + top < -H.down) continue;
    // The deepest it goes in, of all its parts.
    let deep = 0;
    parts(h, w, high + 0.6 + Math.max(0, -y - H.down), (q, r) => {
      rel.copy(q).sub(H.at); const x = rel.dot(H.X), z = rel.dot(H.Z), cx = clamp(x, -hw, hw), cz = clamp(z, -hl, hl), ex = x - cx, ez = z - cz, d = Math.hypot(ex, ez); let k: number;
      if (d > 1e-3) { k = r - d; if (k > deep) nn.copy(H.X).multiplyScalar(-ex / d).addScaledVector(H.Z, -ez / d); }
      // Right inside: out by the nearest side, or back the way it came in.
      else { const sx = hw - Math.abs(x), sz = hl - Math.abs(z), s = sx < sz; k = r + Math.min(sx, sz); if (k > deep) nn.copy(s ? H.X : H.Z).multiplyScalar(-Math.sign(s ? x : z) || 1); }
      if (k > deep) { deep = k; bn.copy(nn); best.copy(H.at).addScaledVector(H.X, cx).addScaledVector(H.Z, cz); }
    });
    if (deep <= 0) continue;
    bn.addScaledVector(up, -bn.dot(up)).normalize(); const n = bn.clone(), at = best.clone();
    facing(h, w, f); H.vel(at, on); const mine = w.fall ? t1.copy(h.e).multiplyScalar(w.fall.x).addScaledVector(h.n, w.fall.z) : t1.copy(f).multiplyScalar(w.v), v = -(on.dot(n) - mine.dot(n)), m = w.mass, heavy = m / (m + H.mass), little = m < 95 && top < 0.85;
    const fresh = time - (last.get(w) ?? -9) > 0.45;
    if (little && H.over) {
      // Over it goes, or under. The springs have to deal with it either way.
      if (w.fall && w.fall.air < 0.4) { H.over(w.p, Math.max(0.3, w.s * g.spec.g.T * 0.4), Math.min(0.34, top * 0.7)); if (!fresh || v < 2.5) continue; }
      if (v < 1.2) { move(h, w, n, -deep); continue; }
      if (!fresh) continue;
      last.set(w, time); const C = crash(H.mass, m, v, w.s), dir = t0.copy(on).addScaledVector(n, -v * 0.35).normalize(), side = Math.sign(t1.copy(w.p).sub(H.at).dot(H.X)) || 1;
      const send = dir.multiplyScalar(C.dv * (0.55 + 0.35 * w.ph)).addScaledVector(H.X, side * (0.6 + v * 0.12 * (1 - w.ph))).addScaledVector(up, v < 7 ? 0.8 : 1.5 + v * 0.2).clone(), had = !!w.fall && !w.fall.wake, W = g.ram(h, w, send, C.harm, true);
      H.knock(at, n, heavy, v); met({ h, w, v, at, n, dead: W.down || had, heavy, what: had ? 'nudge' : 'under' }); continue;
    }
    // Two solid things. The lighter one moves.
    const give = clamp(heavy, 0.02, 0.985); H.shift(t0.copy(n).multiplyScalar(Math.min(deep, 0.6) * give)); move(h, w, n, -deep * (1 - give));
    if (v <= 0.15) continue;
    H.knock(at, n, heavy, v);
    if (!fresh || v < 0.8) continue;
    last.set(w, time);
    const C = crash(H.mass, m, v, w.s), low = top < H.down + H.roof * 0.6, send = t0.copy(n).multiplyScalar(-C.dv).addScaledVector(up, C.what === 'down' ? (low ? 0.8 : 0.5) + C.dv * 0.2 : 0).clone(), had = !!w.fall && !w.fall.wake;
    let dead = had; if (C.what !== 'nudge') dead = g.ram(h, w, send, C.harm, C.what === 'down').down || had;
    met({ h, w, v, at, n, dead, heavy, what: had ? 'nudge' : C.what });
  }
}
function move(h: Herd, w: Beastie, n: V3, k: number) { w.x += n.dot(h.e) * k; w.z += n.dot(h.n) * k; }

/** The noise, the mess and the news. */
export function aftermath(c: Ctx, s: Struck, near: number) {
  const { w, h, v } = s, g = h.owner, life = c.life, name = g.name; if (!life) return;
  if (s.what !== 'nudge') { c.audio.beast(s.dead ? 'die' : w.s > 2 ? 'roar' : 'shriek', near, Math.max(0.4, w.s)); if (w.s > 2.2 && !s.dead) c.audio.steed('stamp', near, w.s, g.spec.seed); }
  const k = v * (1 - s.heavy);
  c.armed.others?.spill((T, into) => {
    const at = into(t0.copy(s.at).addScaledVector(up.copy(s.at).normalize(), -0.2)), foot = into(t1.copy(w.p)), dir = into(on.copy(s.at).addScaledVector(s.n, -1)).sub(at).normalize();
    T.dust(foot, UP, clamp(0.4 + v * 0.05, 0.4, 1.6) * Math.sqrt(Math.max(0.4, w.s)));
    if (k > 5) T.bleed(at.clone(), dir, clamp(k / 32, 0.1, 1), life.blood);
    if (s.dead && k > 9) T.stain(foot, UP, 0.3 + 0.35 * w.s, life.blood, 0.5, 3);
  });
  if (s.dead && w.s > 1.4 && !told.has(w)) { told.add(w); c.say(`Killed: ${name}`); }
}
const UP = V(0, 1, 0), told = new WeakSet<Beastie>();
