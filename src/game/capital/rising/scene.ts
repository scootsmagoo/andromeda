import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { K, Kit, livery } from '../../../render/stationkit';
import { WHO, type Who } from '../../../universe/capital/rising/words';
import type { SceneId } from '../../../universe/capital/rising/spots';
import type { Site } from '../../../universe/sites';
import type { Act, Ctx, Sight } from '../../field';
import { OpenPlace, type Soul } from '../../places/open';
import { dressed, type Do } from '../lowlights/watch';
import type { Opt } from './save';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); const a = V();
export type Face = Who | { name: string; title: string; css?: string };
export const WARDEN = { cloth: [0.05, 0.05, 0.058] as Rgb, trim: [0.3, 0.012, 0.016] as Rgb, hat: 1, cast: 0, curious: false } as const, COATS: readonly Rgb[] = [[0.24, 0.07, 0.1], [0.08, 0.17, 0.2], [0.3, 0.2, 0.06], [0.12, 0.17, 0.08], [0.26, 0.14, 0.07], [0.16, 0.09, 0.2]], WOOD: Rgb = [0.22, 0.12, 0.055], BRASS: Rgb = [0.5, 0.33, 0.11], DARK: Rgb = [0.05, 0.048, 0.052], LAMP: Rgb = [1, 0.68, 0.34];
/** What our own people look like, out of doors and in. */
export const LOOKS: Record<Who, { cloth: Rgb; trim: Rgb; cast: number; hat?: number }> = { odile: { cloth: [0.26, 0.05, 0.13], trim: [0.5, 0.33, 0.1], cast: 1 }, bram: { cloth: [0.07, 0.12, 0.2], trim: [0.4, 0.2, 0.05], cast: 3 }, nibb: { cloth: [0.2, 0.19, 0.16], trim: [0.08, 0.08, 0.08], cast: 0 }, juno: { cloth: [0.4, 0.1, 0.24], trim: [0.05, 0.05, 0.06], cast: 4 }, plank: { cloth: [0.1, 0.16, 0.08], trim: [0.3, 0.3, 0.28], cast: 2 }, tam: { cloth: [0.3, 0.22, 0.05], trim: [0.08, 0.08, 0.1], cast: 0, hat: 1 }, pip: { cloth: [0.04, 0.22, 0.2], trim: [0.5, 0.2, 0.05], cast: 1 } };
export interface Spot { dir: readonly [number, number, number] | THREE.Vector3; turn: number; h?: number }

/** Something of ours at a street corner: there while the story wants it, and nobody else's. The two roads meet at 0, 0; kerbs seven metres out, walls eleven. */
export abstract class Scene extends OpenPlace {
  protected override most = 12; readonly r: Rng;
  constructor(body: PlanetBody, c: Ctx, readonly key: SceneId | 'hello' | 'curtain' | 'sky', q: Spot, name: string) {
    const d = q.dir, dir = d instanceof THREE.Vector3 ? d.clone().normalize() : V(d[0], d[1], d[2]); super({ id: `rise${key}`, kind: 'outpost', seed: hash32(0x715e, key.length, key.charCodeAt(key.length - 1)), name, hint: '', radius: 26, tier: 1, dir, h: q.h ?? body.heightAt(dir), turn: q.turn } as unknown as Site, body, c, livery(null)); this.r = new Rng(this.site.seed);
  }
  /** Not to be taken down just now, whatever the story says. */ get busy() { return false; }
  /** Where the thing itself is, for the mark over it: patch metres. */ readonly mark: [number, number, number] = [0, 3, 0];
  /** What to do here, if it is further on than the story's own line. */ step(): string | null { return null; }
  protected soul(x: number, z: number, f: number, o: Partial<Soul> = {}, act: Do | null = null): Soul { return this.add({ ...dressed(this.r), cloth: this.r.pick(COATS), pos: V(x, this.ground(x, z), z), face: V(Math.sin(f), 0, Math.cos(f)), act, curious: !act, ...o }); }
  protected one(w: Who, x: number, z: number, f: number, act: Do | null = null, o: Partial<Soul> = {}) { return this.soul(x, z, f, { ...LOOKS[w], seed: hash32(0x50, w.length, w.charCodeAt(0)), ...o }, act); }
  protected tell(w: Face, s: Soul | null, line: string, o: Opt[] = [], bye: string | null = 'Goodbye') { const q = typeof w === 'string' ? WHO[w] : w; this.c.audio.blip(); this.say({ ...q, at: s ? this.seat.global(s.pos.x, 1, s.pos.z, V()) : null }, line, o, bye ?? ''); }
  protected shut = () => this.c.talk.close();
  protected off(s: { x: number; z: number }) { return Math.hypot(s.x - this.me.x, s.z - this.me.z); }
  protected talk(s: Soul, name: string, fn: () => void, reach = 2.7): Act { return { ...this.act(`t${name}`, s.pos.x, s.pos.y, s.pos.z, reach, `Talk to ${name}`, fn), first: true }; }
  /** Whether somebody is looking this way, and could tell. */
  protected sees(s: Soul, x = this.me.x, z = this.me.z, far = 13, wide = 0.7) { const dx = x - s.pos.x, dz = z - s.pos.z, d = Math.hypot(dx, dz); return !s.gone && s.hp > 0 && d < far && (d < 1.6 || (dx * s.face.x + dz * s.face.z) / d > wide); }
  /** Up and down between some places, looking about at each. */
  protected beat(s: Soul & { at_?: number; wait_?: number }, p: readonly (readonly [number, number, number])[], dt: number, pace = 1.3, wait = 3) {
    if (s.goal || s.hp <= 0) return; if ((s.wait_ = (s.wait_ ?? 0) - dt) > 0) { const [, , f] = p[s.at_ ?? 0]!; a.set(Math.sin(f), 0, Math.cos(f)); s.face.lerp(a, Math.min(1, dt * 4)).normalize(); return; } s.at_ = ((s.at_ ?? -1) + 1) % p.length; const [x, z] = p[s.at_]!; s.pace = pace; s.goal = V(x, 0, z); s.there = () => { s.wait_ = wait; };
  }
  /** Comes along behind the player. */ protected tag(s: Soul, pace = 3.4, near = 2.4) { const d = this.off(s.pos); s.pace = d > 9 ? 6.5 : pace; if (d > near && d < 120) s.goal = (s.goal ?? V()).copy(this.me).setY(0); else s.goal = null; s.there = undefined; }
  sights(feet: THREE.Vector3): Sight[] { if (this.far > 150 || this.c.room) return []; const o: Sight[] = []; for (const q of this.names) { if (q.s?.gone || (q.on && !q.on())) continue; const p = q.s ? this.seat.global(q.s.pos.x, q.s.pos.y + 2.2, q.s.pos.z, V()) : this.seat.global(q.at![0], q.at![1], q.at![2], V()), d = p.distanceTo(feet); if (d < (q.far ?? 40) && d > 3) o.push({ key: `${this.site.id}${q.name}`, pos: p, label: q.name, sub: q.sub }); } return o; }
  protected names: { s?: Soul; at?: [number, number, number]; name: string; sub?: string; far?: number; on?: () => boolean }[] = [];
}
/** A canvas on a board, out of doors: a picture `w` by `h`, and how bright. */
export class Picture {
  readonly mesh: THREE.Mesh; private g: CanvasRenderingContext2D; private tex: THREE.CanvasTexture; private m: THREE.MeshBasicMaterial; private was = '';
  constructor(parent: THREE.Object3D, readonly W: number, readonly H: number, w: number, h: number) { const c = document.createElement('canvas'); c.width = W; c.height = H; this.g = c.getContext('2d')!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.m = new THREE.MeshBasicMaterial({ map: this.tex }); this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.m); parent.add(this.mesh); }
  show(state: string, f: (g: CanvasRenderingContext2D, W: number, H: number) => void) { if (state === this.was) return; this.was = state; this.g.setTransform(1, 0, 0, 1, 0, 0); f(this.g, this.W, this.H); this.tex.needsUpdate = true; }
  set glow(k: number) { this.m.color.setScalar(k); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.m.dispose(); this.tex.dispose(); }
}
/** Suitcases, tied with string, in a pile. */
export function bags(k: Kit, r: Rng, x: number, y: number, z: number, n: number) { const C: readonly Rgb[] = [[0.24, 0.12, 0.05], [0.3, 0.05, 0.05], [0.07, 0.15, 0.17], [0.34, 0.26, 0.14], [0.12, 0.14, 0.07]]; for (let i = 0; i < n; i++) { const w = r.range(0.45, 0.8), h = r.range(0.32, 0.5), u = (i % 3) * 0.72 - 0.7 + r.range(-0.08, 0.08), v = Math.floor(i / 3); k.at(x + u, y + v * 0.34, z + r.range(-0.12, 0.12), () => { k.mat(r.pick(C), K.leaf).box(0, 0, 0, w, h * 0.72, 0.24, 0.03); k.mat([0.5, 0.42, 0.28]).box(0, 0, 0, 0.03, h * 0.72 + 0.01, 0.25); k.mat([0.1, 0.06, 0.04]).box(0, h * 0.72, 0, 0.16, 0.05, 0.03); }, r.range(-0.3, 0.3)); } }
/** Little flags on a string from here to there. */
export function bunting(k: Kit, p: readonly [number, number, number], q: readonly [number, number, number], sag = 1, n = 18) { const C: readonly Rgb[] = [[0.5, 0.05, 0.06], [0.52, 0.34, 0.06], [0.05, 0.28, 0.3], [0.42, 0.1, 0.3], [0.1, 0.3, 0.1], [0.5, 0.46, 0.38]], at = (f: number): [number, number, number] => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f - sag * 4 * f * (1 - f), p[2] + (q[2] - p[2]) * f]; for (let i = 0; i < n; i++) { const u = at(i / n), v = at((i + 1) / n), m = at((i + 0.5) / n); k.mat(DARK).rod(u, v, 0.012, 3); k.mat(C[i % C.length]!, K.leaf); const d: [number, number, number] = [m[0], m[1] - 0.48, m[2]]; k.tri([u[0] * 0.85 + v[0] * 0.15, u[1] * 0.85 + v[1] * 0.15, u[2] * 0.85 + v[2] * 0.15], d, [u[0] * 0.15 + v[0] * 0.85, u[1] * 0.15 + v[1] * 0.85, u[2] * 0.15 + v[2] * 0.85]); k.tri([u[0] * 0.15 + v[0] * 0.85, u[1] * 0.15 + v[1] * 0.85, u[2] * 0.15 + v[2] * 0.85], d, [u[0] * 0.85 + v[0] * 0.15, u[1] * 0.85 + v[1] * 0.15, u[2] * 0.85 + v[2] * 0.15]); } }
