import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import { poster } from '../../../render/capital/exchange-tape';
import { broadcast } from '../../../render/capital/voice-pics';
import type { HallDeck } from '../../../render/inside-two-deck';
import type { PlanetBody } from '../../../render/planet';
import type { Kit } from '../../../render/stationkit';
import { fit } from '../../../render/steads/nightlife-room';
import { mark } from '../../../render/strutt';
import type { Site } from '../../../universe/sites';
import { raise, type Host } from '../../towns/inside/two-host';
import { Band } from '../../steads/layers/nightlife/club';
import { V } from '../../steads/kit';
import type { Ctx, Sight } from '../../field';
import type { Soul } from '../../places/open';
import { PlotPlace, type PlotStead } from '../kit';
import { airOf, type Air } from './air';

export const BRASS: Rgb = [0.55, 0.36, 0.12], DARK: Rgb = [0.05, 0.05, 0.055], BONE: Rgb = [0.55, 0.52, 0.45], LIT: Rgb = [1, 0.76, 0.45], RED: Rgb = [0.34, 0.03, 0.03], STEEL: Rgb = [0.3, 0.32, 0.35], WOOD: Rgb = [0.2, 0.11, 0.055], COOL: Rgb = [0.5, 0.85, 1], CSS = '#ff9d7a', TAU = Math.PI * 2;
export type G2 = CanvasRenderingContext2D; export type Opt = { label: string; note?: string; off?: string; pick(): void };

/** What is on, as a picture one can hang anywhere: one canvas, painted a few times a second while somebody can see it. */
export class Telly {
  readonly tex: THREE.CanvasTexture; private g: G2; private wait = 0; readonly canvas: HTMLCanvasElement;
  constructor(readonly w = 640, readonly h = 360, private every = 0.11) { const c = (this.canvas = document.createElement('canvas')); c.width = w; c.height = h; this.g = c.getContext('2d')!; this.g.fillStyle = '#0d0b0e'; this.g.fillRect(0, 0, w, h); this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; }
  play(dt: number, a: Air, t: number) { if ((this.wait -= dt) > 0) return; this.wait = this.every; this.g.setTransform(1, 0, 0, 1, 0, 0); broadcast(this.g, this.w, this.h, t % 3600, a.screen()); this.tex.needsUpdate = true; }
  /** A screen, for a room. */
  hang(d: HallDeck, x: number, y: number, z: number, a: number, w: number, glow = 1.1, h = (w * this.h) / this.w) { const m = new THREE.Mesh(d.own(new THREE.PlaneGeometry(w, h)), d.own(new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(glow, glow, glow) }))); m.position.set(x, y, z); m.rotation.y = a; d.group.add(m); return m; }
  dispose() { this.tex.dispose(); this.canvas.width = 1; }
}
export const words = (t: string, ink = '#ffe3b8', back = '#0c0b0d') => (g: G2, W: number, H: number) => { g.fillStyle = back; g.fillRect(0, 0, W, H); g.fillStyle = ink; g.textAlign = 'center'; fit(g, t, W / 2, H * 0.53, H * 0.74, W * 0.94, 700); };
/** A dish, its mouth to `yaw` and `tilt` up from the level; `r` across its lip, its back at x, y, z. */
export function dish(k: Kit, x: number, y: number, z: number, r: number, yaw: number, tilt: number, c: Rgb = BONE, lit?: Rgb) {
  k.at(x, y, z, () => k.at(0, 0, 0, () => { const P: [number, number][] = []; for (let i = 0; i <= 7; i++) { const u = i / 7; P.push([r * u, r * 0.3 * u * u]); } k.mat(c).lathe([...P].reverse(), 28); k.mat(STEEL).lathe(P.map(([a, b]) => [a + 0.02 * r, b - 0.05 * r]), 28); k.mat(RED).lathe([[r * 0.98, r * 0.24], [r * 1.04, r * 0.3], [r * 0.98, r * 0.33]], 28); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.mat(STEEL).rod([Math.cos(a) * r * 0.62, r * 0.13, Math.sin(a) * r * 0.62], [0, r * 0.82, 0], r * 0.018, 5); } k.mat(BRASS).lathe([[0.01, r * 0.72], [r * 0.09, r * 0.76], [r * 0.07, r * 0.9], [0, r * 0.92]], 10); if (lit) k.glow(lit, 4).ball(0, r * 0.7, 0, r * 0.045, 8); k.mat(STEEL).lathe([[r * 0.16, -r * 0.2], [r * 0.2, 0.02 * r], [0, 0.02 * r]], 12); }, 0, Math.PI / 2 - tilt), yaw);
}
/** A camera on a wheeled stand, looking along `a` (0 is +z). */
export function camera(k: Kit, x: number, y: number, z: number, a: number, tall = 1.35) { k.at(x, y, z, () => { k.mat(DARK); for (let i = 0; i < 3; i++) { const q = (i / 3) * TAU; k.rod([0, 0.3, 0], [Math.sin(q) * 0.5, 0.08, Math.cos(q) * 0.5], 0.04, 6); k.ball(Math.sin(q) * 0.5, 0.07, Math.cos(q) * 0.5, 0.07, 8); } k.mat(STEEL).rod([0, 0.28, 0], [0, tall, 0], 0.07, 10); k.mat([0.16, 0.18, 0.2]).box(0, tall, -0.05, 0.4, 0.44, 0.8, 0.05); k.mat(BRASS).box(0, tall + 0.44, -0.05, 0.1, 0.06, 0.5, 0.02); for (const q of [-0.16, 0.16]) k.mat(DARK).at(0, tall + 0.58, -0.16 + q * 1.3, () => k.lathe([[0.19, -0.05], [0.19, 0.05], [0, 0.05]], 18), 0, 0, Math.PI / 2); k.mat(DARK).at(0, tall + 0.22, 0.35, () => k.lathe([[0.1, 0], [0.15, 0.3], [0.12, 0.3], [0.1, 0.1]], 14), 0, Math.PI / 2); k.glow([1, 0.12, 0.06], 5).ball(0.13, tall + 0.5, 0.33, 0.035, 6); }, a); }

/** What the five plots share: what is on, and ways of hanging, saying and moving. */
export abstract class Plot extends PlotPlace {
  readonly air: Air; protected telly: Telly | null = null; private flying = true; protected flags: THREE.Object3D[] = []; /** People who are lent a name: whom E goes to. */ protected named: { s: Soul; name: string; note: string; meet(): void; far?: number }[] = []; private noise: Band | null = null; /** How bright what shines may be, by what the eye is used to. */ protected dimmer = { value: 1 };
  constructor(s: PlotStead, b: PlanetBody, c: Ctx) { super(s, b, c); this.air = airOf(c); this.most = c.world.thrifty ? 12 : 30; }
  get band() { return (this.noise ??= new Band(this.c)); }
  protected hang(w: number, h: number, px: number, x: number, y: number, z: number, a: number, paint: (g: G2, W: number, H: number) => void, k = 1.1) { const p = poster(w, h, px, paint, this.dimmer, k); p.mesh.position.set(x, y, z); p.mesh.rotation.y = a; this.group.add(p.mesh); this.bin.push(p); return p; }
  protected emblem(x: number, y: number, z: number, r: number) { const p = this.hang(r * 2, r * 2, 256, x, y, z, 0, (g, W, H) => { g.fillStyle = '#0c0b0d'; g.fillRect(0, 0, W, H); mark(g, W / 2, H / 2, W * 0.47, '#141216', '#c79a3c'); }, 0.8); p.mesh.visible = this.flying; this.flags.push(p.mesh); return p; }
  /** What is on, out here. */
  protected screen(x: number, y: number, z: number, a: number, w: number, k = 1.35) { const T = (this.telly ??= new Telly(this.c.world.thrifty ? 480 : 768, this.c.world.thrifty ? 270 : 432, this.c.world.thrifty ? 0.2 : 0.11)); const p = poster(w, (w * T.h) / T.w, 4, () => {}, this.dimmer, k), m = p.mesh.material as THREE.ShaderMaterial; (m.uniforms.uT!.value as THREE.Texture).dispose(); m.uniforms.uT!.value = T.tex; p.mesh.position.set(x, y, z); p.mesh.rotation.y = a; this.group.add(p.mesh); this.bin.push({ dispose: () => { p.mesh.geometry.dispose(); m.dispose(); } }); return p.mesh; }
  protected tell(name: string, title: string, line: string, options: Opt[] = [], bye = 'I should go') { this.c.audio.blip(); this.say({ name, title, css: CSS }, line, options, bye); }
  /** Somewhere else at once, feet and eyes. */ protected put(x: number, y: number, z: number, fx: number, fz: number) { const w = this.c.walker; if (!w) return; this.c.talk.close(); w.pos.copy(this.seat.global(x, y + 0.06, z, V())); w.vel.set(0, 0, 0); w.turnTo(this.seat.dirGlobal(V(fx, 0, fz).normalize(), V()), 0); this.c.audio.whoosh(0.5); }
  protected sign(key: string, x: number, y: number, z: number, label: string, sub?: string, far = 130): Sight | null { const d = Math.hypot(this.me.x - x, this.me.z - z, (this.me.y - y) * 0.5); return d > 6 && d < far ? { key: `${this.site.id}/${key}`, pos: this.seat.global(x, y, z, V()), label, sub } : null; }
  protected person(x: number, y: number, z: number, fx: number, fz: number, seed: number, cloth: Rgb, o: Partial<Soul> = {}) { return this.add({ pos: V(x, y, z), face: V(fx, 0, fz).normalize(), seed, cloth, trim: BRASS, ...o }); }
  protected known(s: Soul, name: string, note: string, meet: () => void, far = 34) { this.named.push({ s, name, note, meet, far }); return s; }
  protected greet() { return this.named.filter((n) => !n.s.gone && n.s.hp > 0 && n.s.pos.distanceToSquared(this.me) < 20).map((n) => this.act(`p${n.name}`, n.s.pos.x, n.s.pos.y, n.s.pos.z, 2.8, `Talk to ${n.name}`, n.meet)); }
  protected names(): (Sight | null)[] { return this.named.filter((n) => !n.s.gone && n.s.hp > 0).map((n) => this.sign(`n${n.name}`, n.s.pos.x, n.s.pos.y + 2.15, n.s.pos.z, n.name, n.note, n.far)); }
  tick(dt: number) { this.dimmer.value = clamp(1.5 * (0.6 / this.c.world.pipe.exposure) ** 1.45, 0.16, 1.6); if (this.flying !== this.his) { this.flying = this.his; for (const f of this.flags) f.visible = this.flying; } if (this.far < 520 && this.telly && !this.c.room) this.telly.play(dt, this.air, this.c.time); if (this.far < 1500) this.go(dt); }
  protected abstract go(dt: number): void;
  protected room(make: Make, name: string, way = 'front') { return indoors(this, make, name, way); }
  override dispose() { super.dispose(); this.telly?.dispose(); this.noise?.dispose(); }
}
// ---- Inside
export interface Inside { c: Ctx; A: Air; P: PlotPlace; band: Band; way: string; telly: Telly; hour: number }
export type Live = Host & { busy?: boolean };
export type Make = (d: HallDeck, h: Live, I: Inside) => Generator<void, void>;
export function indoors(P: Plot, make: Make, name: string, way = 'front') {
  const c = P.c; if (c.room) return null; const telly = new Telly(640, 360, c.world.thrifty ? 0.2 : 0.1), I: Inside = { c, A: P.air, P, band: new Band(c), way, telly, hour: P.hour }, seed = hash32(P.stead.seed, name.length), p = P.seat.global(P.me.x, 0, P.me.z, new THREE.Vector3());
  const room = raise(c, { what: 'great', purpose: 'signal', name, town: 'The Voice', style: 'clean', seed, scheme: { key: `vo${name}` } as never, block: null as never }, (d, h) => { h.after(() => { I.band.dispose(); telly.dispose(); I.A.live = null; I.A.round = null; I.A.speech = null; }); h.each((dt) => { telly.play(dt, I.A, c.time); }); return make(d, h, I); });
  c.enter(room, { id: `vo${P.stead.id}`, kind: 'outpost', seed, name: `${name}, The Voice`, hint: '', radius: 20, dir: p.normalize(), h: P.site.h - 90, turn: 0, tier: 1 } as unknown as Site); return room;
}
/** One after another, as people talk. */
export function chat(h: Host, name: string, title: string, lines: readonly string[], then: () => Opt[], i = 0): void { const last = i >= lines.length - 1; h.ask(name, title, lines[i]!, last ? then() : [{ label: 'Go on', pick: () => chat(h, name, title, lines, then, i + 1) }], CSS); }
