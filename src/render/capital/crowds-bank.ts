import * as THREE from 'three';
import { coarse } from '../coarse';
import type { BodyPart, HeadPart, People } from '../figure-load';
import { BONES, gait, pose, type Doing } from '../figure-pose';
import { kinBody, kinSelf, wayOf } from '../kin';

/**
 * Everybody in a full street at once. Posing one person at a time on the processor is right for three hundred people and hopeless for three
 * thousand, so here the poses are worked out beforehand: a few dozen bodies, each with every step of every walk and every way of standing
 * about, written into one texture. After that somebody costs eight numbers a frame.
 */
export interface Clip { at: number; n: number; /** Frames a second for those who stand; people walking go by their feet. */ fps: number; /** Plays to the end and then backwards, so that no end shows. */ swing: boolean; /** Metres of ground one round covers, by the ordinary body. */ round: number }
type Act = (k: number, A: number[]) => void;
interface Recipe { n: number; fps?: number; speed?: number; idle?: number; luck?: number; secs?: number; act?: Act }
const W = Math.PI * 2;
/** `ACT` numbers of crowd.ts: right hand xyz and weight, left hand likewise, crouch, lean, twist, limp. `k` goes 0 to 1 over the clip. */
const R: Record<string, Recipe> = {
  walk: { n: 20, speed: 1.35 }, stroll: { n: 20, speed: 1.15, luck: 0.9 }, run: { n: 14, speed: 3.6 },
  held: { n: 20, speed: 1.3, act: (_k, A) => { A.splice(0, 4, 0.19, 1.24, -0.27, 1); } },
  ear: { n: 20, speed: 1.15, luck: 0.8, act: (_k, A) => { A.splice(0, 4, 0.115, 1.56, -0.07, 1); } },
  push: { n: 20, speed: 1.2, act: (_k, A) => { A.splice(0, 8, 0.2, 1.02, -0.42, 1, -0.2, 1.02, -0.42, 1); A[9] = 0.1; } },
  tray: { n: 20, speed: 1.1, act: (_k, A) => { A.splice(0, 8, 0.17, 1.12, -0.34, 1, -0.17, 1.12, -0.34, 1); } },
  march: { n: 16, speed: 1.45, act: (k, A) => { const s = Math.sin(k * W); A.splice(0, 8, 0.24, 0.98 + 0.2 * Math.max(0, s), -0.34 * s, 1, -0.24, 0.98 + 0.2 * Math.max(0, -s), 0.34 * s, 1); } },
  stand: { n: 10, fps: 2.5, secs: 4, idle: 0 }, stand2: { n: 10, fps: 2.2, secs: 4.5, idle: 0, luck: 0.83 },
  talk: { n: 30, fps: 9, secs: 3.4, idle: 1, luck: 0.21 }, talk2: { n: 30, fps: 9, secs: 3.4, idle: 1, luck: 0.63 },
  folded: { n: 8, fps: 2, secs: 4, idle: 2 }, read: { n: 8, fps: 3, secs: 3, idle: 3 }, behind: { n: 8, fps: 2, secs: 4, idle: 4 },
  phone: { n: 8, fps: 3, secs: 3, act: (k, A) => { A.splice(0, 4, 0.115, 1.56, -0.07, 1, -0.02, 1.0, -0.16, 0.6 + 0 * k); } },
  straight: { n: 2, fps: 0.5, secs: 1, act: (_k, A) => { A.splice(0, 8, 0.2, 0.86, 0.0, 1, -0.2, 0.86, 0.0, 1); A[9] = -0.03; } },
  wave: { n: 10, fps: 14, secs: 1, act: (k, A) => { A.splice(0, 4, 0.34 + 0.14 * Math.sin(k * Math.PI - 1.57), 1.9, -0.12, 1); } },
  cheer: { n: 12, fps: 16, secs: 1, act: (k, A) => { const u = 1.78 + 0.14 * k; A.splice(0, 8, 0.3, u, -0.14, 1, -0.3, u, -0.14, 1); A[8] = 0.1 * (1 - k); } },
  chair: { n: 8, fps: 2, secs: 4, act: (_k, A) => { A[8] = 3; A[9] = 0.08; } }, chairtalk: { n: 20, fps: 8, secs: 2.6, idle: 1, luck: 0.4, act: (_k, A) => { A[8] = 3; } },
  ground: { n: 8, fps: 2, secs: 4, act: (_k, A) => { A[8] = 2; } },
  lean: { n: 8, fps: 1.6, secs: 4, act: (k, A) => { A.splice(0, 8, 0.2, 1.06, -0.3, 1, -0.2, 1.06, -0.3, 1); A[9] = 0.3; A[10] = 0.25 * (k - 0.5); } },
  kneel: { n: 10, fps: 7, secs: 2, act: (k, A) => { A.splice(0, 8, 0.24 + 0.24 * (k - 0.5), 0.32, -0.5, 1, -0.16, 0.62, -0.2, 1); A[8] = 1; A[9] = 0.45; } },
  paint: { n: 12, fps: 10, secs: 2, act: (k, A) => { const a = k * Math.PI; A.splice(0, 4, 0.3 * Math.cos(a), 1.35 + 0.36 * Math.sin(a), -0.46, 1); } },
  sweep: { n: 12, fps: 13, secs: 1, act: (k, A) => { const x = 0.3 * (k - 0.5); A.splice(0, 8, 0.16 + x, 0.92, -0.36, 1, -0.02 + x * 0.5, 1.22, -0.26, 1); A[9] = 0.16; A[10] = -x; } },
  drum: { n: 8, fps: 26, secs: 1, act: (k, A) => { A.splice(0, 8, 0.15, 0.98 + 0.2 * k, -0.4, 1, -0.15, 1.18 - 0.2 * k, -0.4, 1); } },
  horn: { n: 6, fps: 9, secs: 1, act: (k, A) => { A.splice(0, 8, 0.1, 1.46 + 0.04 * k, -0.38, 1, -0.06, 1.44 + 0.04 * k, -0.26, 1); A[9] = -0.06; } },
  strum: { n: 10, fps: 18, secs: 1, act: (k, A) => { A.splice(0, 8, 0.1, 0.96 + 0.1 * k, -0.27, 1, -0.4, 1.2, -0.24, 1); A[9] = 0.06; } },
  fists: { n: 8, fps: 9, secs: 1, act: (k, A) => { A.splice(0, 4, 0.28, 1.62 + 0.22 * k, -0.24, 1); A[10] = 0.12; } },
  cower: { n: 6, fps: 9, secs: 1, act: (k, A) => { A.splice(0, 8, 0.15, 1.5, -0.12, 1, -0.15, 1.5, -0.12, 1); A[8] = 0.75 + 0.06 * k; A[9] = 0.3; } },
  riding: { n: 6, fps: 3, secs: 2, act: (k, A) => { A.splice(0, 8, 0.16, 1.02 + 0.05 * k, -0.24, 1, -0.16, 1.06 - 0.05 * k, -0.24, 1); A[8] = 3; } },
  sleep: { n: 6, fps: 1.2, secs: 4, act: (k, A) => { A.splice(0, 8, 0.1, 0.7, -0.2, 1, -0.1, 0.7, -0.2, 1); A[8] = 2; A[9] = 0.5 + 0.03 * k; } },
};
export type ClipId = keyof typeof R;
export const CLIPS: Record<ClipId, Clip> = {}; let rows = 1;
for (const [k, r] of Object.entries(R)) { CLIPS[k] = { at: rows, n: r.n, fps: r.fps ?? 0, swing: !r.speed, round: 1.45 }; rows += r.n; }
export const ROWS = rows, WIDE = BONES * 3;
/** Which row of the bank somebody is on. `t` is seconds for those who stand, and rounds of steps for those who walk. */
export function rowOf(c: Clip, t: number): number { if (!c.swing) { const f = t - Math.floor(t); return c.at + f * c.n; } const m = c.n - 1, f = (t * c.fps) % (2 * m); return c.at + (f < m ? f : 2 * m - f); }

/** Who there is to be: a body and a head that go together. The far ones are fewer, since nobody can tell. */
const CAST: readonly (readonly [string, string])[] = [
  ['m-jacket', 'm1'], ['m-tee', 'm4'], ['m-suit', 'm6'], ['m-vest', 'm3'], ['m-work', 'm2'], ['m-double', 'm5'],
  ['f-tee', 'f1'], ['f-skirt', 'f3'], ['f-suit', 'f4'], ['f-midi', 'f2'], ['f-flapper', 'f5'], ['f-work', 'f6'], ['m-stout', 'm-stout'], ['f-stout', 'f-stout'], ['m-robe', 'm3'], ['f-robe', 'f1'], ['m-tall', 'm-tall'], ['f-tall', 'f-tall'],
];
export const SHAPES = CAST.length; /** Peoples come after everybody else, one shape each. */ export const LAYERS = SHAPES + 8;
export const shapeOf = (body: string) => CAST.findIndex(([b]) => b === body);
export interface Shape { /** Near, across the road, and down the street. */ lods: THREE.BufferGeometry[]; /** Layers of the cloth and the faces, the brightness of the map under the dye, above and below; and of the hair. */ cloth: number; face: number; mean: readonly [number, number]; hair: number; /** How much larger than its pattern. */ size: number; dark: boolean; woman: boolean }

const PLAIN = { f32: new Float32Array(BONES * 12) };
/** One geometry out of a body and a head. Attributes: aAt (place, part), normal, uv, aBone, aHold. Heads have 32 added to their part; bones past the usual go with the ones they hang on. */
function merge(list: readonly { g: THREE.BufferGeometry; head: boolean; lift?: readonly number[] }[], keep?: (i: number, g: THREE.BufferGeometry) => boolean): THREE.BufferGeometry {
  let n = 0, t = 0; for (const { g } of list) { n += g.getAttribute('aAt').count; t += g.index!.count; }
  const at = new Float32Array(n * 4), nr = new Float32Array(n * 3), uv = new Float32Array(n * 2), bone = new Uint8Array(n * 4), hold = new Uint8Array(n * 4), idx: number[] = []; let o = 0;
  for (const { g, head, lift } of list) {
    const P = g.getAttribute('aAt'), N = g.getAttribute('normal'), U = g.getAttribute('uv'), B = g.getAttribute('aBone'), H = g.getAttribute('aHold'), c = P.count;
    for (let i = 0; i < c; i++) { const j = o + i; at[j * 4] = P.getX(i) + (lift?.[0] ?? 0); at[j * 4 + 1] = P.getY(i) + (lift?.[1] ?? 0); at[j * 4 + 2] = P.getZ(i) + (lift?.[2] ?? 0); at[j * 4 + 3] = P.getW(i) + (head ? 32 : 0); nr[j * 3] = N.getX(i); nr[j * 3 + 1] = N.getY(i); nr[j * 3 + 2] = N.getZ(i); uv[j * 2] = U.getX(i); uv[j * 2 + 1] = U.getY(i); for (let k = 0; k < 4; k++) { const b = B.getComponent(i, k); bone[j * 4 + k] = b < BONES ? b : 2; hold[j * 4 + k] = Math.round(H.getComponent(i, k) * 255); } }
    const I = g.index!; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); if (keep && !keep(a, g)) continue; idx.push(o + a, o + I.getX(i + 1), o + I.getX(i + 2)); } o += c;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('aAt', new THREE.BufferAttribute(at, 4)); out.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('aBone', new THREE.BufferAttribute(bone, 4)); out.setAttribute('aHold', new THREE.BufferAttribute(hold, 4, true));
  out.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(at, 4), 3, 0)); out.setIndex(idx); return out;
}

/** Shapes and poses: made once, a slice at a time, and kept for good. */
export class Bank {
  readonly shapes: (Shape | null)[] = new Array<Shape | null>(LAYERS).fill(null);
  readonly tex: THREE.DataArrayTexture; private data: Uint16Array; private asked = new Set<number>(); private jobs: Generator<void, void>[] = [];
  constructor(readonly P: People) {
    this.data = new Uint16Array(WIDE * ROWS * LAYERS * 4); const t = (this.tex = new THREE.DataArrayTexture(this.data, WIDE, ROWS, LAYERS)); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    for (let i = 0; i < SHAPES; i++) this.jobs.push(this.sew(i));
  }
  get ready() { return !!this.shapes[SHAPES - 1]; }
  /** A people is wanted in the street. */
  ask(kin: number) { if (!this.asked.has(kin)) { this.asked.add(kin); this.jobs.push(this.kin(kin)); } return !!this.shapes[SHAPES + kin]; }
  /** Some of the work, for so many milliseconds. */
  work(ms: number) { const end = performance.now() + ms; while (this.jobs.length && performance.now() < end) if (this.jobs[0]!.next().done) this.jobs.shift(); return !this.jobs.length; }

  private *sew(i: number): Generator<void, void> {
    const P = this.P, [bn, hn] = CAST[i]!, b = P.bodies.findIndex((x) => x.name === bn), h = P.heads.findIndex((x) => x.name === hn), B = P.bodies[b]!, H = P.heads[h]! as HeadPart, J = B.joints[4]!;
    const mid = merge([{ g: B.lods[1]!, head: false }, { g: H.lods[1]!, head: true, lift: J }]); yield; const low = merge([{ g: B.lods[2]!, head: false }, { g: H.lods[2]!, head: true, lift: J }]); yield; const far = coarse(low.clone(), 0.11, true); yield;
    yield* this.poses(i, B, 0); this.shapes[i] = { lods: [mid, low, far], cloth: b, face: h, mean: B.mean, hair: Math.max(H.hair, 0.05), size: (1.406 / B.joints[6]![1]!) * (B.sex === 'female' && B.cast < 3 ? 0.945 : 1) * (B.cast === 3 ? 0.74 : B.cast === 4 ? 1.21 : 1), dark: H.race === 'african', woman: B.sex === 'female' };
  }
  private *kin(k: number): Generator<void, void> {
    let B = kinBody(this.P, k, 0); while (!B) { yield; B = kinBody(this.P, k, 0); }
    // Those of them who have crests have all the same one, at this distance: whoever has somebody's own face is drawn by the city.
    const sort = kinSelf(k, 77).sort, s0 = sort & 3, s1 = sort >> 2, has = (i: number, g: THREE.BufferGeometry) => { const a = g.getAttribute('aKin'); if (!a) return true; const m = Math.round(a.getX(i)), p = m & 15, q = m >> 4; return (p === 0 || ((p >> s0) & 1) === 1) && (q === 0 || ((q >> s1) & 1) === 1); };
    const near = merge([{ g: B.lods[1]!, head: false }], has); yield; const low = merge([{ g: B.lods[2]!, head: false }], has); yield; const far = coarse(low.clone(), 0.115, true); yield; yield* this.poses(SHAPES + k, B, k + 1);
    this.shapes[SHAPES + k] = { lods: [near, low, far], cloth: B.cloth, face: 0, mean: B.mean, hair: 1, size: B.size, dark: false, woman: B.sex === 'female' };
  }
  private *poses(layer: number, B: BodyPart, kin: number): Generator<void, void> {
    const D = this.data, M = this.P.moves, half = THREE.DataUtils.toHalfFloat, o0 = layer * ROWS * WIDE * 4, out = PLAIN.f32, act = new Float32Array(12), A: number[] = []; let n = 0;
    // The first row is where the joints are on the pattern, for whatever hangs on them.
    for (let b = 0; b < BONES; b++) for (let c = 0; c < 3; c++) D[o0 + b * 12 + c] = half(B.frame.at[b * 3 + c]!);
    for (const [id, r] of Object.entries(R)) for (let f = 0; f < r.n; f++) {
      const k = r.speed ? f / r.n : f / Math.max(1, r.n - 1), d: Doing = { phase: k, speed: r.speed ?? 0, idle: r.idle ?? 0, luck: r.luck ?? 0.3, time: r.speed ? 2 : 3 + k * (r.secs ?? 1), act: null, o: 0, head: 1, way: kin ? wayOf(kin - 1) : null };
      if (r.act) { A.length = 0; for (let c = 0; c < 12; c++) A.push(0); r.act(k, A); act.set(A.slice(0, 12)); d.act = act; }
      pose(B.frame, M, d, out, 0); const o = o0 + (CLIPS[id]!.at + f) * WIDE * 4; for (let i = 0; i < BONES * 12; i++) D[o + i] = half(out[i]!); if (++n % 12 === 0) yield;
      if (layer === 0 && r.speed && f === 0) CLIPS[id]!.round = gait(M, B.frame.leg, r.speed, d.luck).round;
    }
    this.tex.addLayerUpdate(layer); this.tex.needsUpdate = true;
  }
}
let bank: Bank | null = null;
export const theBank = (P: People) => (bank ??= new Bank(P));
