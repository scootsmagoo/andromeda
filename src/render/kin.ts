import * as THREE from 'three';
import { hex, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { PEOPLES, PEOPLE_IDS, type PeopleId } from '../universe/peoples';
import type { BodyPart, People } from './figure-load';
import { Bone, type Doing, type Way } from './figure-pose';
import { SlowWork } from './life-mesh';
import { coarse } from './coarse';
import { Clay, EXTRA, PART, frameOf, pull, sew, v, type Hold, type V3 } from './kin-clay';
import { HEADS } from './kin-heads';
import { BODIES, lower, tail, type Place } from './kin-parts';
import { smoothstep } from '../core/math';

/**
 * The peoples as bodies: see universe/peoples.ts for who they are. Two dressed shapes each, head and all in one mesh, sewn the first time
 * one of them is about and kept. Whoever is one of them is drawn by `Figures` like anybody else; what is different is said here.
 */
export interface KinBody extends BodyPart { /** How much larger than their pattern they have to be drawn to stand 1.76 before their own `tall`. */ size: number; head: number; /** Where the second pair of arms, or the tail, turns. */ pivots: V3[]; /** Whose clothes: which map. */ cloth: number; /** Woven without the print it came with. */ plain: boolean }
interface Look { /** Hair, crest, leaves, frill. */ second: readonly Rgb[]; /** Trousers and the like. */ low: readonly Rgb[]; way: Way }
const h = (...c: string[]) => c.map(hex);
const LOOKS: Record<PeopleId, Look> = {
  veshi: { second: h('#e0553a', '#f08a4a', '#c23a5a', '#e8c04a', '#3ab8b0'), low: h('#2a3f46', '#5a4a38', '#1f4a52'), way: { roll: 0.03, hunch: 0, neck: 0.06, bob: 0.004, out: 0.05 } },
  korrum: { second: h('#8a7a68', '#5a5450', '#a08868'), low: h('#3a332c', '#4a3a2a', '#2c2c30'), way: { roll: 0.12, hunch: 0.13, neck: 0.12, bob: 0, out: 0.26 } },
  ithiri: { second: h('#e8b02a', '#d8413a', '#2f7ac0', '#f0ead8', '#3aa078', '#7a4aa8'), low: h('#6a4a30', '#3a4a6a', '#8a6a3a'), way: { roll: -0.02, hunch: 0.1, neck: 0.2, bob: 0.034, out: 0.1 } },
  tessar: { second: h('#d8622a', '#2a8ab0', '#c8a02a', '#a83a3a', '#3a9a7a'), low: h('#d8c8a0', '#7a5a3a', '#e8dcc0'), way: { roll: 0.05, hunch: 0.08, neck: 0.14, bob: 0, out: 0.08 } },
  nuumi: { second: h('#d8d0f0', '#8a80c8', '#f0e8f8', '#4a4890'), low: h('#232048', '#2f2a50', '#1f3040'), way: { roll: 0.0, hunch: 0.07, neck: 0.08, bob: 0, out: 0 } },
  thessil: { second: h('#5a8a2a', '#3a7030', '#c87a22', '#8aa03a', '#a83a2a', '#d8a8b8'), low: h('#4a4a2a', '#5a4630', '#6a6a44'), way: { roll: 0.045, hunch: 0.03, neck: 0.04, bob: 0, out: 0.1 } },
  kyth: { second: h('#d89a2a', '#8a4a1a', '#c86a20', '#3a6a5a'), low: h('#3a2c1a', '#5a4020', '#2a2a24'), way: { roll: 0.025, hunch: 0.16, neck: 0.1, bob: 0.004, out: 0.12 } },
  unowned: { second: h('#40e0ff', '#ff9030', '#f4f8ff', '#8aff6a'), low: h('#2a2c30', '#4a4e54', '#1f3048'), way: { roll: 0.02, hunch: 0, neck: 0, bob: 0, out: 0.05 } },
};
export const wayOf = (kin: number) => LOOKS[PEOPLE_IDS[kin]!].way;
/** What they are full of. */
export const kinBlood = (kin: number): Rgb => PEOPLES[PEOPLE_IDS[kin]!].blood;
/** Height against anybody's, before they are any age or size in particular. */
export const kinTall = (kin: number) => PEOPLES[PEOPLE_IDS[kin]!].tall;
/** Twelve numbers of colour, as crowd.ts keeps them: top, bottom, skin, trim. Theirs, from their own cloth, washed a few times: the game's own light makes colours a good deal louder than the bench does. */
export function kinDress(kin: number, r: Rng): number[] {
  const p = PEOPLES[PEOPLE_IDS[kin]!], L = LOOKS[p.id], dye = (c: Rgb, k: number, s = 0.36): Rgb => { const g = (c[0] + c[1] + c[2]) / 3, m = k * (1 + r.range(-0.18, 0.18)); return [(c[0] * (1 - s) + g * s) * m, (c[1] * (1 - s) + g * s) * m, (c[2] * (1 - s) + g * s) * m]; };
  const a = r.int(0, p.cloth.length - 1), b = (a + r.int(1, p.cloth.length - 1)) % p.cloth.length, skin = r.weighted(p.skin.map((c, i) => [c, 4 / (i + 1.6)] as const));
  return [...dye(p.cloth[a]!, 0.56), ...dye(r.pick(L.low), 0.8), ...dye(skin, 0.92, 0.2), ...dye(p.cloth[b]!, 0.64)];
}
/** The rest of who they are, from their seed. */
export function kinSelf(kin: number, seed: number) {
  const r = new Rng(seed ^ 0x6b696e), p = PEOPLES[PEOPLE_IDS[kin]!], c = r.pick(LOOKS[p.id].second), g = (c[0] + c[1] + c[2]) * 0.07;
  return { body: r.chance(0.5) ? 1 : 0, sort: r.int(0, 3) + 4 * r.int(0, 3), second: [c[0] * 0.58 + g, c[1] * 0.58 + g, c[2] * 0.58 + g] as Rgb, own: r.next() };
}

/** Eyes, mouths and light, for the shader: see kin-skin.ts. Mouth: height, how it curves, half width, how thick. */
const MOUTH: Record<PeopleId, readonly [number, number, number, number]> = { veshi: [-0.014, 5, 0.05, 0.0016], korrum: [-0.034, 2, 0.05, 0.003], ithiri: [0.012, 0, 0.001, 0.0005], tessar: [-0.006, -1.5, 0.062, 0.0018], nuumi: [-0.022, 9, 0.016, 0.0013], thessil: [-0.034, -4, 0.026, 0.002], kyth: [-0.5, 0, 0.001, 0.001], unowned: [-0.5, 0, 0.001, 0.001] };
export const kinUniforms = (kin: number, b: KinBody) => { const p = PEOPLES[PEOPLE_IDS[kin]!], m = MOUTH[p.id], c = (x: Rgb) => new THREE.Color(...x); return { uKin: { value: kin }, uMouth: { value: new THREE.Vector4(...m) }, uHeadK: { value: b.head }, uPlain: { value: b.plain ? 1 : 0 }, uGlowA: { value: c(p.light[0]!) }, uGlowB: { value: c(p.light[p.light.length - 1]!) } }; };

const NECKS = (J: readonly V3[]) => (_x: number, y: number): Hold => { const a = J[3]![1], b = J[4]![1], t = (y - a) / (b - a); return t < 0 ? [[2, Math.min(1, -t * 2.2)], [3, 1 - Math.min(1, -t * 2.2)]] : [[3, 1 - smoothstep(0.25, 1, t)], [4, smoothstep(0.25, 1, t)]]; };
function* sewKin(P: People, kin: number, out: (KinBody | null)[]): Generator<void, void> {
  const id = PEOPLE_IDS[kin]!, ref = P.bodies.find((b) => b.name === 'm-jacket')!.joints as unknown as V3[], heads: Clay[] = [];
  for (let l = 0; l < 3; l++) { const c = (heads[l] = new Clay(l)); yield* HEADS[id](c); yield; }
  for (const [n, B] of BODIES[id].entries()) {
    const src = P.bodies.find((b) => b.name === B.from)!, pulled = pull(src.joints, B.build), J = pulled.to, k = src.joints[4]![1]! / ref[4]![1], at = src.joints as unknown as V3[];
    const q: Place = (b, x, y, z) => pulled.move(b, v.add(at[b]!, v.sub([x, y, z], ref[b]!), k)), snip = B.snip && ((p: number, b: number, x: number, y: number, z: number) => B.snip!(p, b, x / k, y / k, z / k)), lods: THREE.BufferGeometry[] = [];
    for (let l = 0; l < 3; l++) {
      const c = new Clay(l), hold = NECKS(J); B.add(c, J, q, !!B.short || B.from === 'f-flapper'); yield;
      c.tube([v.add(J[3]!, [0, -0.075, 0.012]), v.add(J[3]!, [0, -0.01, 0.004]), v.mix(J[3]!, J[4]!, 0.5), v.add(J[4]!, [0, 0.0, 0.004])], [B.neck[0] * (B.open ? 1.8 : 1.25), B.neck[0] * (B.open ? 1.08 : 1), (B.neck[0] + B.neck[1]) / 2, B.neck[1]], { part: id === 'unowned' ? PART.dark : PART.hide, on: hold }, { n: 14, smooth: 3 });
      c.put(heads[l]!, J[4]!, B.head); const g = yield* sew(src, l, pulled, snip, c, B.short && [B.short[0] * k, B.short[1]]); yield; lods.push(l < 2 ? g : coarse(g, 0.034)); yield;
    }
    const pivots: V3[] = id === 'tessar' ? tail(J, q).slice(0, 4) : id === 'kyth' ? [...lower(J, q, 1).slice(0, 2), ...lower(J, q, -1).slice(0, 2)] as V3[] : [];
    out[n] = { name: `${id}-${n}`, sex: src.sex, cast: 16 + kin, lods, joints: pulled.joints, mean: src.mean, frame: frameOf(pulled.joints), size: 1.76 / (J[4]![1] + 0.155 * B.head), head: B.head, pivots, cloth: P.bodies.indexOf(src), plain: B.from === 'f-tall' };
    yield;
  }
}
/** Everybody sewn so far, and those still being. One bench for however many crowds there are. */
const made: (KinBody | null)[][] = PEOPLE_IDS.map(() => [null, null]), asked = new Set<number>(), bench = new SlowWork();
/** Whether anybody is still being made. */
export const kinBusy = () => !bench.idle;
export const kinWork = (ms: number) => { if (!bench.idle) bench.run(ms); };
/** All of them, a few milliseconds at a time while the player is still in the ship, so that nobody is missing from the first street. */
export function kinEarly(P: People) {
  PEOPLE_IDS.forEach((_, k) => kinBody(P, k, 0));
  const on = () => { kinWork(3); if (kinBusy()) setTimeout(on, 24); }; on();
}
export function kinBody(P: People, kin: number, n: number): KinBody | null {
  if (!asked.has(kin)) { asked.add(kin); bench.add(sewKin(P, kin, made[kin]!)); }
  return made[kin]![n]!;
}

// ---- what hangs behind them, or folds in front

const A = new THREE.Matrix4(), B = new THREE.Matrix4(), T = new THREE.Matrix4(), e3 = new THREE.Euler();
const read = (R: Float32Array, o: number, m: THREE.Matrix4) => m.set(R[o]!, R[o + 1]!, R[o + 2]!, R[o + 3]!, R[o + 4]!, R[o + 5]!, R[o + 6]!, R[o + 7]!, R[o + 8]!, R[o + 9]!, R[o + 10]!, R[o + 11]!, 0, 0, 0, 1);
const write = (m: THREE.Matrix4, R: Float32Array, o: number) => { const e = m.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) R[o + r * 4 + c] = e[c * 4 + r]!; };
const bend = (m: THREE.Matrix4, p: V3, x: number, y: number, z: number) => m.multiply(T.makeRotationFromEuler(e3.set(x, y, z)).setPosition(p[0], p[1], p[2])).multiply(T.makeTranslation(-p[0], -p[1], -p[2]));
/** Rows for the bones past the usual, after `pose` has done the rest: row `o` numbers in. */
export function kinExtra(b: KinBody, R: Float32Array, o: number, d: Doing) {
  if (!b.pivots.length) return;
  const t = d.time + d.luck * 97, go = smoothstep(0.03, 0.6, d.speed), w = 1 - (d.rw ?? 0), ph = d.phase * Math.PI * 2, at = (i: number) => o + EXTRA[i]! * 12;
  if (b.pivots.length === 4 && b.name.startsWith('tessar')) {
    read(R, o + Bone.hips * 12, A); const bent = d.act ? d.act[d.o + 8]! : 0, sat = Math.min(1, bent), P = b.pivots;
    // Swings the other way to the hips, each length of it a little after the last; tucked up when there is a floor to sit on.
    for (let i = 0; i < 3; i++) { const lag = i * 0.75, y = w * (go * 0.2 * Math.sin(ph - lag) + (1 - go) * 0.13 * Math.sin(t * 0.8 - lag) * (1 + 0.6 * Math.sin(t * 0.23))); bend(A, P[i]!, (i ? -0.22 : 0.75) * sat - go * 0.1 + 0.05 * Math.sin(t * 0.6 - lag) * w, y + sat * 0.35 * (d.luck > 0.5 ? 1 : -1), 0); write(A, R, at(i)); }
    return;
  }
  read(R, o + Bone.chest * 12, B);
  for (const s of [0, 1]) {
    const u = s ? -1 : 1, busy = smoothstep(-0.1, 0.7, Math.sin(t * 0.37 + s * 2.1)), g = w * (Math.sin(t * 2.6 + s * 1.4) * 0.5 + Math.sin(t * 4.1 + d.luck * 30) * 0.3) * busy, talk = d.idle === 1 ? 1 : 0.45;
    A.copy(B); bend(A, b.pivots[s * 2]!, go * 0.28 * Math.sin(ph + s * Math.PI) + 0.12 * g * talk + (1 - w) * 0.5, u * 0.18 * g * talk, u * (0.05 + 0.1 * g * talk)); write(A, R, at(s * 2));
    bend(A, b.pivots[s * 2 + 1]!, 0.3 * g * talk - 0.15 * go, u * (0.2 * g * talk + 0.1), 0); write(A, R, at(s * 2 + 1));
  }
}
