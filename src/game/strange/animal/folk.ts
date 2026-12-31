import * as THREE from 'three';
import { TAU, damp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import type { Post, TownPlan } from '../../../render/strange/animal-town';
import type { World } from '../../../render/world';
import { FOOT, HEART, type Tick, angle, heave, midX, midY, off, wall, wide } from './plan';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
export type Who = 'oona' | 'quill' | 'ferro' | 'amadi' | 'tam' | 'pip' | 'bram' | 'lil';
export interface Body { who?: Who; name: string; title: string; /** What sort of passer-by. */ sort: 'known' | 'child' | 'trade' | 'door' | 'walk'; s: number; a: number; yaw: number; hs: number; ha: number; hy: number; seed: number; cast: number; size: number; coat: Rgb; trim: Rgb; pose: 'stand' | 'sit' | 'work' | 'read'; /** For walkers: round or along, and how fast. */ way?: { ring: boolean; v: number; from: number; to: number }; duck: number; at: V3 }
const FIRST = ['Ada', 'Bo', 'Corin', 'Dell', 'Effie', 'Fenn', 'Gus', 'Hetty', 'Ivo', 'Juna', 'Kit', 'Lorne', 'Mab', 'Ned', 'Orla', 'Perrin', 'Ros', 'Sim', 'Tilda', 'Wyn'], LAST = ['Bilge', 'Cooper', 'Dray', 'Gantry', 'Hatch', 'Keel', 'Lantern', 'Mizzen', 'Purser', 'Stoker', 'Tiller'];
/** Everybody who lives in it: where they stand, which way up, and where they get to when something is going on. */
export class Folk {
  readonly all: Body[] = []; private crowd: Crowd; private w: Walkers; private fright = 0;
  constructor(world: World, lit: World['self'], parent: THREE.Object3D, plan: TownPlan, tam: Post, near: number) {
    const r = new Rng(0xf0f), add = (o: Partial<Body> & { s: number; a: number; yaw: number; name: string; title: string; sort: Body['sort'] }) => this.all.push({ hs: o.s, ha: o.a, hy: o.yaw, seed: hash32(this.all.length, 0x51), cast: r.int(0, 2), size: r.range(0.94, 1.05), coat: r.pick([[0.36, 0.22, 0.14], [0.2, 0.28, 0.32], [0.42, 0.33, 0.2], [0.3, 0.14, 0.12], [0.24, 0.3, 0.2]] as Rgb[]), trim: r.pick([[0.7, 0.5, 0.2], [0.65, 0.6, 0.5], [0.2, 0.45, 0.45]] as Rgb[]), pose: 'stand', duck: 0, at: V(), ...o });
    add({ who: 'oona', name: 'Oona Tallis', title: 'keeps the tide gate', sort: 'known', ...plan.gate, yaw: Math.PI, cast: 2, coat: [0.55, 0.42, 0.12], trim: [0.2, 0.4, 0.45] });
    { const h = plan.hall, R = wide(h.s), f = 5.6; add({ who: 'quill', name: 'Hesper Quill', title: 'mayor of Low Tide', sort: 'known', s: h.s + Math.cos(h.yaw) * f, a: h.a + (Math.sin(h.yaw) * f) / R, yaw: h.yaw, cast: 0, coat: [0.12, 0.2, 0.26], trim: [0.75, 0.55, 0.2] }); }
    add({ who: 'ferro', name: 'Dr Ines Ferro', title: 'physician, and vet', sort: 'known', ...plan.clinic, yaw: Math.PI, cast: 0, coat: [0.72, 0.7, 0.64], trim: [0.55, 0.16, 0.14] });
    { const h = plan.school, R = wide(h.s), x = 2.6, z = -3.1, c = Math.cos(h.yaw), k = Math.sin(h.yaw); add({ who: 'amadi', name: 'Mr Amadi', title: 'schoolteacher', sort: 'known', s: h.s - k * x + c * z, a: h.a + (c * x + k * z) / R, yaw: h.yaw, cast: 4, size: 0.92, coat: [0.3, 0.2, 0.34], trim: [0.8, 0.7, 0.4] }); }
    plan.pupils.forEach((p, i) => add({ who: (['pip', 'bram', 'lil'] as const)[i], name: ['Pip', 'Bram', 'Lil', 'Otto', 'Wren', 'Nan'][i]!, title: 'pupil', sort: 'child', ...p, size: 0.6 + 0.03 * i, coat: r.pick([[0.6, 0.3, 0.12], [0.2, 0.42, 0.45], [0.55, 0.5, 0.2]] as Rgb[]) }));
    add({ who: 'tam', name: 'Tam Arrel', title: 'keeper of the anchor', sort: 'known', ...tam, yaw: 0, cast: 3, size: 1.02, coat: [0.2, 0.18, 0.17], trim: [0.5, 0.33, 0.14] });
    const name = () => `${r.pick(FIRST)} ${r.pick(LAST)}`; for (const p of plan.stalls) add({ name: name(), title: r.pick(['sells tide apples', 'sells buttons', 'sells soup', 'mends pans', 'sells eels, or says so', 'sells lamp oil']), sort: 'trade', ...p, cast: r.int(0, 3), pose: 'work' });
    for (let i = 0; i < 15; i++) { const d = plan.doors[(i * 7 + 2) % plan.doors.length]!; add({ name: name(), title: r.pick(['was born here', 'came down in a survey boat', 'has the good window', 'plays the harmonium']), sort: 'door', s: d.s, a: d.a, yaw: d.yaw, pose: r.pick(['stand', 'read', 'stand']) as Body['pose'] }); }
    for (let i = 0; i < 13; i++) { const ring = i % 3 !== 0, s = ring ? 189.5 + (i % 7) * 19 : r.range(180, 320), a = ring ? r.range(0, TAU) : FOOT + r.pick([-1, 1]) * r.range(1.6, 3) / 38; add({ name: name(), title: r.pick(['on the way home', 'on the way to work', 'out for the air']), sort: 'walk', s, a, yaw: 0, way: { ring, v: r.range(0.9, 1.5) * r.pick([-1, 1]), from: 176, to: 330 } }); }
    const n = this.all.length; this.crowd = new Crowd(world, lit, parent, n, near); this.crowd.ambient.setRGB(0.05, 0.035, 0.02);
    this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), idle: new Uint8Array(n).fill(255), act: new Float32Array(n * ACT), gaze: new Float32Array(n * 2) };
    this.all.forEach((q, i) => { this.w.seed[i] = q.seed; this.w.cast![i] = q.cast; this.w.scale![i] = q.size; this.w.uniform!.set(q.coat, i * 3); this.w.trim!.set(q.trim, i * 3); if (q.pose === 'read') this.w.idle![i] = 3; if (q.who === 'quill') this.w.idle![i] = 4; if (q.who === 'ferro') this.w.idle![i] = 2; });
  }
  /** Moves somebody for good: to where the story has got to. */
  station(who: Who, p: { s: number; a: number; yaw: number }) { const q = this.all.find((b) => b.who === who)!; q.s = q.hs = p.s; q.a = q.ha = p.a; q.yaw = q.hy = p.yaw; }
  by(who: Who) { return this.all.find((b) => b.who === who)!; }
  /** Something loud. */
  scare(k = 3) { this.fright = k; }
  get scared() { return this.fright > 0; }
  update(dt: number, time: number, T: Tick, feet: V3 | null, cam: V3) {
    this.fright = Math.max(0, this.fright - dt); const w = this.w, fs = feet?.z ?? -999, fa = feet ? angle(feet) : 0; void HEART;
    this.all.forEach((q, i) => {
      const R = wall(q.s, q.a); let yaw = q.hy, v = 0; const dx = Math.atan2(Math.sin(fa - q.a), Math.cos(fa - q.a)) * R, dz = fs - q.s, d = Math.hypot(dx, dz), near = feet && off(feet) > R - 6;
      if (q.way && this.fright <= 0) { if (!(near && d < 2.6)) { v = Math.abs(q.way.v); if (q.way.ring) q.a += (q.way.v * dt) / R; else { q.s += q.way.v * dt; if (q.s > q.way.to || q.s < q.way.from) q.way.v *= -1; q.s = Math.min(q.way.to, Math.max(q.way.from, q.s)); } } yaw = q.way.ring ? (q.way.v > 0 ? Math.PI / 2 : -Math.PI / 2) : q.way.v > 0 ? 0 : Math.PI; }
      if (near && d < (q.sort === 'known' ? 7 : 3.4) && q.pose !== 'sit') yaw = Math.atan2(dx, dz);
      q.yaw += Math.atan2(Math.sin(yaw - q.yaw), Math.cos(yaw - q.yaw)) * damp(4, dt); q.duck += ((this.fright > 0 ? 1 : 0) - q.duck) * damp(7, dt);
      const step = q.sort === 'child' ? 0.22 : 0, rad = R - heave(q.s, T) - step, o = i * 3, x = Math.sin(q.yaw), z = Math.cos(q.yaw), sa = Math.sin(q.a), ca = Math.cos(q.a); q.at.set(midX(q.s) + ca * rad, midY(q.s) + sa * rad, q.s); q.at.toArray(w.pos, o); w.up[o] = -ca; w.up[o + 1] = -sa; w.up[o + 2] = 0; w.dir[o] = -sa * x; w.dir[o + 1] = ca * x; w.dir[o + 2] = z; w.speed[i] = v;
      const A = w.act!, s = i * ACT; A.fill(0, s, s + ACT); if (q.duck > 0.05) { A[s + 8] = q.duck; A.set([0.1, 1.55, -0.1, q.duck, -0.1, 1.55, -0.1, q.duck], s); } else if (q.sort === 'child') { A[s + 8] = 2.35; if (Math.sin(time * 0.5 + i * 2.1) > 0.8) A.set([0.16, 1.95, -0.06, 1], s); } else if (q.pose === 'work' && !(near && d < 3.4)) { const k = Math.sin(time * 3 + i) * 0.06; A.set([0.16 + k, 1.08, -0.42, 1, -0.16, 1.06 - k, -0.4, 1], s); A[s + 9] = 0.12; }
      if (near && d < 9) { w.gaze![i * 2] = 0; w.gaze![i * 2 + 1] = 0; }
    });
    this.crowd.update(dt, time, w, cam);
  }
  dispose() { this.crowd.dispose(); }
}
