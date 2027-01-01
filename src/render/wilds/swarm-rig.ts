import * as THREE from 'three';
import { clamp, smoothstep } from '../../core/math';
import { FIGURES, GAP, SPINE, type Figure, type FigureId } from './swarm-figures';

export const BONES = 24;
interface Bone { up: number; at: THREE.Vector3; r: THREE.Euler; t: THREE.Vector3; s: THREE.Vector3; m: THREE.Matrix4; /** Set by hand: leave it. */ own: boolean }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), one = V(1, 1, 1), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4();

/** The bones of one figure, and how they lie just now. `s` stretches only its own flesh and not what hangs from it. */
export class Rig {
  readonly bones: Bone[]; private by = new Map<string, Bone>(); readonly out: THREE.Matrix4[] = Array.from({ length: BONES }, () => new THREE.Matrix4());
  constructor(f: Pick<Figure, 'joints'>) { this.bones = f.joints.map(([name, up, x, y, z]) => { const b: Bone = { up, at: V(x, y, z), r: new THREE.Euler(), t: V(), s: V(1, 1, 1), m: new THREE.Matrix4(), own: false }; this.by.set(name, b); return b; }); }
  get(name: string) { return this.by.get(name)!; }
  rest() { for (const b of this.bones) { b.r.set(0, 0, 0); b.t.set(0, 0, 0); b.s.set(1, 1, 1); b.own = false; } }
  solve() {
    this.bones.forEach((b, i) => { if (!b.own) { b.m.compose(a.copy(b.at).add(b.t), q0.setFromEuler(b.r), one).multiply(m0.makeTranslation(-b.at.x, -b.at.y, -b.at.z)); if (b.up >= 0) b.m.premultiply(this.bones[b.up]!.m); } const o = this.out[i]!.copy(b.m); if (b.s.x !== 1 || b.s.y !== 1 || b.s.z !== 1) o.multiply(m0.makeTranslation(b.at.x, b.at.y, b.at.z)).multiply(m1.makeScale(b.s.x, b.s.y, b.s.z)).multiply(m0.makeTranslation(-b.at.x, -b.at.y, -b.at.z)); });
    return this.out;
  }
}
/** What can be asked of a figure while it is up. Everything 0 to 1 unless it says otherwise. */
export interface Mood {
  /** Fingers closed. */ curl: number; /** A wave of the hand. */ wave: number; /** One finger, pointing. */ point: number;
  /** Seconds of flapping or galloping gone by: how fast it goes is up to whoever counts. */ beat: number; /** Wings held out, not flapping. */ glide: number; /** Rearing up. */ rear: number;
  /** How much of a town is standing. */ stand: number;
  /** Eyes open; a smile; looking aside and up, -1 to 1. */ eyes: number; smile: number; gx: number; gy: number;
  /** A door ajar; arms held out. */ open: number; arms: number;
  /** Two people: 0 apart, 1 in each other's arms; and the small ship, metres up in units; how much of the ship and the child there is. */ hug: number; lift: number; gone: number;
  /** Stretches of road there are, 0 to 6. */ road: number;
  /** A mouth open. */ jaw: number;
}
export const calmMood = (): Mood => ({ curl: 0.12, wave: 0, point: 0, beat: 0, glide: 0, rear: 0, stand: 1, eyes: 1, smile: 0, gx: 0, gy: 0, open: 0, arms: 0, hug: 0, lift: 0, gone: 0, road: 0, jaw: 0 });

const S = Math.sin, C = Math.cos;
type Pose = (r: Rig, m: Mood, t: number) => void;
const flap = (r: Rig, m: Mood) => { const p = m.beat * 6.2832, k = 1 - 0.86 * m.glide; for (const [i, s] of [[0, -1], [1, 1]] as const) { const A = r.get(`w${i}a`), B = r.get(`w${i}b`), D = r.get(`w${i}c`); A.r.z = s * (0.1 + 0.62 * S(p) * k); B.r.z = s * (-0.08 + 0.55 * S(p - 0.75) * k); D.r.z = s * (0.04 + 0.42 * S(p - 1.35) * k); A.r.x = 0.2 * C(p) * k; B.r.x = 0.16 * C(p - 0.6) * k; const fold = Math.max(0, C(p)) * 0.22 * k; A.r.y = -s * fold; B.r.y = s * fold * 1.7; } };
const HOOF = [0.0, 0.12, 0.52, 0.64];
const POSES: Partial<Record<FigureId, Pose>> = {
  hand(r, m, t) {
    const w = r.get('wrist'); w.r.set(0.04 * S(t * 0.7) - 0.18 * m.curl, 0.06 * S(t * 0.43), 0.05 * S(t * 0.5) + m.wave * 0.34 * S(t * 3.1));
    for (let i = 0; i < 4; i++) { const own = clamp(m.curl * 1.12 - 0.06 * i + 0.05 * S(t * 0.8 + i * 0.9), 0, 1), c = Math.max(own, i === 1 ? own : m.point) * (i === 1 && m.point > 0.5 ? 0.15 : 1); r.get(`f${i}a`).r.set(c * 1.35, 0, -(1.5 - i) * 0.05 * (1 - c)); r.get(`f${i}b`).r.x = c * 1.6; r.get(`f${i}c`).r.x = c * 1.05; }
    const c = Math.max(m.curl, m.point * 0.8); r.get('ta').r.set(0.35 * c, 0.75 * c, -0.35 * c); r.get('tb').r.set(0.2 * c, 0.4 * c, -0.45 * c); r.get('tc').r.set(0.2 * c, 0.2 * c, -0.5 * c);
  },
  bird(r, m, t) { flap(r, m); const p = m.beat * 6.2832, k = 1 - m.glide; r.get('body').t.y = -0.32 * S(p - 0.2) * k; r.get('head').r.set(0.1 * S(p) * k - 0.4 * m.gy, 0.5 * m.gx, 0.1 * S(t * 0.9)); r.get('tail').r.set(-0.16 * S(p - 1) * k + 0.05 * S(t), 0, 0.1 * S(t * 0.7)); },
  wings(r, m) { flap(r, m); },
  horse(r, m, t) {
    const p = m.beat, g = 1 - m.rear, b = r.get('body'); b.t.y = 0.42 * S((p + 0.62) * 6.2832) * g; b.r.x = -(0.09 * S((p + 0.1) * 6.2832) * g) - 0.72 * m.rear; b.t.z = -0.6 * m.rear; b.t.y += 0.75 * m.rear;
    r.get('neck').r.x = 0.17 * S((p + 0.36) * 6.2832) * g + 0.3 * m.rear + 0.12; r.get('head').r.x = -0.1 * S((p + 0.4) * 6.2832) * g + 0.35 * m.rear - 0.12;
    r.get('tail').r.set(-0.55 - 0.22 * S(p * 6.2832) + 0.5 * m.rear, 0.16 * S(t * 2), 0); r.get('tip').r.set(-0.3 - 0.35 * S((p - 0.14) * 6.2832), 0.2 * S(t * 2 - 0.8), 0);
    for (let i = 0; i < 4; i++) {
      const hind = i > 1, f = (((p + HOOF[i]!) % 1) + 1) % 1, w = f * 6.2832, swing = S(w), up = Math.max(0, C(w)), A = r.get(`l${i}a`).r, B = r.get(`l${i}b`).r, D = r.get(`l${i}c`).r;
      // Forward is a turn the other way: -x lifts a leg to the front.
      if (hind) { A.x = (-0.78 * swing - 0.1) * g + 0.62 * m.rear; B.x = (0.95 * up + 0.15) * g - 0.05 * m.rear; D.x = (-0.95 * up + 0.35 * Math.max(0, -swing)) * g; } else { A.x = (-0.92 * swing - 0.12) * g + (-0.9 + 0.25 * S(t * 7 + i * 2)) * m.rear; B.x = (1.45 * up + 0.1) * g + 1.5 * m.rear; D.x = (0.95 * up) * g + 0.7 * m.rear; }
    }
    const k = r.get('child'); k.r.x = 0.24 + 0.12 * S((p + 0.5) * 6.2832) * g + 0.35 * m.rear; k.t.y = 0.16 * Math.max(0, S((p + 0.55) * 6.2832)) * g; r.get('arms').r.x = -0.1 - m.wave * (1.9 + 0.3 * S(t * 6)); r.get('hair').r.x = -0.35 - 0.3 * S((p + 0.2) * 6.2832);
  },
  city(r, m, t) { for (let i = 0; i < 8; i++) { const b = r.get(`r${i}`), k = clamp(m.stand * 2.1 - (7 - i) * 0.15, 0, 1), e = k < 1 ? k * k * (3 - 2 * k) * (1 + 0.16 * S(k * 3.14)) : 1; b.s.set(1, Math.max(0.004, e), 1); b.t.y = 0.05 * S(t * 0.35 - i * 0.6); } },
  people(r, m, t) {
    const h = m.hug, e = smoothstep(0, 1, h), w = r.get('waist'), d = r.get('dress'), kid = r.get('kid'), run = smoothstep(0, 0.45, h) * (1 - smoothstep(0.55, 0.75, h));
    d.s.set(1 + 0.22 * e, 1 - 0.44 * e, 1 + 0.22 * e); d.r.z = 0.015 * S(t * 0.8); w.t.set(0.05 * e, -1.5 * e + 0.03 * S(t * 1.1), 0); w.r.z = -0.3 * e + 0.02 * S(t * 0.8); r.get('head').r.set(0.1 * S(t * 0.5) * (1 - e), 0.35 * e, -0.3 * e + 0.22 * m.gy);
    const wv = m.wave; r.get('ra').r.set(-0.12 - 0.25 * wv, 0, 1.3 * e + 2.5 * wv * (1 - e) + 0.06); r.get('rb').r.set(0.9 * e, 0, 0.25 * e + 0.35 * wv * (1 - e) * (1 + S(t * 4.4))); r.get('la').r.set(0.12, 0, 1.0 * e + 0.05); r.get('lb').r.set(-0.9 * e, 0, 0.35 * e + 0.35 * (1 - e));
    const off = m.gone, step = S(t * 9) * Math.max(run, smoothstep(0, 0.1, off) * (1 - smoothstep(0.8, 0.95, off))), up = smoothstep(0.78, 1, off); kid.t.set(-0.52 * smoothstep(0.1, 0.7, h) + 4.4 * off + 0.35 * m.lift, 0.16 * Math.abs(step) + 0.1 * e - 0.25 * Math.sin(off * 3) + 1.4 * up + m.lift, 0); kid.r.z = 0.16 * e; r.get('kl').r.z = 0.75 * step; r.get('kr').r.z = -0.75 * step; r.get('khead').r.z = 0.3 * e - 0.25 * m.gy + 0.04 * S(t * 0.9);
    r.get('ka').r.set(-0.3 * e, 0, -(2.0 * smoothstep(0.35, 0.8, h)) - 2.3 * wv * (1 - e) * 0); r.get('kb').r.set(0.3 * e, 0, -(1.9 * smoothstep(0.35, 0.8, h)));
    for (const n of ['kid', 'khead', 'ka', 'kb', 'kl', 'kr']) r.get(n).s.setScalar(Math.max(0.002, 1 - up));
    const s = r.get('ship'); s.t.set(m.lift * 0.35, m.lift, 0); s.r.z = -0.3 * smoothstep(0.5, 6, m.lift) + 0.02 * S(t * 1.3); s.s.setScalar(h > 0.01 ? Math.max(0.002, 1 - h * 4) : 1); const f = r.get('fire'); f.s.set(1, 0.05 + (m.lift > 0.02 ? 1.2 + 0.25 * S(t * 31) : 0.02) * (h > 0.01 ? 0.01 : 1), 1);
  },
  map(r, m, t) { r.get('sky').r.set(0.03 * S(t * 0.23), 0.07 * S(t * 0.17), 0); for (let i = 0; i < 6; i++) r.get(`s${i}`).s.setScalar(clamp(m.road - i, 0.001, 1)); },
  face(r, m, t) {
    r.get('head').r.set(0.03 * S(t * 0.4) - 0.1 * m.gy, 0.05 * S(t * 0.31) + 0.16 * m.gx, 0.025 * S(t * 0.27) + 0.05 * m.smile); const blink = Math.max(0, 1 - Math.abs(((t * 0.23) % 1) - 0.5) * 60), o = clamp(m.eyes * (1 - blink), 0, 1); r.get('lids').r.x = (1 - o) * 1.02 - 0.16 + 0.12 * m.smile - 0.12 * Math.max(0, m.eyes - 1); r.get('low').r.x = -0.22 * m.smile - 0.12 * (1 - o); const eye = r.get('eyes'); eye.r.set(-0.2 * m.gy, 0, 0); eye.t.set(0.2 * m.gx, 0, -0.05 * Math.abs(m.gx)); eye.s.set(1, Math.max(0.02, smoothstep(0, 0.75, o)), 1);
    r.get('brow').t.set(0, 0.16 * (m.eyes - 0.7) + 0.12 * m.smile, 0); const k = m.smile; r.get('ml').t.set(-0.16 * k, 0.24 * k, -0.08 * k); r.get('mr').t.set(0.16 * k, 0.24 * k, -0.08 * k); r.get('jaw').r.x = -0.015 * k + 0.12 * m.jaw; r.get('cheeks').t.set(0, 0.2 * k, 0.12 * k); r.get('neck').t.y = 0.05 * S(t * 0.8);
  },
  door(r, m, t) { r.get('leaf').r.y = -1.95 * smoothstep(0, 1, m.open); const l = r.get('light'); l.s.set(0.06 + 0.94 * smoothstep(0, 0.8, m.open), 1, Math.max(0.03, smoothstep(0.1, 1, m.open))); const k = smoothstep(0, 1, m.arms); r.get('her').t.set(0, 0.02 * S(t), 0.5 * k); r.get('al').r.set(-0.75 * k, 0, -1.2 * k - 0.05); r.get('ar').r.set(-0.75 * k, 0, 1.2 * k + 0.05); r.get('nod').r.z = 0.08 * S(t * 0.6); r.get('smoke').t.x = 0.08 * S(t * 0.9); },
};
/** Puts a figure into a pose. */
export function pose(id: FigureId, r: Rig, m: Mood, t: number) { r.rest(); POSES[id]?.(r, m, t); return r.solve(); }
export const rigs = () => new Map<FigureId, Rig>((Object.keys(FIGURES) as FigureId[]).map((id) => [id, new Rig(FIGURES[id])]));

const f = V(), u = V(), s = V(), p = V();
/** The dragon goes where whoever leads it has been: `way(d)` is where that was, `d` units back along the road, in the dragon's own axes; `tilt` how it lies there. */
export function snake(r: Rig, way: (d: number, out: THREE.Vector3) => THREE.Vector3, m: Mood, t: number, up: THREE.Vector3) {
  r.rest(); for (let i = 0; i < SPINE; i++) { const b = r.bones[i]!; way(i * GAP, p); way(Math.max(0, i * GAP - 0.6), f).sub(way(i * GAP + 0.6, a)); if (f.lengthSq() < 1e-6) f.set(0, 0, 1); f.normalize(); s.crossVectors(up, f); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize(); u.crossVectors(f, s); const w = 0.16 * i * 0.12 * S(t * 2.1 - i * 0.55); p.addScaledVector(s, w).addScaledVector(u, 0.5 * w); b.m.makeBasis(s, u, f).setPosition(p).multiply(m0.makeTranslation(0, 0, i * GAP)); b.own = true; }
  const h = m.beat * 6.2832; r.get('head').r.set(0.06 * S(t * 1.2) - 0.18 * m.jaw, 0, 0); r.get('jaw').r.x = 0.08 + 0.62 * m.jaw; for (const [n, k] of [['l', -1], ['r', 1]] as const) { r.get(`${n}1`).r.set(0.18 * C(h), 0, k * (0.12 + 0.55 * S(h))); r.get(`${n}2`).r.set(0.14 * C(h - 0.6), 0, k * (-0.12 + 0.6 * S(h - 0.85))); } return r.solve();
}
