import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Glazing, Works, glass } from '../../../render/civic/live';
import { poster } from '../../../render/capital/exchange-tape';
import { mark } from '../../../render/strutt';
import { K, Kit } from '../../../render/stationkit';
import { fit } from '../../../render/steads/nightlife-room';
import type { PlanetBody } from '../../../render/planet';
import { BOOSTS, kinSave } from '../../../universe/enclave-life';
import { freshBook, mendBook, type Book } from '../../../universe/capital/heights/book';
import { isWorn, wardrobe } from '../../wares';
import type { Act, Ctx, Sight } from '../../field';
import type { Soul } from '../../places/open';
import { PlotPlace, type PlotStead } from '../kit';
import { V } from '../../steads/kit';

export const BRASS: Rgb = [0.55, 0.36, 0.12], DARK: Rgb = [0.05, 0.05, 0.055], SHELL: Rgb = [0.62, 0.6, 0.55], LIT: Rgb = [1, 0.76, 0.45], WOOD: Rgb = [0.2, 0.11, 0.055], RED: Rgb = [0.3, 0.025, 0.03], LINEN: Rgb = [0.6, 0.57, 0.5], GREEN: Rgb = [0.05, 0.12, 0.035], CSS = '#f2c485', TAU = Math.PI * 2;
export type Opt = { label: string; note?: string; off?: string; pick(): void };
type G2 = CanvasRenderingContext2D; type P3 = [number, number, number];
/** People dressed for the evening. */
export const GOWNS: readonly Rgb[] = [[0.03, 0.03, 0.05], [0.3, 0.02, 0.06], [0.02, 0.1, 0.16], [0.34, 0.22, 0.05], [0.16, 0.03, 0.2], [0.42, 0.38, 0.32], [0.05, 0.16, 0.12]];
export const LIVERY: Rgb = [0.05, 0.13, 0.11];

const mended = new WeakSet<object>();
export function bookOf(c: Pick<Ctx, 'bag'>): Book { const b = c.bag<Book>('prime-heights', freshBook); if (!mended.has(b)) { mendBook(b); mended.add(b); } return b; }
export const knows = (c: Pick<Ctx, 'bag'>, k: string) => bookOf(c).k.includes(k);
/** Writes a word down. True the first time. */
export function learn(c: Pick<Ctx, 'bag' | 'keep'>, k: string) { const b = bookOf(c); if (b.k.includes(k)) return false; b.k.push(k); c.keep(); return true; }
export function forget(c: Pick<Ctx, 'bag' | 'keep'>, ...ks: string[]) { const b = bookOf(c); b.k = b.k.filter((x) => !ks.includes(x)); c.keep(); }
export const pay = (c: Ctx, n: number) => { if (c.deals.p.credits < n) return false; c.deals.earn(-n); c.audio.coin(); return true; };
export const short = (c: Ctx, n: number) => (c.deals.p.credits < n ? `You need ${n.toLocaleString('en')} cr` : undefined);
/** How well dressed somebody is, in garments that would do. */
export function dressed(c: Ctx) { return ['g_topper', 'g_coatstar', 'g_coatpin', 'g_coatred', 'g_coatsea', 'g_coatbend', 'g_halfmask', 'g_monocle', 'g_cane', 'g_cape', 'p_gold', 'p_chrome', 'p_night'].filter((g) => isWorn(c, g)).length + (Object.keys(wardrobe(c).on).length > 3 ? 1 : 0); }
/** Pay for a thing done: all of it the first time, a fifth after that. */
export function reward(c: Ctx, first: number, times: number) { const n = Math.round(times <= 1 ? first : first / 5); c.deals.earn(n); c.audio.coin(); return n; }
export const words = (t: string, ink = '#f0d9a8', back = '#0c0b0d') => (g: G2, W: number, H: number) => { g.fillStyle = back; g.fillRect(0, 0, W, H); g.fillStyle = ink; g.textAlign = 'center'; fit(g, t, W / 2, H * 0.53, H * 0.72, W * 0.94, 700); };

/** What the four of them share: glass, rails, lifts, signs, and ways of talking. */
export abstract class High extends PlotPlace {
  readonly w: Works; private sun = V(); /** 0 by day to 1 after dark. */ night = 0; private flying = true; protected flags: THREE.Object3D[] = []; protected halls: { dispose(): void }[] = [];
  constructor(s: PlotStead, b: PlanetBody, c: Ctx) { super(s, b, c); this.w = new Works(b, c.city as never, c.world.tex.detail); this.bin.push(this.w); this.most = c.world.thrifty ? 12 : 24; (this.cover as { k: number }).k = 0; this.recover(); /* They dust. */ }
  get b() { return bookOf(this.c); } get N() { return this.hour >= 19 || this.hour < 5.5; }
  /** Whether the servants have stopped work. */ get strike() { return this.b.out > this.c.deals.p.clock; }
  protected hang(w: number, h: number, px: number, x: number, y: number, z: number, a: number, paint: (g: G2, W: number, H: number) => void, k = 1.1) { const p = poster(w, h, px, paint, this.u.uDim as unknown as { value: number }, k); const m = p.mesh.material as THREE.ShaderMaterial; m.uniforms.uDim = this.dim1; p.mesh.position.set(x, y, z); p.mesh.rotation.y = a; this.group.add(p.mesh); this.bin.push(p); return p; }
  private dim1 = { value: 1 };
  protected tell(name: string, title: string, line: string, options: Opt[] = [], bye = 'I should go') { this.say({ name, title, css: CSS }, line, options, bye); }
  /** One line after another, as people talk, and then what can be said to it. */
  protected chat(name: string, title: string, lines: readonly string[], then: Opt[] = [], bye = 'I should go', i = 0): void { const last = i >= lines.length - 1; this.say({ name, title, css: CSS }, lines[i]!, last ? then : [{ label: 'Go on', pick: () => this.chat(name, title, lines, then, bye, i + 1) }], last ? bye : ''); }
  /** Somewhere else at once, feet and eyes: lifts. */
  put(x: number, y: number, z: number, fx: number, fz: number, title?: string, sub?: string) { const w = this.c.walker; if (!w) return; this.c.talk.close(); w.pos.copy(this.seat.global(x, y + 0.06, z, V())); w.vel.set(0, 0, 0); w.turnTo(this.seat.dirGlobal(V(fx, 0, fz).normalize(), V()), 0); this.c.audio.whoosh(0.5); if (title) this.c.announce(title, sub, 4); }
  /** The same, for whoever comes out of a room. */ out(x: number, y: number, z: number, fx: number, fz: number) { this.c.talk.close(); this.c.leave({ pos: this.seat.global(x, y + 0.06, z, V()), face: this.seat.dirGlobal(V(fx, 0, fz).normalize(), V()) }); this.c.audio.whoosh(0.5); }
  protected sign(key: string, x: number, y: number, z: number, label: string, sub?: string, far = 130): Sight | null { const d = Math.hypot(this.me.x - x, this.me.z - z, (this.me.y - y) * 2); return d > 7 && d < far ? { key: `${this.site.id}/${key}`, pos: this.seat.global(x, y, z, V()), label, sub } : null; }
  protected person(x: number, y: number, z: number, fx: number, fz: number, seed: number, cloth: Rgb, o: Partial<Soul> = {}) { return this.add({ pos: V(x, y, z), face: V(fx, 0, fz).normalize(), seed, cloth, trim: BRASS, ...o, /* Everybody up here is dressed for it, whoever they are. */ cast: o.cast === undefined ? 6 + (seed & 1) : o.cast < 2 ? 7 - o.cast : o.cast }); }
  /** What E does by a person, for as long as they are on their feet. */
  protected by(key: string, s: Soul | null, label: string, fn: () => void, reach = 2.7): Act[] { if (!s || s.gone || s.hp <= 0 || Math.abs(s.pos.y - this.me.y) > 3 || Math.hypot(s.pos.x - this.me.x, s.pos.z - this.me.z) > reach + 1) return []; return [this.act(key, s.pos.x, s.pos.y + 0.9, s.pos.z, reach, label, fn)]; }
  /** A spot, if the feet are anywhere near it. */
  protected at(key: string, x: number, y: number, z: number, reach: number, label: string, fn: () => void, o: { hold?: number; off?: string | null } = {}): Act[] { const M = this.me; return Math.abs(M.y - y) < 3 && Math.hypot(M.x - x, M.z - z) < reach + 1 ? [this.act(key, x, y + 0.9, z, reach, label, fn, o)] : []; }
  /** His mark, for as long as the ward is his. */ protected emblem(x: number, y: number, z: number, r: number, a = 0) { const p = this.hang(r * 2, r * 2, 256, x, y, z, a, (g, W, H) => { g.fillStyle = '#1c0708'; g.fillRect(0, 0, W, H); mark(g, W / 2, H / 2, W * 0.44, '#1c0708', '#c79a3c'); }, 0.8); this.flags.push(p.mesh); return p; }
  protected boost(id: 'brisk') { const p = this.c.deals.p; kinSave(p).boosts[id] = p.clock + BOOSTS[id].secs; }
  protected wait(key: string, every: number): number { const p = this.c.deals.p, t = kinSave(p).last[`hts${key}`]; return t === undefined ? 0 : Math.max(0, t + every - p.clock); }
  protected stamp(key: string) { const p = this.c.deals.p; kinSave(p).last[`hts${key}`] = p.clock; }

  /** What stands by the way in: two of his banners while he has the ward; and, once he has lost it, washing, paper lamps and a board somebody has painted. */
  protected tides(x: number, z: number, w: number, line: string) {
    this.later(() => { const k = new Kit(), q = new Kit(); for (const s of [-1, 1]) { k.at(x + s * w, 0, z, () => { k.mat(BRASS).rod([0, 0, 0], [0, 13.4, 0], 0.13, 8); k.rod([-1.1, 12.6, 0], [1.1, 12.6, 0], 0.06, 6); k.mat([0.2, 0.02, 0.024], K.leaf).box(0, 3.4, 0, 2, 9.2, 0.05, 0.01); k.mat(BRASS).box(0, 3.3, 0, 2.06, 0.1, 0.08); k.ball(0, 13.5, 0, 0.24, 9); }); this.S.box({ x: x + s * w, z, r: 0, hx: 0.16, hz: 0.16, y0: 0, y1: 13 }); this.emblem(x + s * w, 10.6, z + 0.05, 0.8); }
      const at = (t: number, h: number): P3 => [x - w + 2 * w * t, h - 2.2 * (1 - (2 * t - 1) ** 2), z]; for (const s of [-1, 1]) q.mat(WOOD).rod([x + s * w, 0, z], [x + s * w, 8, z], 0.1, 6); for (const [h, n] of [[7.8, 15], [6.2, 11]] as const) for (let i = 0; i < n; i++) { q.mat(DARK).rod(at(i / n, h), at((i + 1) / n, h), 0.015, 3); const p = at((i + 0.5) / n, h); if (h > 7) { q.glow(([[1, 0.5, 0.2], [0.4, 0.9, 0.7], [1, 0.75, 0.3]] as Rgb[])[i % 3]!, 3).ball(p[0], p[1] - 0.24, p[2], 0.2, 8); } else { q.mat(([LINEN, [0.3, 0.14, 0.06], [0.08, 0.25, 0.3], [0.5, 0.4, 0.14]] as Rgb[])[i % 4]!, K.leaf).box(p[0], p[1] - 1.3, p[2], 1.1, 1.25, 0.04, 0.01); } } this.banner = this.mesh(k, undefined, this.many()); this.wash = this.mesh(q, undefined, this.many()); const b = this.hang(7, 1.3, 1024, x, 3.1, z + 0.1, 0, words(line, '#3a1a0c', '#d8c79a'), 0.9); this.loose.push(b.mesh, this.wash); this.freed = undefined; });
  }
  private banner: THREE.Mesh | null = null; private wash: THREE.Mesh | null = null; private loose: THREE.Object3D[] = []; private freed: boolean | undefined;

  // ---- What they are all built with

  /** A rail round a deck, of brass and nothing much, open where `gap` says. */
  protected ring(k: Kit, x: number, z: number, r: number, y: number, gap: (a: number) => boolean = () => false, lit = true) {
    const n = Math.max(12, Math.round(r * 1.7)), w = (TAU * r) / n; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; if (gap(a)) continue; const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, turn = -a + Math.PI / 2; k.at(px, y, pz, () => { k.mat(BRASS).box(0, 1.04, 0, w + 0.05, 0.06, 0.1, 0.02); for (let j = 1; j < 4; j++) k.rod([w * (j / 4 - 0.5), 0.1, 0], [w * (j / 4 - 0.5), 1.05, 0], 0.014, 4); k.mat(DARK).box(w / 2, 0, 0, 0.07, 1.04, 0.08, 0.01); if (lit) k.glow(LIT, 2.2).box(0, 0.03, -0.1, w, 0.04, 0.04); }, turn); this.S.box({ x: px, z: pz, r: turn, hx: w / 2 + 0.02, hz: 0.07, y0: y - 0.2, y1: y + 1.1 }); }
  }
  /** The same in a line. */
  protected rail(k: Kit, x0: number, z0: number, x1: number, z1: number, y: number) { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.9)), a = -Math.atan2(z1 - z0, x1 - x0); k.at((x0 + x1) / 2, y, (z0 + z1) / 2, () => { k.mat(BRASS).box(0, 1.04, 0, l, 0.06, 0.1, 0.02); for (let i = 0; i <= n; i++) k.mat(DARK).box(-l / 2 + (l * i) / n, 0, 0, 0.07, 1.04, 0.07, 0.01); k.mat(BRASS); for (let i = 0; i < n * 3; i++) k.rod([-l / 2 + (l * (i + 0.5)) / (n * 3), 0.1, 0], [-l / 2 + (l * (i + 0.5)) / (n * 3), 1.05, 0], 0.012, 4); k.glow(LIT, 2.2).box(0, 0.03, 0, l, 0.04, 0.04); }, a); this.S.box({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: a, hx: l / 2, hz: 0.07, y0: y - 0.2, y1: y + 1.1 }); }
  /** A bridge of glass between two points at any two heights: what holds it, its rails and its floor. */
  protected bridge(k: Kit, g: Glazing, a: P3, b: P3, hw: number) {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, n = Math.max(2, Math.round(l / 3)), at = (t: number, s: number, up: number): P3 => [a[0] + dx * t - uz * s, a[1] + (b[1] - a[1]) * t + up, a[2] + dz * t + ux * s];
    k.mat(BRASS); for (const s of [-hw, hw]) { k.bar(at(0, s, -0.16), at(1, s, -0.16), 0.16, 0.34); k.rod(at(0, s, 1.05), at(1, s, 1.05), 0.045, 6); k.glow(LIT, 2.4).bar(at(0, s * 0.97, 0.04), at(1, s * 0.97, 0.04), 0.03, 0.03); k.mat(BRASS); } for (let i = 0; i <= n; i++) { k.mat(DARK).bar(at(i / n, -hw, -0.2), at(i / n, hw, -0.2), 0.08, 0.16); for (const s of [-hw, hw]) k.mat(BRASS).rod(at(i / n, s, 0), at(i / n, s, 1.05), 0.03, 5); }
    // Held up from above, by a curve that looks as if it were doing nothing.
    const arch = (t: number) => 1.4 + 3.4 * (1 - (2 * t - 1) ** 2); for (const s of [-hw - 0.25, hw + 0.25]) for (let i = 0; i < 12; i++) k.mat([0.7, 0.68, 0.62]).rod(at(i / 12, s, arch(i / 12) - 0.6), at((i + 1) / 12, s, arch((i + 1) / 12) - 0.6), 0.09, 6);
    g.quad(at(0, -hw, 0), at(1, -hw, 0), at(1, hw, 0), at(0, hw, 0), 0.5, 0.5); for (const s of [-hw, hw]) g.quad(at(0, s, 0.05), at(1, s, 0.05), at(1, s, 1), at(0, s, 1), 0.6, 0.9);
    const r = -Math.atan2(uz, ux), m = 2; for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, c = at(t, 0, 0); this.S.slab({ x: c[0], z: c[2], r, hx: l / m / 2 + 0.25, hz: hw, y: c[1], sx: (b[1] - a[1]) / l }); for (const s of [-hw, hw]) { const q = at(t, s, 0), d = Math.abs(b[1] - a[1]) / m / 2; this.S.box({ x: q[0], z: q[2], r, hx: l / m / 2, hz: 0.08, y0: q[1] - d - 0.3, y1: q[1] + d + 1.1 }); } }
  }
  /** Tint, glow after dark. */ protected skin(g: Glazing, tint: Rgb = [0.55, 0.75, 0.75], glow: Rgb = [0.02, 0.014, 0.006], body = 0.1, bar = 1e6, order = 4) { if (g.empty) return null; const m = new THREE.Mesh(g.build(), glass(this.w, tint, glow, bar, body)); m.renderOrder = order; this.group.add(m); this.bin.push(m.geometry); return m; }
  /** A small table with a light on it, and its chairs. */
  protected table(k: Kit, x: number, y: number, z: number, o: { r?: number; cloth?: Rgb; seats?: number; turn?: number } = {}) {
    const r = o.r ?? 0.55, n = o.seats ?? 2; k.at(x, y, z, () => { k.mat(BRASS).lathe([[0.3, 0], [0.05, 0.06], [0.05, 0.7]], 10); k.mat(o.cloth ?? LINEN, K.leaf).lathe([[r + 0.05, 0.42], [r + 0.02, 0.72], [r, 0.755], [0, 0.76]], 18); k.glow(LIT, 6).lathe([[0.045, 0.77], [0.07, 0.85], [0.03, 0.95], [0, 0.96]], 8); for (let i = 0; i < n; i++) { const a = (o.turn ?? 0) + (i / n) * TAU; k.at(Math.cos(a) * (r + 0.42), 0, Math.sin(a) * (r + 0.42), () => { k.mat(RED, K.leaf).box(0, 0.38, 0, 0.5, 0.12, 0.5, 0.05); k.box(0, 0.5, -0.24, 0.5, 0.52, 0.08, 0.03); k.mat(DARK).box(0, 0, 0, 0.08, 0.38, 0.08); }, -a - Math.PI / 2); k.mat([0.5, 0.56, 0.58]).at(Math.cos(a) * r * 0.6, 0.77, Math.sin(a) * r * 0.6, () => k.lathe([[0.03, 0], [0.006, 0.01], [0.006, 0.08], [0.03, 0.11], [0.035, 0.17]], 7)); } });
    this.S.box({ x, z, r: 0, hx: r, hz: r, y0: y, y1: y + 0.76 }); this.lamps.push({ x, y: y + 1.05, z, c: LIT, p: 1.3, r: 5 });
  }
  /** The street is never quite level, and a stone floor is. */ protected up0(x: number, z: number) { return Math.max(0, this.ground(x, z)); }
  /** Something green in something expensive. */
  protected pot(k: Kit, x: number, y: number, z: number, s = 1, tall = true) { if (!y) y = this.up0(x, z); k.at(x, y, z, () => { k.mat(SHELL).lathe([[0.3 * s, 0], [0.42 * s, 0.1], [0.5 * s, 0.62 * s], [0.44 * s, 0.64 * s], [0, 0.56 * s]], 14); k.mat(GREEN, K.leaf, 2); if (tall) { k.rod([0, 0.5 * s, 0], [0, 1.3 * s, 0], 0.05, 5); k.ball(0, 1.7 * s, 0, 0.58 * s, 10); k.ball(0, 2.35 * s, 0, 0.34 * s, 9); } else for (let i = 0; i < 5; i++) k.ball(Math.cos(i * 2.4) * 0.24 * s, 0.72 * s + (i % 2) * 0.14, Math.sin(i * 2.4) * 0.24 * s, 0.26 * s, 7); }); this.S.box({ x, z, r: 0, hx: 0.42 * s, hz: 0.42 * s, y0: y, y1: y + 1.4 * s }); }
  /** A lift's doors in a wall that faces +z, turned by `a`. */
  protected doors(k: Kit, x: number, y: number, z: number, a = 0, w = 2.4, h = 2.9) { k.at(x, y, z, () => { k.mat(DARK).box(0, 0, 0, w + 0.7, h + 0.5, 0.2, 0.03); for (const s of [-1, 1]) { k.mat(BRASS).box((s * w) / 4, 0.06, 0.12, w / 2 - 0.06, h, 0.06, 0.015); for (let i = 0; i < 5; i++) k.mat([0.7, 0.5, 0.2]).box((s * w) / 4, 0.4 + i * 0.5, 0.16, w / 2 - 0.3, 0.05, 0.02); } k.glow(LIT, 2.4).box(0, h + 0.2, 0.13, w, 0.07, 0.05); }, a); this.lamps.push({ x: x + Math.sin(a) * 1.6, y: y + h, z: z + Math.cos(a) * 1.6, c: LIT, p: 3.4, r: 9, far: y < 5 }); }

  /** A lift with a house of its own, for a deck: its doors look the way `a` says. */
  protected kiosk(k: Kit, x: number, y: number, z: number, a: number) { k.at(x, y, z, () => { k.mat(SHELL).box(0, 0, -0.95, 4, 3.5, 1.7, 0.05); k.mat(BRASS).box(0, 3.5, -0.95, 4.3, 0.2, 2, 0.04); }, a); this.S.box({ x: x - Math.sin(a) * 0.95, z: z - Math.cos(a) * 0.95, r: a, hx: 2, hz: 0.85, y0: y, y1: y + 3.7, top: true }); this.doors(k, x, y, z, a); }

  // ---- Every frame

  tick(dt: number) {
    const u = this.sun.copy(this.stead.dir).applyQuaternion(this.body.quat).dot(this.body.sunDir); this.night = Math.max(0, Math.min(1, 0.5 - u * 4)); this.w.u.uTime.value = this.c.time % 3600; this.w.u.uNight.value = this.night; this.dim1.value = (this.u.uDim!.value as THREE.Color).r;
    if (this.flying !== this.his) { this.flying = this.his; for (const f of this.flags) f.visible = this.flying; } const fr = this.grip < 25 || !this.his; if (this.freed !== fr && this.banner) { this.freed = fr; this.banner.visible = !fr; for (const q of this.loose) q.visible = fr; for (const f of this.flags) f.visible = this.his; } if (this.far < 420) this.go(dt);
  }
  protected abstract go(dt: number): void;
}
export { V, K, Kit, Glazing };
export type { P3, Sight, Act, Soul, Ctx, PlotStead, PlanetBody };
