import { HUSH } from '../../hush';
import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import { boots, casing, himselfIn, mast, mule, plinth, pole, post, surround } from '../../../render/capital/insignia-hard';
import { MADE, Marks, type Mark } from '../../../render/capital/insignia-marks';
import { PIC, Pics, SHOW, type Pic } from '../../../render/capital/insignia-pics';
import { HUNG, Silk, WEAVE, type Cloth } from '../../../render/capital/insignia-silk';
import { Beams, Ghost } from '../../../render/capital/insignia-sky';
import { SlowWork, tangents } from '../../../render/life-mesh';
import type { PlanetBody } from '../../../render/planet';
import { Soup, streetMaterial } from '../../../render/streetkit';
import { WARDS, flavourOf, metropole, wardAt, type WardId } from '../../../universe/capital';
import { WAYS, fate, masts, regalia, worth, type Fate, type Fitting } from '../../../universe/capital/insignia/plan';
import type { Block, CityLayout } from '../../../universe/citylayout';
import type { CityLook } from '../../../universe/citylook';
import { streetPlan } from '../../../universe/streetplan';
import { inClear, plotted } from '../../../universe/transit';
import { Dial } from '../../../ui/dial';
import type { Act, Ctx, Layer } from '../../field';
import type { Target } from '../../munitions';
import { hourAt } from '../../steads/kit';
import type { WardKit } from '../kit';
import { onReign, reignOf, type Reign } from '../reign';
import { Voice } from './voice';
import { Wing } from './wing';
import { CLERK, DOWN, DRAWN, FELL, HORN, HUNG_UP, MUSIC, SWITCHED, THEIRS, WORSE } from './words';

/**
 * The Paramount's hand on the planet. Where things go is universe/capital/insignia/plan.ts and how they look is render/capital/insignia-*.ts;
 * this puts them out round the player, keeps each in the state its ward is in, lets one see it change, and lets one do it oneself.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), up = V(), q = new THREE.Quaternion();
/** What the player has done to a thing, and until when it stays done: seconds of play. */
type Done = 'c' | 'h' | 's0' | 's1' | 's2' | 's3' | 'x' | 't' | 'm' | 'p';
interface Bag { v: Record<string, [Done, number]>; /** Banners flown. */ f: number }
const LASTS: Record<Done, number> = { c: 1500, h: 1500, s0: 900, s1: 900, s2: 900, s3: 900, x: 700, t: 900, m: 1500, p: 2400 };
const freshBag = (): Bag => ({ v: {}, f: 0 });
/** Mended where it lies. */
export function mendBag(x: Bag): Bag { const v = typeof x.v === 'object' && x.v && !Array.isArray(x.v) ? x.v : {}; x.v = {}; for (const [k, d] of Object.entries(v).slice(-60)) if (Array.isArray(d) && typeof d[0] === 'string' && d[0] in LASTS && typeof d[1] === 'number' && Number.isFinite(d[1])) x.v[k] = [d[0], d[1]]; x.f = typeof x.f === 'number' && x.f >= 0 && x.f < 1e7 ? x.f : 0; return x; }
type Face = 'his' | 'own' | 'quilt' | 'blank' | null;
const faceOf = (f: Fate): Face => (f === 'up' || f === 'slack' ? 'his' : f === 'own' || f === 'quilt' || f === 'blank' ? f : null);
interface Item {
  f: Fitting; B: Patch; /** In the axes of the planet: itself, across it, out from it, and where one would have to stand to do something about it. */ p: V3; ex: V3; ez: V3; hand: V3 | null; m: THREE.Matrix4;
  want: Fate; cur: Fate; /** Seconds until it begins to change. */ wait: number; /** Cloth: what hangs there, how far it has come down, how fast, and by how many corners. */ face: Face; drop: number; v: number; slack: number; /** Cloth on the ground, for how long yet. */ rest: number;
  /** Screens, marks and lights: how it does, 0 to 1, and a clock. */ harm: number; on: number; t: number; /** Him: 0 upright to 1 down. */ tip: number; mesh?: THREE.Group; kind?: string; paint: [Rgb, Rgb]; neon: Rgb; draws?: Mark[]; /** Somebody has been at the poster, and it stays so when the horns are turned. */ drawn?: boolean;
}
interface Patch { key: string; o: Block; w: WardId | null; p: V3; items: Item[]; hard: THREE.Mesh | null; worn: string; look: CityLook }
const REACH = { least: 260, low: 380, medium: 620, high: 800 } as const;
const GAY: Rgb[] = [[0.02, 0.24, 0.26], [0.66, 0.34, 0.03], [0.12, 0.3, 0.08], [0.62, 0.55, 0.4], [0.24, 0.05, 0.3], [0.06, 0.22, 0.5], [0.66, 0.3, 0.32]];
const OWN_WEAVE = { own: WEAVE.own, quilt: WEAVE.quilt, blank: WEAVE.blank } as const;
const some = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!;

export class Insignia implements Layer {
  private L: CityLayout | null = null; private R: Reign; private patches = new Map<string, Patch | null>(); private near: Patch[] = []; private work = new SlowWork(); private busy = ''; private wait = 0; private stir = true; private anchor = V(1e12); private stop: () => void; private voice: Voice;
  private root = new THREE.Group(); private silk: Silk | null = null; private air: Silk | null = null; private tail: Silk | null = null; private marks: Marks | null = null; private pics: Pics | null = null; private ghost: Ghost | null = null; private beams: Beams | null = null; private mat: THREE.MeshStandardMaterial | null = null; private him = new Map<string, THREE.BufferGeometry>();
  private reach = 620; private dark = 0; private moving = new Set<Item>(); private seenDeeds = -1; private hour = -1; private told = 0; private lines: { t: number; f(): void }[] = []; private hushed = 0; private tunes: { I: Item; t: number } | null = null; private dial: Dial | null = null; private pin: { I: Item; t: number; hits: number; was: number } | null = null; private wing: Wing | null = null; private mule: { m: THREE.Mesh; t: number; from: V3; dir: V3; len: number; w: WardId | null; own: boolean } | null = null; private muleWait = 9; private gaze: Item | null = null;
  /** For scripts and the curious. */ cost = 0; worst = 0;
  constructor(readonly body: PlanetBody, private c: Ctx) { this.R = reignOf(c); this.ends = this.R.end; this.voice = new Voice(c.audio); this.stop = onReign((w) => this.turned(w)); this.root.matrixAutoUpdate = true; }
  get bag(): Bag { const x = this.c.bag<Bag>('prime-insignia', freshBag); if (!mended.has(x)) { mendBag(x); mended.add(x); } return x; }
  /** Everything there is of his about here, nearest block first. */ get items() { return this.near.flatMap((p) => p.items); }

  // ---- What there is to draw it with

  private open(L: CityLayout, c: Ctx) {
    const w = c.world, lean = w.quality === 'low' || w.least, n = (this.reach = w.least ? REACH.least : REACH[w.quality]), lit = this.body.lit, kit = c.city!.kit; this.L = L;
    this.mat = streetMaterial(lit, kit, c.city!.signs.tex, n * 0.5, n * 0.62); this.silk = new Silk(lit, kit, 220, n * 0.84, n, lean); this.marks = new Marks(lit, kit, 260, n * 0.84, n); this.pics = new Pics(lit, kit, 90, n * 0.84, n, lean); this.root.add(this.silk.group, this.marks.mesh, this.pics.mesh);
    if (!w.least) { this.ghost = new Ghost(lit); this.beams = new Beams(lit); this.body.group.add(this.ghost.mesh, this.beams.mesh); } this.air = new Silk(lit, kit, 1, 300, 400, lean); this.body.group.add(this.root); this.work.add(this.pics.make()); this.news();
  }
  private shut() {
    this.work.clear(); this.busy = ''; for (const p of this.patches.values()) if (p) this.drop(p); this.patches.clear(); this.near = []; this.moving.clear(); this.root.clear(); this.root.removeFromParent(); this.silk?.dispose(); this.air?.dispose(); this.tail?.dispose(); this.marks?.dispose(); this.pics?.dispose(); this.ghost?.dispose(); this.beams?.dispose(); this.mat?.dispose(); for (const g of this.him.values()) g.dispose(); this.him.clear(); this.mule?.m.geometry.dispose(); this.mule?.m.removeFromParent(); this.mule = null;
    this.silk = this.air = this.tail = null; this.marks = null; this.pics = null; this.ghost = null; this.beams = null; this.mat = null; this.L = null; this.anchor.set(1e12, 0, 0); this.dial?.dispose(); this.dial = null; this.pin = null; this.tunes = null; this.gaze = null;
  }
  private drop(p: Patch) { p.hard?.geometry.dispose(); p.hard?.removeFromParent(); for (const i of p.items) { i.mesh?.removeFromParent(); this.moving.delete(i); } }
  dispose() { if (this.wing && this.c.riding === this.wing) this.c.dismount(); this.stop(); this.shut(); this.voice.dispose(); }

  // ---- Planning: one block at a time, nearest first

  private *plan(key: string, face: number, cx: number, cy: number): Generator<void, void> {
    const L = this.L!, o = L.block(face, cx, cy); yield; const done = (p: Patch | null) => { if (this.L !== L) return; this.patches.set(key, p); this.busy = ''; this.wait = 0; };
    if (!o) return done(null); yield* plotted(L, o); if (this.L !== L) return;
    const w = wardAt(L, face, cx, cy), look = L.look(o), T = L.terrain!, g = [0, 0, 0, 0], d: [number, number, number] = [0, 0, 0]; for (let i = 0; i < 4; i++) { L.at(o, (i & 1 ? 0.5 : -0.5) * o.lu, (i & 2 ? 0.5 : -0.5) * o.lv, d); g[i] = T.height(d[0], d[1], d[2]) - o.ground; }
    const ground = (x: number, z: number) => { const s = x / o.lu + 0.5, t = z / o.lv + 0.5; return (g[0]! * (1 - s) + g[1]! * s) * (1 - t) + (g[2]! * (1 - s) + g[3]! * s) * t; }; yield;
    let sol: { x: number; z: number; r: number }[] | null = null; const solid = (x: number, z: number, r: number) => inClear(o.clear, x, z, r) || (sol ??= streetPlan(o, look, L.style).filter((f) => f.k !== 'sign' && f.t > 0.3 || f.k === 'tree').map((f) => ({ x: f.x, z: f.z, r: f.k === 'tree' ? 1.9 : Math.max(0.2, Math.max(f.hx, f.hz)) }))).some((s) => Math.hypot(x - s.x, z - s.z) < s.r + r);
    const way = WAYS[w ?? flavourOf(L, face, cx, cy) ?? 'else'], list = [...regalia(o, way, ground, solid), ...masts(o, way, ground, solid)]; yield; if (this.L !== L) return;
    const eu = V(...o.eu), ev = V(...o.ev), dir = V(...o.dir), P: Patch = { key, o, w, p: dir.clone().multiplyScalar(L.R + o.ground), items: [], hard: null, worn: '-', look };
    /* Nobody who has just got rid of red and black puts up red and black. */ const gay = [...look.cloth.filter((c) => !(c[0] > 2.5 * c[1] && c[0] > 2.5 * c[2]) && Math.max(...c) > 0.08), ...GAY.slice(hash32(w ? w.length * 7 + w.charCodeAt(0) : 1, 3) % 3)].slice(0, 5) as Rgb[]; for (const f of list) {
      const s = Math.sin(f.a), k = Math.cos(f.a), ex = eu.clone().multiplyScalar(k).addScaledVector(ev, s), ez = ev.clone().multiplyScalar(k).addScaledVector(eu, -s), p = P.p.clone().addScaledVector(eu, f.x).addScaledVector(ev, f.z).addScaledVector(dir, f.y), on = (x: number, z: number) => p.clone().addScaledVector(ex, x).addScaledVector(ez, z).addScaledVector(dir, f.base - f.y);
      const n = look.neon, c = gay, i = Math.floor(f.seed * c.length) % c.length, paint: [Rgb, Rgb] = [c[i]!, c[(i + 1 + (Math.floor(f.seed * 7919) % Math.max(1, c.length - 1))) % c.length]!];
      const hand = f.k === 'silk' ? (f.out !== undefined ? p.clone().addScaledVector(ex, f.w + 0.3).addScaledVector(ez, f.out + 1).addScaledVector(dir, ground(f.x - s * (f.out + 1) + k * (f.w + 0.3), f.z + k * (f.out + 1) + s * (f.w + 0.3)) - f.y) : on(f.w + 0.3, 0.9)) : f.k === 'screen' ? on(0, 0.5) : f.k === 'colossus' ? on(0, 6.4) : f.k === 'horn' ? p.clone().addScaledVector(dir, -f.y + ground(f.x, f.z)) : null; if (f.k === 'colossus' && hand) hand.addScaledVector(dir, -f.base);
      const I: Item = { f, B: P, p, ex, ez, hand, m: new THREE.Matrix4(), want: 'up', cur: 'up', wait: 0, face: null, drop: 0, v: 0, slack: 0, rest: 0, harm: 0, on: 1, t: f.seed * 9, tip: 0, paint, neon: n[Math.floor(f.seed * 97) % Math.max(1, n.length)] ?? [1, 0.3, 0.2] }; this.snap(I, this.due(I)); P.items.push(I);
    }
    if (this.anchor.x < 1e11) for (const i of P.items) this.place(i); yield; this.harden(P); done(P);
  }
  /** Posts, poles and frames of one block in one piece, as they are now. */
  private harden(P: Patch) {
    const worn = P.items.map((i) => (i.f.k === 'horn' ? (i.cur === 'tipped' ? 't' : 'u') : i.f.k === 'screen' ? (i.cur === 'up' ? 's' : 'o') : this.there(i) ? '1' : '0')).join(''); if (worn === P.worn || !this.mat) return; P.worn = worn; P.hard?.geometry.dispose(); P.hard?.removeFromParent(); P.hard = null; const { o } = P, g = new Soup(); g.block(0, 0, 0, o.eu, o.ev, o.dir);
    for (const i of P.items) { const f = i.f; if (!this.there(i)) continue; g.at(f.x, f.z, f.a, f.y); if (f.k === 'silk') { pole(g, f.w, f.base - f.y, f.hand === 'gilt' || f.hand === 'state'); if (f.free) mast(g, f.base - f.y); } else if (f.k === 'screen') casing(g, f.w, f.h, f.base - f.y, -1.05, i.cur !== 'up', f.free); else if (f.k === 'relief') surround(g, f.w, f.h); else if (f.k === 'horn') post(g, f.h, i.cur === 'tipped', f.hand === 'stencil' || f.hand === 'scrawl'); else if (f.k === 'colossus') plinth(g, 4); }
    const G = g.build(130); if (!G) return; const M = new THREE.Mesh(G, this.mat); M.position.copy(P.p); M.castShadow = M.receiveShadow = true; this.body.group.add(M); P.hard = M;
  }
  /** Some of it is only put up once he is in for good. */
  private there(i: Item) { return !i.f.more || this.R.end === 'straight' || (!!i.f.free && this.R.end === 'usurped'); }
  private place(i: Item) {
    const { f, m } = i, p = a.copy(i.p).sub(this.anchor), X = b.copy(i.ex).negate(); up.set(...i.B.o.dir);
    if (f.k === 'inlay' || f.k === 'lid') m.makeBasis(X, i.ez, up).setPosition(p.addScaledVector(up, 0.035)); else m.makeBasis(X, up, i.ez).setPosition(p); i.draws = undefined;
  }

  // ---- What state each thing is in

  private grip(P: Patch) { return P.w ? this.R.grip(P.w) : this.R.his ? 80 : 0; }
  private deed(i: Item) { const d = this.bag.v[i.f.id]; return d && d[1] > this.c.deals.p.clock ? d[0] : null; }
  private due(i: Item): Fate {
    const f = i.f, d = this.deed(i), g = this.grip(i.B), n = fate(f.k, f.rank, g, this.R.end, f.hand), loose = g < 25; if (!d) return n;
    switch (d) { case 'c': return n === 'own' || n === 'quilt' ? n : 'down'; case 'h': return loose ? n : 'up'; case 't': return 'tipped'; case 'm': return n === 'tipped' ? n : 'chalk'; case 'x': return 'down'; case 'p': return 'fallen'; default: return d === 's0' ? 'up' : 'theirs'; }
  }
  /** What a screen shows. */
  private channel(i: Item) { const d = this.deed(i); return d && d[0] === 's' ? +d[1]! : i.cur === 'theirs' ? (i.f.seed < 0.3 ? SHOW.takes : i.f.seed < 0.68 ? SHOW.real : SHOW.fish) : SHOW.his; }
  /** Straight to it, when nobody is looking. */
  private snap(i: Item, w: Fate) { i.want = i.cur = w; i.wait = 0; i.face = faceOf(w); i.drop = i.v = i.rest = 0; i.slack = w === 'slack' ? 1 : 0; i.harm = w === 'chalk' ? 0.55 + 0.4 * i.f.seed : w === 'flicker' ? 0.7 : 0; i.on = w === 'down' ? 0 : 1; i.tip = w === 'fallen' ? 1 : 0; this.moving.delete(i); this.stir = true; }
  /** Something has happened in a ward, or to the whole planet. */
  private ends: string | null = null;
  private turned(w: WardId | null) { this.news(); const over = this.ends !== this.R.end; this.ends = this.R.end; /* What is only there under one end of it goes up, or away, all at once. */ if (over) { for (const P of this.patches.values()) if (P?.items.some((i) => i.f.more)) { for (const i of P.items) if (i.f.more) this.snap(i, this.due(i)); this.harden(P); } this.stir = true; } for (const P of this.patches.values()) if (P && (!w || P.w === w)) for (const i of P.items) this.ask(i); this.wait = Math.min(this.wait, 0.1); }
  private ask(i: Item, now = false) {
    const w = this.due(i); if (w === i.want && !now) return; const d = i.p.distanceTo(this.c.near); i.want = w; if (d > 260 || !this.L) { this.snap(i, w); this.harden(i.B); return; } i.wait = now ? 0 : 0.4 + Math.random() * 8 + (i.face && i.f.k === 'silk' ? 0 : 2); this.moving.add(i);
  }
  private loud(i: Item, far = 190) { const d = (i.hand ?? i.p).distanceTo(this.c.near); return clamp(1 - d / far, 0, 1) ** 1.6; }

  /** One thing changing. False when it is done. */
  private step(i: Item, dt: number): boolean {
    if ((i.wait -= dt) > 0) return true; const f = i.f, k = this.loud(i), V = this.voice; i.t += dt; this.stir = true;
    if (f.k === 'silk') {
      const to = faceOf(i.want), low = f.y - f.base; i.cur = i.want; if (i.rest > 0) { i.rest -= dt; if (i.rest <= 0 || (to && i.rest < 34)) { i.rest = 0; i.face = to; i.drop = to ? low : 0; i.v = 0; if (to) V.rope(k * 0.6); } return true; }
      if (i.face !== to && i.face) { if (i.v === 0 && i.drop < 0.01) { V.rip(k); V.fall(k, Math.min(5, low / 8)); } i.v = Math.min(9.5, i.v + 7 * dt); i.drop += i.v * dt; if (i.drop >= low + f.h * 0.4) { i.rest = 40; V.flump(k); i.drop = low + f.h * 0.4; if (!this.wing) this.crowd(i.hand ?? i.p, DOWN, 0.5); } return true; }
      if (!i.face && to) { i.face = to; i.drop = low; V.rope(k * 0.6); } const s = to && i.want === 'slack' ? 1 : 0; if (s !== i.slack) { if (s && i.slack === 0) V.rip(k * 0.8); i.slack = s > i.slack ? Math.min(1, i.slack + dt * 1.5) : Math.max(0, i.slack - dt); }
      if (i.face && i.drop > 0) { i.drop = Math.max(0, i.drop - Math.min(9, 2 + i.drop) * dt); } return i.drop > 0 || i.slack !== s;
    }
    if (f.k === 'colossus') {
      if (i.want !== 'fallen') { if (i.tip > 0) this.snap(i, i.want); i.cur = i.want; this.pose(i); return false; } if (i.tip === 0) { V.groan(k); i.v = 0.02; } const was = i.tip; i.v += dt * (0.16 + i.tip * 1.5) * (i.tip < 0.06 ? 0.16 : 1); i.tip = Math.min(1, i.tip + i.v * dt); i.cur = 'fallen'; this.pose(i);
      if (was < 1 && i.tip >= 1) { V.clang(k); this.c.audio.boom(1.2, k); this.c.shake(k * 0.7); this.crowd(i.hand ?? i.p, FELL, 1); return false; } return true;
    }
    if (f.k === 'screen') { if (i.cur !== i.want) { if (i.harm === 0 || i.cur === 'flicker') { V.spark(k); i.t = 0; i.cur = i.want; } } i.harm = i.t < 1.3 ? 1 : i.want === 'flicker' ? 0.7 : Math.max(0, i.harm - dt); i.on = i.want === 'down' ? (i.t < 1 ? 1 : 0) : i.t > 0.9 && i.t < 1.5 ? 0 : 1; const more = i.t < 1.6 || (i.want !== 'flicker' && i.harm > 0); if (!more) { this.harden(i.B); } return more; }
    if (i.cur !== i.want) { i.cur = i.want; if (f.k === 'horn') { this.harden(i.B); if (i.want === 'tipped') V.clang(k * 0.2); } else if (i.want === 'down' || i.want === 'own') V.clang(k * 0.35); i.draws = undefined; } const h = i.want === 'chalk' ? 0.55 + 0.4 * f.seed : i.want === 'flicker' ? 0.7 : 0; i.harm = h > i.harm ? Math.min(h, i.harm + dt * 0.6) : h; return i.harm !== h;
  }

  // ---- Himself

  private body3(kind: string, H: number, scarf?: [Rgb, Rgb]) { const k = `${kind}${H}${scarf ? scarf.flat().map((n) => n.toFixed(2)).join() : ''}`; let g = this.him.get(k); if (!g) { const s = new Soup(); s.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]); const n = this.reach < 500 ? 9 : 14; if (kind === 'boots') boots(s, H, n); else himselfIn(s, H, { n, bent: kind === 'bent', scarf }); this.him.set(k, (g = s.build(H * 1.2)!)); } return g; }
  private pose(i: Item) {
    const f = i.f, s = f.h / 2.24, kind = i.cur === 'scarf' ? 'scarf' : this.grip(i.B) < 60 && this.R.end !== 'straight' ? 'bent' : 'plain'; if (!this.mat) return; if (!i.mesh) { i.mesh = new THREE.Group(); const B = new THREE.Mesh(this.body3('boots', f.h), this.mat), M = new THREE.Mesh(undefined, this.mat); for (const m of [B, M]) { m.castShadow = m.receiveShadow = true; i.mesh.add(m); } this.body.group.add(i.mesh); i.kind = ''; }
    const M = i.mesh.children[1] as THREE.Mesh; if (i.kind !== kind) { i.kind = kind; M.geometry = this.body3(kind, f.h, kind === 'scarf' ? i.paint : undefined); } up.set(...i.B.o.dir); i.mesh.position.copy(i.p).addScaledVector(up, 1.32); i.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(b.copy(i.ex).negate(), up, i.ez));
    // Over from the knees, off the edge of the block, and flat on the paving before it.
    const t = i.tip, e = t * t * (3 - 2 * t), knee = 0.58 * s, over = clamp((t - 0.45) / 0.55, 0, 1), fall = over * over, A = e * 1.66, low = -(f.base + 1.32) + 0.36 * s; M.rotation.set(A, 0, 0); const y = knee + (low - knee) * fall, z = (5.2 + 0.1 * s) * fall; M.position.set(0, y - knee * Math.cos(A), z - knee * Math.sin(A));
  }

  // ---- Putting it all out

  private lay(c: Ctx) {
    this.stir = false; const silk: { c: Cloth; d: number }[] = [], marks: Mark[] = [], pics: Pic[] = [], n = this.reach, shows = new Set<number>();
    for (const P of this.near) for (const i of P.items) {
      if (!this.there(i)) continue; const f = i.f, d = i.p.distanceTo(c.near); if (d > n) continue; const H = f.hand;
      switch (f.k) {
        case 'silk': { if (!i.face) break; const his = i.face === 'his', neon = his && H === 'neon'; silk.push({ d, c: { m: i.m, w: f.w, h: f.h, top: f.y - f.base, seed: f.seed, weave: i.face === 'his' ? WEAVE[H] : OWN_WEAVE[i.face], hung: HUNG.wall, drop: i.drop, slack: i.slack, wild: clamp((f.y - 20) / 60, 0, 0.7), one: i.paint[0], two: neon ? i.neon : i.paint[1] } }); break; }
        case 'seal': case 'finial': case 'inlay': case 'lid': {
          if (d > (f.k === 'lid' ? 60 : f.w < 2 ? 190 : n)) break; const own = i.cur === 'own', gone = i.cur === 'down', chalk = i.cur === 'chalk'; if (f.k === 'finial' && gone) break;
          const made = own ? MADE.drawn : gone ? MADE.gone : f.k === 'inlay' ? MADE.paving : f.k === 'lid' ? MADE.lid : H === 'gilt' ? MADE.gilt : H === 'neon' ? MADE.tubes : H === 'stencil' || H === 'scrawl' ? MADE.paint : MADE.bronze;
          if (!i.draws) { i.draws = [{ m: i.m, r: f.w, made, seed: f.seed, chalk: 0, ink: [0, 0, 0] }]; if (f.k === 'finial') i.draws.push({ ...i.draws[0]!, m: i.m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)) }); } for (const m of i.draws) { m.made = made; m.chalk = chalk || i.cur === 'flicker' ? i.harm : 0; m.ink = own ? (H === 'neon' ? i.neon : i.paint[1]) : H === 'neon' ? i.neon : H === 'scrawl' ? [0.2, 0.012, 0.012] : [0.26, 0.014, 0.012]; marks.push(m); } break; }
        case 'relief': pics.push({ m: i.m, w: f.w * 2, h: f.h, kind: PIC.stone, cell: f.seed < 0.5 ? 0 : 1, seed: f.seed, harm: i.harm, on: 1 }); break;
        case 'screen': { const ch = this.channel(i); if (i.on && d < 480) shows.add(ch); pics.push({ m: i.m, w: f.w * 2, h: f.h, kind: PIC.screen, cell: ch, seed: f.seed, harm: i.harm, on: i.on }); break; }
        case 'horn': { if (d > 95) break; const e = Math.floor(f.seed * 4), loose = this.grip(P) < 25, m = new THREE.Matrix4().copy(i.m).multiply(new THREE.Matrix4().makeTranslation(0, 1.78, 0.182)); pics.push({ m, w: 0.81, h: 1.09, kind: PIC.paper, cell: (i.cur === 'tipped' && loose) || this.R.end === 'usurped' ? 8 + e : i.cur === 'chalk' || i.drawn || this.deed(i) === 'm' ? 4 + e : e, seed: f.seed, harm: 0, on: 1 }); break; }
      }
    }
    silk.sort((x, y) => x.d - y.d); this.silk!.lay(silk.map((x) => x.c)); this.marks!.lay(marks); this.pics!.lay(pics); this.shows = [...shows];
  }
  private shows: number[] = [];
  /** What did not happen: whatever the player has done lately, denied. */
  private news() { const s = this.R.s, ks = Object.keys(s.deeds), n = ks.reduce((t, k) => t + s.deeds[k]!, 0); if (n === this.seenDeeds || !this.pics) return; this.seenDeeds = n; this.pics.news = ks.slice(-30).reverse().flatMap((k) => { const own = OWN[k.split('.')[1] ?? '']; if (own) return [own]; const w = WARDS[k.split('.')[0] as WardId] as (typeof WARDS)[WardId] | undefined, d = w?.deeds?.find((e) => e.key === k); return d && d.side === 'rising' ? [d.name] : []; }).filter((t, j, l) => l.indexOf(t) === j).slice(0, 6); }

  private look(c: Ctx, L: CityLayout) {
    const l = c.near.length(), R = L.R; if (this.anchor.distanceTo(c.near) > 320) { this.anchor.copy(c.near); this.root.position.copy(this.anchor); for (const P of this.patches.values()) if (P) for (const i of P.items) this.place(i); this.stir = true; }
    const u = a.copy(c.near).divideScalar(l).clone(), [e, f] = tangents(u), want = new Map<string, { face: number; cx: number; cy: number; d: number }>(), k = 88, n = Math.ceil(this.reach / k); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const d = Math.hypot(i, j) * k; if (d > this.reach + 60) continue; const p = b.copy(u).multiplyScalar(R).addScaledVector(e, i * k).addScaledVector(f, j * k).normalize(), q = L.toCell(p.x, p.y, p.z), key = `${q.face}:${q.cx}:${q.cy}`, w = want.get(key); if (!w || d < w.d) want.set(key, { face: q.face, cx: q.cx, cy: q.cy, d }); }
    const near: Patch[] = []; for (const [key, p] of this.patches) { if (!want.has(key)) { if (p && p.p.distanceTo(c.near) < this.reach * 1.25) { near.push(p); continue; } if (p) this.drop(p); this.patches.delete(key); this.stir = true; } else if (p) near.push(p); }
    near.sort((x, y) => x.p.distanceToSquared(c.near) - y.p.distanceToSquared(c.near)); if (near.length !== this.near.length) this.stir = true; this.near = near;
    if (!this.busy) { let best: { key: string; face: number; cx: number; cy: number; d: number } | null = null; for (const [key, w] of want) if (!this.patches.has(key) && (!best || w.d < best.d)) best = { key, ...w }; if (best) { this.busy = best.key; this.work.add(this.plan(best.key, best.face, best.cx, best.cy)); } }
    for (const P of near) { const d = P.p.distanceTo(c.near); if (P.hard) P.hard.visible = d < this.reach * 0.62 + 90; for (const i of P.items) { if (i.f.k === 'colossus') { if (!i.mesh) this.pose(i); i.mesh!.visible = d < this.reach * 0.62 + 90; } if (!this.moving.has(i) && this.bag.v[i.f.id] && !this.deed(i)) { delete this.bag.v[i.f.id]; this.ask(i); } } }
    this.ghostly(c);
  }
  /** The mark in the air over the nearest square that has one. */
  private ghostly(c: Ctx) { let g: Item | null = null, bd = 520; for (const P of this.near) for (const i of P.items) if (i.f.k === 'holo') { const d = i.p.distanceTo(c.near); if (d < bd) { bd = d; g = i; } } this.gaze = g; if (g && this.ghost) { const m = this.ghost.mesh; m.position.copy(g.p); m.scale.setScalar(g.f.w); m.userData.q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(g.ex.clone().negate(), V(...g.B.o.dir), g.ez)); } }

  update(dt: number, c: Ctx) {
    const t0 = performance.now(); this.c = c; const L = c.city?.body === this.body ? c.city.layout : null; if (!L || L.empty || (c.room && !this.L)) { if (this.L) this.shut(); return; } if (this.L && this.L !== L) this.shut();
    const l = c.near.length(), high = l - this.body.def.radius - Math.max(0, this.body.heightAt(a.copy(c.near).divideScalar(l))); if (high > (this.L ? 1500 : 1200)) { if (this.L) this.shut(); return; } if (!this.L) this.open(L, c);
    this.work.run(this.patches.size < 12 ? 2 : 0.9); if ((this.wait -= dt) < 0) { this.wait = this.busy ? 0.12 : 0.5; if (!this.busy || this.anchor.distanceTo(c.near) > 320) this.look(c, L); }
    u0.copy(c.near).divideScalar(l).applyQuaternion(this.body.quat); this.dark = clamp((0.1 - u0.dot(this.body.sunDir)) / 0.2, 0, 1); const now = c.time;
    for (const i of this.moving) if (!this.step(i, dt)) { this.moving.delete(i); i.v = 0; } if (this.stir) this.lay(c);
    this.pics!.play(now, this.shows, dt); this.mat!.visible = true;
    if (this.ghost) { const g = this.gaze, f = g?.cur; if (g && this.dark > 0.02 && f !== 'down') { const own = f === 'own', P = this.ghost.mesh; P.quaternion.copy(P.userData.q as THREE.Quaternion).multiply(q.setFromAxisAngle(Y, now * 0.12 + g.f.seed * 6)); const k = 0.55 / Math.max(0.5, c.world.pipe.exposure), face = !own && Math.floor(now / 24 + g.f.seed * 9) % 3 === 2, turn = Math.abs(((now / 24 + g.f.seed * 9) % 1) * 2 - 1); this.ghost.set(now, this.dark * k * clamp((1 - turn) * 12, 0, 1), own ? 2 + (Math.floor(g.f.seed * 4) % 4) : face ? 1 : 0, f === 'flicker' ? 0.8 : 0, own ? g.neon : [1, 0.16, 0.08], own ? [1, 0.85, 0.6] : [1, 0.62, 0.3]); } else this.ghost.mesh.visible = false; }
    this.sky(c, L, now); this.tow(c, dt); if (c.feet && !c.room) { this.post(c, dt); this.play(c, dt); } else if (this.pin) this.unpin();
    for (let k = this.lines.length - 1; k >= 0; k--) if ((this.lines[k]!.t -= dt) <= 0) { const q0 = this.lines.splice(k, 1)[0]!; q0.f(); } this.hushed -= dt; this.told -= dt;
    const ms = performance.now() - t0; this.cost += (ms - this.cost) * 0.02; this.worst = Math.max(this.worst * 0.995, ms);
  }
  /** Four searchlights on some nights, over the palace, for as long as he has one. */
  private sky(c: Ctx, L: CityLayout, now: number) {
    const B = this.beams; if (!B) return; const M = metropole(L), T = M?.plots.find((p) => p.def.id === 'throne'); if (!M || !T || !this.R.his || this.dark < 0.05) { B.mesh.visible = false; return; }
    if (!B.mesh.userData.at) { const p = V(...L.spot(M.face, T.cx + (T.cx - M.x0 > 32 ? -8 : 8), T.cy)).normalize(); B.mesh.userData.at = p; const [e] = tangents(p); B.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, p, e.clone().cross(p))); B.mesh.position.copy(p).multiplyScalar(L.R + B.high + L.terrain!.height(p.x, p.y, p.z)); }
    const night = Math.floor(c.deals.p.clock / 1400), on = this.R.end === 'straight' || hash32(night, 0x5ea) % 5 < 3, k = on && B.mesh.position.distanceTo(c.near) < 9000 ? (this.dark * 2) / Math.max(0.5, c.world.pipe.exposure) : 0; B.set(now, k * (this.R.grip('palace') < 60 && this.R.end !== 'straight' ? (Math.sin(now * 13) * Math.sin(now * 3.1) > -0.35 ? 0.8 : 0.1) : 1));
  }
  /** A drone with a banner behind it, up and down the streets about here. */
  private tow(c: Ctx, dt: number) {
    const T = this.mule; if (!T) { if ((this.muleWait -= dt) > 0 || c.world.least || this.busy || !this.near[0]) return; const P = this.near[0], O = P.o, his = this.grip(P) >= 25, w = WAYS[P.w ?? 'else']; if ((his && w.many < 0.2 && Math.random() < 0.7) || this.R.end === 'usurped') { this.muleWait = 60; return; }
      const s = Math.random() < 0.5 ? 1 : -1, side = Math.random() < 0.5, eu = V(...O.eu), ev = V(...O.ev), from = P.p.clone().addScaledVector(side ? eu : ev, -(side ? O.lu : O.lv) / 2 + 1).addScaledVector(side ? ev : eu, -s * 460), g = new Soup(); g.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]); mule(g); const m = new THREE.Mesh(g.build(3)!, this.mat!); m.castShadow = true;
      const i = P.items[0], own = !his, [one, two] = i?.paint ?? [P.look.cloth[0] ?? [0.4, 0.3, 0.1], P.look.cloth[1] ?? [0.7, 0.6, 0.4]]; this.tail ??= new Silk(this.body.lit, c.city!.kit, 1, this.reach * 0.7, this.reach * 0.8, this.reach < 500); this.tail.lay([{ m: new THREE.Matrix4().makeRotationY(Math.PI).setPosition(-2.2, 2.2, 0), w: 8.5, h: 4.4, top: 55, seed: Math.random(), weave: own ? WEAVE.quilt : WAYS[P.w ?? 'else'].hand === 'gilt' ? WEAVE.gilt : WEAVE.state, hung: HUNG.towed, drop: 0, slack: 0, wild: 1, one: one as Rgb, two: two as Rgb }]); m.add(this.tail.group); this.body.group.add(m); this.mule = { m, t: 0, from, dir: (side ? ev : eu).multiplyScalar(s), len: 920, w: P.w, own }; return; }
    T.t += dt * 9.5; if (T.t > T.len || T.m.position.distanceTo(c.near) > 900) { if (T.t > 12) { T.m.removeFromParent(); T.m.geometry.dispose(); this.mule = null; this.muleWait = 25 + Math.random() * 60; return; } } const p = a.copy(T.from).addScaledVector(T.dir, T.t).normalize(), h = T.from.length() + 47 + 2 * Math.sin(T.t * 0.05); T.m.position.copy(p).multiplyScalar(h); const x = b.copy(T.dir).addScaledVector(p, -T.dir.dot(p)).normalize(); T.m.quaternion.setFromRotationMatrix(m0.makeBasis(x, p, u0.crossVectors(x, p)));
  }

  // ---- Posts on the hour

  private horns(c: Ctx, far: number) { let best: Item | null = null, d = far; for (const P of this.near) for (const i of P.items) if (i.f.k === 'horn' && this.there(i)) { const e = i.hand!.distanceTo(c.near); if (e < d) { d = e; best = i; } } return best; }
  private post(c: Ctx, dt: number) {
    const h = Math.floor(hourAt(this.body, a.copy(c.near).normalize()) / 3); if (this.hour < 0) this.hour = h;
    if (h !== this.hour) { this.hour = h; /* Not while he is standing beside one. */ const i = this.told <= 0 && !HUSH.on() && !c.talk.isOpen && !this.pin ? this.horns(c, 75) : null; if (i) { this.told = 80; const k = this.loud(i, 130); if (i.cur === 'tipped') { const own = this.grip(i.B) < 25; if (own) { c.shout('Loudspeaker', some(THEIRS)); } this.tunes = { I: i, t: 45 }; } else if (this.R.his) { this.voice.hour(k, 26); const line = some(this.R.end === 'straight' ? [...WORSE, ...HORN] : HORN); this.lines.push({ t: 1.8, f: () => this.c.shout('Loudspeaker', line) }); } } }
    const T = this.tunes; if (T) { T.t -= dt; const k = this.loud(T.I, 95); this.voice.tune(k * Math.min(1, T.t) * 0.9, Math.floor(T.I.f.seed * 99)); if (T.t <= 0 || T.I.cur !== 'tipped') this.tunes = null; }
  }

  // ---- What one can do about it

  /** Those near enough say so. `loud` how much they liked it. */
  private crowd(at: V3, lines: readonly string[], loud: number) { let n = 0; for (const f of this.c.people?.folk ?? []) if (f.here && f.p.distanceTo(at) < 55) n++; if (!n || this.hushed > 0) return; this.hushed = 3.5; const k = loud * clamp(1 - at.distanceTo(this.c.near) / 140, 0, 1); if (loud > 0) this.lines.push({ t: 0.5, f: () => this.voice.cheer(k, Math.min(8, n)) }); const line = some(lines); this.lines.push({ t: 0.9, f: () => this.c.shout('Somebody in the street', line) }); }
  /** Done, and remembered: the deed, the ward, and whoever in uniform was looking. */
  private act(i: Item, what: Done, word: string, rising: boolean, full: number, why: string) {
    const B = this.bag, c = this.c, P = i.B, ids = Object.keys(B.v); if (ids.length > 55) delete B.v[ids[0]!]; delete B.v[i.f.id]; B.v[i.f.id] = [what, c.deals.p.clock + LASTS[what]]; c.keep(); const flies = this.R.flies(P.w), n = this.R.do(`${P.w ?? 'prime'}.${word}`);
    if (P.w && flies && !(rising && this.R.end)) this.R.sway(P.w, (rising ? -1 : 1) * worth(n, full), why); if (rising && this.R.his && flies) c.law.report('insult', i.hand ?? i.p); return n;
  }
  private cut(i: Item) {
    const c = this.c, his = i.face === 'his', f = i.f, H = i.hand!.clone(), top = i.p.clone().addScaledVector(i.ez, 1.2).addScaledVector(i.ex, f.w * 0.5), paint = { w: 2.7, h: 2.5, seed: f.seed, weave: i.face === 'his' ? WEAVE[f.hand] : OWN_WEAVE[i.face!], one: i.paint[0], two: his && f.hand === 'neon' ? i.neon : i.paint[1], wild: 1 };
    const W = new Wing(this.body, c, this.air!, paint, H, top, i.ez, this.voice, (flew) => { this.wing = null; if (flew > 2) { const B = this.bag; B.f++; c.keep(); } this.air!.group.removeFromParent(); }); if (!c.ride(W)) { c.say('You cannot let go of what you are doing', 'Put it down first, then take the rope', true); return; } this.wing = W; this.voice.rope(1);
    if (his) { this.act(i, 'c', 'silk', true, 7, 'One of his banners has been cut down in the street.'); this.hushed = 0; this.crowd(i.hand!, DOWN, 1); } else { const B = this.bag; B.v[f.id] = ['c', c.deals.p.clock + 45]; } i.want = 'down'; i.wait = 0; i.face ??= 'his'; i.v = 2; this.moving.add(i);
    // What is theirs is pulled up again behind one.
    if (!his) { i.rest = 41; i.face = null; i.v = 0; }
  }
  private hang(i: Item) { const c = this.c, slack = i.face === 'his' && i.rest <= 0, mine = this.bag.v[i.f.id]?.[0] === 'c', n = this.act(i, 'h', 'hang', false, 5, 'A banner hangs straight again, and people have seen who did it.'), pay = Math.max(6, (mine ? 18 : 44) - n * 3); c.deals.earn(pay); c.audio.coin(); c.say(slack ? 'Banner straightened' : 'Banner hung', `The Office of Hangings pays +${pay} cr`); if (i.rest > 0) i.rest = 0.01; this.ask(i, true); this.voice.rope(0.8); this.hushed = 0; this.crowd(i.hand!, this.grip(i.B) > 85 ? [...HUNG_UP, ...CLERK] : HUNG_UP, 0); }
  private tip(i: Item) { const c = this.c; this.act(i, 't', 'horn', true, 7, 'A loudspeaker on the street is playing dance music.'); this.ask(i, true); this.tunes = { I: i, t: 130 }; c.say('Loudspeakers tipped', 'They will pick up the dance station for a while'); this.hushed = 0; this.crowd(i.hand!, MUSIC, 0.7); }
  private draw(i: Item) { i.drawn = true; this.act(i, 'm', 'face', true, 4, 'Somebody has drawn on his portrait, and nobody has cleaned it off.'); this.c.audio.rap('soft', 1, 0.4); this.ask(i, true); this.snap(i, this.due(i)); this.hushed = 0; this.crowd(i.hand!, DRAWN, 0.35); }
  private pull(i: Item) { this.act(i, 'p', 'statue', true, 12, 'They have pulled his statue down.'); this.ask(i, true); const c = this.c; c.say('Stand clear', 'He is coming down'); this.hushed = 0; }

  /** The cabinet under a screen: three pins. */
  private unpin() { this.pin = null; this.dial?.hide(); }
  private play(c: Ctx, dt: number) {
    const p = this.pin; if (!p) return; p.t += dt; if (!c.free || c.near.distanceTo(p.I.hand!) > 3.6) { this.unpin(); return; }
    if (c.law.level > p.was) { this.unpin(); c.say('An officer has seen you', 'The cabinet has locked. Lose them, and come back when nobody is looking', true); return; } (this.dial ??= new Dial()).show({ name: 'Picture cabinet', sub: 'Press E while the mark is in the light', at: this.at(p), zone: this.zone(p), marks: 'y'.repeat(p.hits) + '.'.repeat(3 - p.hits) });
  }
  private at(p: { t: number; hits: number }) { const s = (p.t * (0.55 + p.hits * 0.16)) % 2; return s > 1 ? 2 - s : s; }
  private zone(p: { I: Item; hits: number }): [number, number] { const w = 0.24 - p.hits * 0.035, x = 0.1 + 0.66 * ((hash32(Math.floor(p.I.f.seed * 1e6), p.hits) % 97) / 97); return [x, x + w]; }
  private press() { const p = this.pin, c = this.c; if (!p) return; const x = this.at(p), [l, h] = this.zone(p); if (x > l && x < h) { p.hits++; c.audio.click(1); c.law.report('insult', p.I.hand!); if (p.hits === 3) { const I = p.I; this.unpin(); this.choose(I); } } else { p.hits = Math.max(0, p.hits - 1); c.audio.deny(); } }
  private choose(i: Item) {
    const c = this.c, now = this.channel(i), set = (n: number, line: string) => ({ n, line }), his = this.R.flies(i.B.w), go = (n: number) => () => { c.talk.close(); const was = this.bag.v[i.f.id]; if (n === 0) { if (was) { delete this.bag.v[i.f.id]; c.keep(); } } else if (his) this.act(i, `s${n}` as Done, 'channel', true, 9, 'A public screen has stopped showing him, and a crowd is watching it.'); else { this.bag.v[i.f.id] = [`s${n}` as Done, c.deals.p.clock + LASTS.s1]; c.keep(); } i.cur = 'flicker'; i.t = 0; i.harm = 1; i.want = this.due(i); i.wait = 0; this.voice.spark(0.8); this.moving.add(i); if (n) { this.hushed = 0; this.crowd(i.hand!, SWITCHED, 0.8); c.say('Picture changed', 'It stays on until somebody from the Ministry notices'); } };
    c.talk.open({ name: 'Picture cabinet', title: `${i.B.w ? WARDS[i.B.w].name : 'Street'} public screen`, line: 'Four reels are wired in, and a switch says which goes out.', options: [set(SHOW.takes, 'The takes he had cut'), set(SHOW.real, 'The real notices: rain, queues, bread, inspectors'), set(SHOW.fish, 'Fish'), set(SHOW.his, 'The Paramount’s own programme')].filter((o) => o.n !== now).map((o) => ({ label: o.line, pick: go(o.n) })).concat([{ label: 'Leave it as it is', pick: () => c.talk.close() }]) });
  }

  acts(feet: V3): Act[] {
    const out: Act[] = []; if (!this.L) return out; if (this.pin) { out.push({ key: 'ins:pin', pos: this.pin.I.hand!, reach: 3.4, first: true, label: 'Turn the pin', do: () => this.press() }); return out; }
    for (const P of this.near) { if (P.p.distanceToSquared(feet) > 150 * 150) continue; for (const i of P.items) {
      const f = i.f; if (f.k === 'colossus') this.haul(i, P, feet, out); if (!i.hand || (this.moving.has(i) && i.rest <= 0) || !this.there(i)) continue; const d = i.hand.distanceToSquared(feet); if (d > 260) continue; const k = `ins:${f.id}`, his = this.R.his && this.grip(P) >= 25;
      if (f.k === 'silk') {
        const hung = i.rest > 0 ? null : i.face; if (hung) out.push({ key: k, pos: i.hand, reach: 2.2, first: d < 1.7, label: hung === 'his' ? 'Cut the rope and hold on' : 'Take the rope up', do: () => this.cut(i) });
        if (his && (!hung || i.cur === 'slack')) out.push({ key: `${k}h`, pos: hung ? i.hand.clone().addScaledVector(i.ex, -2 * f.w - 0.6) : i.hand, reach: 2, hold: 2.2, label: hung ? 'Hang the banner straight' : 'Hang a new banner here', do: () => this.hang(i) });
      } else if (f.k === 'screen') out.push({ key: k, pos: i.hand, reach: 2, label: i.cur === 'down' ? 'Put the screen back on' : 'Open the picture cabinet', do: () => { if (!this.R.flies(P.w)) this.choose(i); else this.pin = { I: i, t: 0, hits: 0, was: this.c.law.level }; } });
      else if (f.k === 'horn') {
        const s = b.copy(feet).sub(i.hand).dot(i.ez); if (s > 0) { if (i.cur === 'up' && his && f.y < 99) out.push({ key: k, pos: i.hand.clone().addScaledVector(i.ez, 0.4), reach: 1.9, hold: 0.9, label: 'Draw on the poster', do: () => this.draw(i) }); } if (i.cur !== 'tipped') out.push({ key: `${k}t`, pos: i.hand.clone().addScaledVector(i.ez, -0.4), reach: 1.9, hold: 1.1, label: 'Tip the loudspeakers up', do: () => this.tip(i) }); else if (this.tunes?.I !== i) out.push({ key: `${k}p`, pos: i.hand, reach: 1.9, label: 'Find some music', do: () => { this.tunes = { I: i, t: 130 }; this.crowd(i.hand!, MUSIC, 0.4); } });
      }
    } } return out;
  }

  /** From anywhere round the block he stands on: the ropes are long, and there is often a pond. */
  private haul(i: Item, P: Patch, feet: V3, out: Act[]) { if (i.cur === 'fallen' || this.moving.has(i) || this.R.end === 'free') return; a.copy(i.p).sub(feet); up.set(...P.o.dir); a.addScaledVector(up, -a.dot(up)); const l = a.length(); if (l > 27 || l < 5) return; out.push({ key: `ins:${i.f.id}`, pos: feet.clone().addScaledVector(a, 3 / l), reach: 3.5, hold: 3.5, label: 'Rope him and pull', off: this.grip(P) >= 60 ? 'Nobody here will pull with you while the ward is his. Loosen his hold on it first' : null, do: () => this.pull(i) }); }

  // ---- Solid things

  collide(p: V3, r: number) {
    for (const P of this.near) { if (P.p.distanceToSquared(p) > 130 * 130) break; for (const i of P.items) {
      const f = i.f; if ((f.k === 'horn' || f.free && f.k === 'silk') && this.there(i)) { a.copy(p).sub(f.k === 'horn' ? i.hand! : i.p); up.set(...P.o.dir); const h = a.dot(up) + (f.k === 'horn' ? 0 : f.y - f.base); if (h > 5 || h < -2) continue; if (f.k !== 'horn') a.addScaledVector(up, f.y - f.base); a.addScaledVector(up, -h); const d = a.length(), m = r + 0.27; if (d < m && d > 1e-4) p.addScaledVector(a, (m - d) / d); }
      else if (f.k === 'screen' && f.free) { up.set(...P.o.dir); for (const e of [-1, 1]) { a.copy(p).sub(i.p).addScaledVector(i.ex, -e * f.w * 0.72).addScaledVector(i.ez, 0.45); const h = a.dot(up) + f.y - f.base; if (h > 6 || h < -2) continue; const x = a.dot(i.ex), z = a.dot(i.ez), dx = 0.8 + r - Math.abs(x), dz = 1 + r - Math.abs(z); if (dx > 0 && dz > 0) p.addScaledVector(dx < dz ? i.ex : i.ez, dx < dz ? (x < 0 ? -dx : dx) : z < 0 ? -dz : dz); } }
      else if (f.k === 'colossus' && i.tip >= 1) { const s = f.h / 2.24; a.copy(p).sub(i.hand!); up.set(...P.o.dir); if (a.dot(up) > 0.7 * s) continue; const z = a.dot(i.ez), x = a.dot(i.ex), z0 = -1, z1 = 1.66 * s, w = 0.4 * s + r; if (z > z0 - r && z < z1 + r && Math.abs(x) < w) { const dx = w - Math.abs(x), dz = z1 + r - z; if (dz < dx) p.addScaledVector(i.ez, dz); else p.addScaledVector(i.ex, x < 0 ? -dx : dx); } }
    } }
  }
  readonly quarry = { line: (from: V3, dir: V3, max: number) => { let best: { d: number; head: boolean; t: Target } | null = null; for (const P of this.near) { if (P.p.distanceTo(from) > 300) break; for (const i of P.items) { if (i.f.k !== 'screen' || i.cur === 'down') continue; const v = dir.dot(i.ez); if (v > -0.02) continue; const d = a.copy(i.p).sub(from).dot(i.ez) / v; if (d < 0 || d >= (best?.d ?? max)) continue; b.copy(from).addScaledVector(dir, d).sub(i.p); up.set(...P.o.dir); if (Math.abs(b.dot(i.ex)) < i.f.w && Math.abs(b.dot(up)) < i.f.h / 2) best = { d: Math.max(0, d - 0.1), head: false, t: this.target(i) }; } } return best; }, near: (at: V3, r: number, out: Target[]) => { for (const P of this.near) { if (P.p.distanceTo(at) > 200) break; for (const i of P.items) if (i.f.k === 'screen' && i.cur !== 'down' && i.p.distanceTo(at) < r + i.f.w) out.push(this.target(i)); } } };
  private target(i: Item): Target { const self = this; return { key: i, mid: i.p, r: i.f.w, get dead() { return i.cur === 'down'; }, blow() { if (i.cur === 'down') return; const his = self.R.flies(i.B.w); self.act(i, 'x', 'dark', true, his ? 5 : 0.1, 'A public screen has been shot out.'); self.voice.spark(self.loud(i)); i.want = 'down'; i.cur = 'flicker'; i.t = 0; i.wait = 0; self.moving.add(i); } } as Target; }
}
const mended = new WeakSet<object>(), u0 = V(), m0 = new THREE.Matrix4(), Y = V(0, 1, 0);
/** What the player's own work on his face is called in the news, which says it was not so. */
const OWN: Record<string, string> = { silk: 'A banner came down in the wind', channel: 'The wrong reel was shown', horn: 'Dance music was heard', face: 'Somebody drew a moustache', statue: 'A statue lay down', dark: 'A screen was resting' };
export default { layer: (body, c) => new Insignia(body, c) } satisfies WardKit;
