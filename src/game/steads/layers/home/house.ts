import * as THREE from 'three';
import { clamp, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { spend } from '../../../../core/spare';
import type { PlanetBody } from '../../../../render/planet';
import { Puff } from '../../../../render/crashfx';
import type { Glints } from '../../../../render/stationkit';
import { livery } from '../../../../render/stationkit';
import { YARD, bedAt, homeShell, raiseHome, styleOf, type Style } from '../../../../render/steads/home-house';
import { drawBed, drawCrop, drawPiece, tasteOf, type Taste } from '../../../../render/steads/home-pieces';
import { Beasts } from '../../../../render/steads/village-beasts';
import { Kit, Works, paletteOf, type Palette } from '../../../../render/steads/village-kit';
import { cultureOf, type Culture } from '../../../../universe/culture';
import { HEARTH, LARDER, ROOM, START, cropsOf, grown, priceFor, settle, specOf, type Crop, type Home, type Piece, type PieceId } from '../../../../universe/dwelling';
import { ITEMS } from '../../../../universe/items';
import type { Site } from '../../../../universe/sites';
import type { House } from '../../../../universe/village-plan';
import { wayOf } from '../../../../universe/village-plan';
import { OpenPlace, V } from '../../../places/open';
import { hourAt, type Act, type Ctx, type Stead } from '../../kit';
import type { HomeLayer } from './index';

type V3 = THREE.Vector3;
const inv = new THREE.Quaternion(), sunAt = V(), a = V(), b = V();
/** As much of a pack as belongs on a shelf: odd things first, and nothing anybody would weigh out. */
export const curios = (pack: Readonly<Record<string, number>>) => ITEMS.filter((i) => (pack[i.id] ?? 0) > 0 && i.kind !== 'ore').sort((p, q) => q.worth - p.worth).slice(0, 16).map((i) => i.id);

/** One house at the edge of somewhere, for sale until it is the player's and for good after that. */
export class HomePlace extends OpenPlace {
  readonly style: Style; readonly culture: Culture; readonly P: Palette; readonly h: House; readonly crops: Crop[]; readonly taste: Taste; protected W: Works; protected cloth: THREE.Material;
  private near1: THREE.Object3D[] = []; private deep1: THREE.Object3D[] = []; private lit1: THREE.Mesh | null = null; private things: THREE.Mesh | null = null; private green: THREE.Mesh | null = null; private pictures: THREE.Mesh[] = []; private greenAt = ''; private smoke = 0; private house: THREE.Object3D[] = []; beasts: Beasts | null = null; private look0 = V();
  /** In hand: what, where it would go, and why not. */ holding: { k: PieceId; was: Piece | null; p: Piece; why: string | null; ghost: THREE.Mesh } | null = null; moving = false; sun = 1; lit = false; built = false; private stir = 0; private wait = 0;
  constructor(readonly stead: Stead, dir: V3, h: number, turn: number, body: PlanetBody, c: Ctx, readonly L: HomeLayer) {
    const C = cultureOf(body.def), Lv = livery(null); super({ id: `home-${stead.id}`, kind: 'outpost', seed: hash32(stead.seed, 0x40e), name: `Your house by ${stead.name}`, hint: '', radius: 14, dir, h, turn, tier: 1, aloft: (stead as { aloft?: boolean }).aloft } as unknown as Site, body, c, Lv, { light: [1, 0.74, 0.45] as Rgb }); this.most = 6; this.culture = C;
    const d = body.def, r = new Rng(hash32(stead.seed, 0x40f)), way = wayOf(d.seed, stead.nth, d.type, stead.people, stead.seed), S = body.terrain!.surface(dir.x, dir.y, dir.z, h, 0.97, { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 } as never) as unknown as { r: number; g: number; b: number }, green: Rgb = [S.r, S.g, S.b];
    this.style = this.styled(styleOf(stead.kind, stead.kind === 'village' ? way : null, d.type, !!d.atmosphere)); this.P = paletteOf(stead.kind === 'village' ? way : stead.kind === 'harbour' ? 'canal' : d.type === 'desert' || d.type === 'molten' ? 'terraces' : 'turf', stead.people, C.colours, green, this.look.earth, r, d.type === 'exotic');
    if (stead.kind === 'outland' && this.style.roof === 'flat') this.P.walls = this.P.walls.map(() => this.look.earth.map((q) => Math.min(0.62, q * 1.15 + 0.1)) as Rgb); this.crops = cropsOf(d.seed);
    let top = -1e9; for (const x of [-ROOM.w, 0, ROOM.w]) for (const z of [-ROOM.d, 0, ROOM.d, ROOM.d + ROOM.porch]) top = Math.max(top, this.ground(x, z)); this.h = homeShell(top + 0.28, r.int(0, 9)); this.taste = tasteOf(this.P, C, curios(c.pack.all));
    const W = (this.W = new Works(this.S, this.ground, this.look, this.P, r, this.lamps, { air: !!d.atmosphere, type: d.type, green, night: false })); this.cloth = this.many(); const mine = this.mine1, lean = c.world.thrifty;
    for (const f of this.raise(W, C, { door: this.P.door[(mine?.door ?? 0) % this.P.door.length]!, vote: mine ? L.life.vote : undefined, sale: !mine })) this.later(f);
    for (const [k, list, sun] of [[W.far.k, this.house, true], [W.near.k, this.near1, !lean], [W.deep.k, this.deep1, false]] as const) { this.light(k); this.later(() => { const w = this.dim(k, 0, k === W.deep.k); this.later1(() => { list.push(this.mesh(this.whole(k, w), undefined, this.mat, sun)); }); }); }
    this.light(W.lit); this.later(() => { if (W.lit.nv) { this.lit1 = this.mesh(this.whole(W.lit), undefined, this.mat, false); this.lit1.visible = this.lit; } });
    this.later(() => { this.clear(W.plots); this.lights(); for (const q of W.slots.fire ?? []) this.fires.push({ x: q.x, y: q.y, z: q.z, size: 0.34, smoke: 0 }); });
    this.later(() => this.plant()); this.furnish(); this.later(() => { this.built = true; if (mine && d.atmosphere) { const q = YARD.pen, w = new Rng(hash32(d.seed, 0x3001)).pick([[0.5, 0.46, 0.38], [0.24, 0.14, 0.08], [0.36, 0.27, 0.16]] as Rgb[]); this.beasts = new Beasts(this.group, this.cloth, d.seed, w, this.P.door[0]!, this.ground, this.S, q, { x: 0, z: ROOM.d + 6, y: this.ground(0, ROOM.d + 6) }, { herd: 0, hens: lean ? 2 : 4 }); this.bin.push(this.beasts); } });
  }
  /** For homes of another sort: how it is built, and what the board says. */
  protected styled(s: Style): Style { return s; } protected raise(W: Works, C: Culture, o: Parameters<typeof raiseHome>[4]): (() => void)[] { return raiseHome(W, this.h, this.style, C, o); } get ad(): string | null { return null; } get what() { return `A house by ${this.stead.name}`; } get called() { return `Home, by ${this.stead.name}`; }
  /** It is theirs, and this is what is kept of it. */ get mine1(): Home | null { const q = this.L.life.home; return q?.s === this.stead.id ? q : null; }
  get hour() { return hourAt(this.body, this.site.dir); }
  get price() { return priceFor(this.stead.kind as 'village', this.L.regard(this.stead)); }
  private later1(f: () => void) { this.soon(f); }
  /** House metres to planet axes. Its floor is nought. */ spot(x: number, y: number, z: number, o = V()) { return this.seat.global(x, this.h.y + y, z, o); }
  private whole(k: Kit, w?: Float32Array) { const g = k.build(), q = w ?? new Float32Array(k.nv * 4); if (!w) for (let i = 3; i < q.length; i += 4) q[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(q, 4)); return g; }
  /** How much of the sky gets in where a thing stands. */
  private share(x: number, y: number, z: number) { const { w, d, h, porch } = ROOM, Y = y - this.h.y; if (Math.abs(x) < w - 0.1 && Math.abs(z) < d - 0.1 && Y > -0.05 && Y < h + 0.02) { const win = Math.max(0, 1 - Math.abs(Math.abs(x) - w * 0.56) / 1.6) * Math.max(0, (Math.abs(z) / d) ** 3); return 0.13 + 0.14 * Math.max(0, z / d) ** 2 + 0.12 * win; } if (Math.abs(x) < w + 0.3 && z > d - 0.1 && z < d + porch && Y > -0.1 && Y < h && this.style.porch !== 'bare') return 0.5 + 0.35 * ((z - d) / porch); return 1; }
  private dim(k: Kit, y = 0, inside = false) { const X = ROOM.w - 0.12, Z = ROOM.d - 0.12; const w = new Float32Array(k.nv * 4), P = k.pos; for (let i = 0; i < k.nv; i++) w[i * 4 + 3] = inside ? this.share(clamp(P[i * 3]!, -X, X), Math.min(P[i * 3 + 1]!, this.h.y + ROOM.h), clamp(P[i * 3 + 2]!, -Z, Z)) : this.share(P[i * 3]!, P[i * 3 + 1]! + y, P[i * 3 + 2]!); return w; }
  /** Lamplight, a few thousand corners at a time. */
  private light(k: Kit, y = 0) {
    this.later(() => { let i = 0; const all = this.lamps, some = () => { const to = Math.min(k.nv, i + 2600); k.bake((x, y0, z, nx, ny, nz, o) => { const Y = y0 + y, inside = Math.abs(x) < ROOM.w - 0.05 && Math.abs(z) < ROOM.d - 0.05 && Y < this.h.y + ROOM.h + 0.03; let R = 0.012, G = 0.011, B = 0.0102; for (const l of all) { const dx = l.x - x, dy = l.y - Y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; if (inside !== (Math.abs(l.x) < ROOM.w && Math.abs(l.z) < ROOM.d)) continue; const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15) * l.p * f * (inside ? f : 1)) / (1 + d2 * (inside ? 0.2 : 0.14)); R += l.c[0] * e; G += l.c[1] * e; B += l.c[2] * e; } o[0] = R; o[1] = G; o[2] = B; }, i, to); i = to; if (i < k.nv) this.soon(some); }; some(); });
  }

  // ---- What stands in it

  private seatY = 0;
  /** Draws all of it again: now and then, a few things at a time, and the old one stays until the new one is there. */
  furnish(quick = false) {
    const list = this.mine1?.f ?? [], k = new Kit(), T = this.taste; this.S.drop('f'); void this.seatY;
    for (const p of list) { const s = specOf(p.k); if (s.flat || s.wall) continue; this.S.box({ x: p.x, z: p.z, r: p.r, hx: s.hx, hz: s.hz, y0: this.h.y - 0.3, y1: this.h.y + (s.h ?? 1), top: (s.h ?? 1) < 0.6, id: 'f' }); }
    const fixed = this.lamps.length; void fixed; let i = 0; this.later(() => { T.frames.length = 0; T.lamps.length = 0; T.show = curios(this.c.pack.all); for (let j = this.lamps.length - 1; j >= 0; j--) if ((this.lamps[j] as { f?: 1 }).f) this.lamps.splice(j, 1); const some = () => { const end = performance.now() + 2.5; while (i < list.length && performance.now() < end) drawPiece(k, list[i]!, T, i++); if (i < list.length) this.soon(some); else for (const l of T.lamps) this.lamps.push({ x: l.x, y: this.h.y + l.y, z: l.z, c: this.P.lamp, p: l.p, r: l.r, far: false, f: 1 } as never); }; some(); });
    this.light(k, this.h.y); this.later(() => { const old = this.things; this.things = k.nv ? this.mesh(this.whole(k, this.dim(k, this.h.y)), undefined, this.cloth, !this.c.world.thrifty) : null; if (this.things) this.things.position.y = this.h.y; if (old) { old.removeFromParent(); old.geometry.dispose(); } for (const m of this.pictures) { m.removeFromParent(); m.geometry.dispose(); ((m.material as THREE.MeshStandardMaterial).map)?.dispose(); (m.material as THREE.Material).dispose(); } this.pictures = []; T.frames.forEach((f, n) => this.L.album.hang(n, (tex) => { if (this.gone) { tex.dispose(); return; } const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.56), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(f.x, this.h.y + f.y, f.z); m.rotation.y = f.r; this.group.add(m); this.pictures.push(m); })); }); void quick;
  }
  /** Something new in hand, or something that stands here already. */
  take(k: PieceId, was: Piece | null = null) { this.drop(); const g = new Kit(), T = { ...this.taste, frames: [], lamps: [] }; drawPiece(g, { k, x: 0, z: 0, r: 0 }, T, 1); g.bake((_x, _y, _z, _a, _b, _c, o) => { o[0] = 0.2; o[1] = 0.16; o[2] = 0.11; }); const ghost = this.mesh(this.whole(g), undefined, this.cloth, false); this.holding = { k, was, p: { k, x: 0, z: 0, r: 0 }, why: null, ghost }; if (was) this.furnish(true); }
  drop() { if (!this.holding) return; this.holding.ghost.removeFromParent(); this.holding = null; }
  private aim() {
    const q = this.holding!, w = this.c.walker; if (!w) return; this.seat.dirLocal(w.look, a); const eye = this.me.y - this.h.y + 1.6, flat = Math.hypot(a.x, a.z) || 1, t = a.y < -0.05 ? eye / -a.y : 9, reach = clamp(t * flat, 0.9, 4.2), x = this.me.x + (a.x / flat) * reach, z = this.me.z + (a.z / flat) * reach;
    const s = settle(q.k, x, z, this.me, this.mine1?.f ?? []); q.p = s.p; q.why = s.why; if (!q.why && !specOf(q.k).flat && !specOf(q.k).wall && Math.abs(s.p.x - this.me.x) < 0.3 && Math.abs(s.p.z - this.me.z) < 0.3) q.why = 'You are standing there'; q.ghost.position.set(s.p.x, this.h.y + 0.02, s.p.z); q.ghost.rotation.y = s.p.r; q.ghost.visible = !q.why || Math.sin(this.t * 12) > 0;
  }
  private put() { const q = this.holding!, H = this.mine1; if (!H || q.why) return; H.f.push(q.p); this.drop(); this.c.keep(); this.c.audio.rap('wood', 0.5, 0.8); this.furnish(true); }
  /** Back to whoever made it, for half of what it cost. */
  back() { const q = this.holding; if (!q) return; const s = specOf(q.k), n = Math.floor(s.cost / (q.was ? 2 : 1)); this.drop(); if (n) { this.c.deals.earn(n); this.c.audio.coin(); } this.c.say(`${s.name} sent back`, n ? `${n} credits` : ''); }

  // ---- The garden

  plant() {
    const H = this.mine1, day = this.body.def.day, clock = this.c.deals.p.clock, st = Array.from({ length: 6 }, (_, i) => { const q = H?.g[i] ?? null; return q ? Math.floor(grown(q, this.crops, clock, day) * 4) : -1; }), key = `${!!H}${st}${H?.g.map((q) => q?.[0])}`; if (key === this.greenAt) return; this.greenAt = key;
    const k = new Kit(); for (let i = 0; i < 6; i++) { const q = bedAt(i), y = this.ground(q.x, q.z); this.later(() => { k.at(q.x, y, q.z, () => { drawBed(k, this.P); const g = H?.g[i]; if (g) k.at(0, 0.2, 0, () => drawCrop(k, this.crops[g[0]] ?? this.crops[0]!, st[i]! / 4, this.P, hash32(this.site.seed, i))); }); }); }
    this.light(k); this.later(() => { const old = this.green; this.green = this.mesh(this.whole(k), undefined, this.cloth, !this.c.world.thrifty); if (old) { old.removeFromParent(); old.geometry.dispose(); } });
  }

  // ---- Every frame

  override update(dt: number, c: Ctx) { super.update(dt, c); }
  tick(dt: number) {
    const far = this.far; this.sun = sunAt.copy(this.body.sunDir).applyQuaternion(inv.copy(this.body.quat).invert()).dot(this.site.dir); this.lit = this.sun < 0.1;
    for (const m of this.near1) m.visible = far < 260; const inside = far < 34; for (const m of this.deep1) m.visible = inside; if (this.things) this.things.visible = far < 60; for (const m of this.pictures) m.visible = far < 20; if (this.green) this.green.visible = far < 130; if (this.lit1) this.lit1.visible = this.lit;
    for (const f of this.fires) f.size = inside && (this.lit || this.style.sealed || Math.hypot(this.me.x, this.me.z) < 8) ? 0.34 : 0;
    if (this.puffs && far < 260 && (this.smoke -= dt) < 0) { this.smoke = 0.5; const r = Math.random; for (const q of this.W.smoke) this.puffs.put(Puff.Smoke, q.x, q.y, q.z, 0.3 + r() * 0.2, 0.8 + r() * 0.4, (r() - 0.5) * 0.3, 0.32, 1); }
    if (this.holding) { if (far > 16 || !this.c.feet) { const q = this.holding; if (q.was) { this.mine1?.f.push(q.was); this.drop(); this.furnish(); } else this.back(); } else { this.aim(); if (this.c.free && this.c.input.pressed('Backspace')) { this.back(); } } }
    if (far > 20) this.moving = false; if ((this.wait -= dt) < 0) { this.wait = 4; if (this.built) this.plant(); }
    if (this.beasts && far < 120 && this.c.feet) { this.stir = clamp(this.stir + (this.look0.distanceTo(this.me) / Math.max(dt, 1e-3) > 3 ? dt : -dt), 0, 1); this.look0.copy(this.me); this.beasts.update(dt, this.t, this.me, this.stir, far < 90); }
  }
  protected override twinkle(g: Glints, k: number) { if (!this.lit) return; const on = clamp((0.1 - this.sun) * 8, 0, 1); for (const s of this.W.night) g.add(s.x, s.y, s.z, s.s, s.c[0] * k * on, s.c[1] * k * on, s.c[2] * k * on, 0); }
  get indoors() { return this.far < 9 && Math.abs(this.me.x) < ROOM.w && Math.abs(this.me.z) < ROOM.d && this.me.y > this.h.y - 0.6; }
  get homely() { return this.far < 12 && this.me.y > this.h.y - 0.8 && Math.abs(this.me.x) < ROOM.w + 0.2 && this.me.z < ROOM.d + ROOM.porch + 0.2 && this.me.z > -ROOM.d; }

  acts(_f: V3): Act[] {
    if (!this.built || this.far > 26 || !this.c.feet) return []; const out: Act[] = [], M = this.me, L = this.L, H = this.mine1, hy = this.h.y, near = (x: number, z: number, r: number) => Math.abs(x - M.x) < r && Math.abs(z - M.z) < r && Math.hypot(x - M.x, z - M.z) < r;
    if (this.holding) { const q = this.holding; return [this.act('put', M.x, M.y + 0.9, M.z, 5, `Put the ${specOf(q.k).name.toLowerCase()} here`, () => this.put(), { off: q.why })]; }
    const B = YARD.box, by = this.ground(B.x, B.z) + 1.1;
    if (!H) { if (near(B.x, B.z, 3.2)) out.push(this.act('buy', B.x, by, B.z, 3.6, 'Read the board', () => L.offer(this))); if (this.indoors && near(0, 0, 3)) out.push(this.act('buy2', 0, hy + 1, 0, 3, 'Think about living here', () => L.offer(this))); return out; }
    if (near(B.x, B.z, 1.9)) { const n = L.life.post.filter((p) => !p.read).length; out.push(this.act('post', B.x, by, B.z, 1.9, n ? `Open your letters (${n} new)` : 'Look in the letterbox', () => L.letters())); }
    H.g.forEach((g, i) => { const q = bedAt(i); if (!near(q.x, q.z, 1.75)) return; const y = this.ground(q.x, q.z) + 0.3; if (!g) { out.push(this.act(`bed${i}`, q.x, y, q.z, 1.9, 'Sow this bed', () => L.sow(this, i))); return; } const k = this.crops[g[0]] ?? this.crops[0]!, t = grown(g, this.crops, this.c.deals.p.clock, this.body.def.day); out.push(this.act(`bed${i}`, q.x, y, q.z, 1.9, t >= 1 ? `Pick the ${k.name}` : `${k.name[0]!.toUpperCase()}${k.name.slice(1)}`, () => L.reap(this, i), { hold: t >= 1 ? 0.5 : 0, off: t >= 1 ? null : `Ready in ${L.span((1 - t) * k.days * this.body.def.day)}` })); });
    if (!this.homely) return out;
    if (this.moving) { for (const p of H.f) { const s = specOf(p.k), r = Math.max(s.hx, s.hz) + 1; if (near(p.x, p.z, r)) out.push(this.act(`mv${p.x},${p.z}`, p.x, hy + (s.wall ? 1.3 : 0.5), p.z, r, `Move the ${s.name.toLowerCase()}`, () => { H.f.splice(H.f.indexOf(p), 1); this.take(p.k, p); })); } if (near(1.35, ROOM.d - 0.3, 1.5)) out.push(this.act('done', 1.35, hy + 1.3, ROOM.d - 0.3, 1.5, 'Leave things as they are', () => { this.moving = false; })); return out; }
    if (near(HEARTH.x, HEARTH.z + 0.5, 1.5)) out.push(this.act('cook', HEARTH.x, hy + 0.8, HEARTH.z, 1.9, 'Cook', () => L.cook(this))); if (near(LARDER.x, LARDER.z + 0.4, 1.25)) out.push(this.act('larder', LARDER.x, hy + 1, LARDER.z, 1.6, 'Look in the larder', () => L.larder(this)));
    if (near(1.35, ROOM.d - 0.3, 2.2)) out.push(this.act('furnish', 1.35, hy + 1.3, ROOM.d - 0.25, 2.7, 'Furnish the house', () => L.shop(this)));
    H.f.forEach((p, i) => { const s = specOf(p.k); if (!s.use) return; const arm = s.wall ? 1.4 : 1.15, r = Math.hypot(s.hx, s.hz) + arm, cs = Math.cos(p.r), sn = Math.sin(p.r), dx = M.x - p.x, dz = M.z - p.z, gap = Math.hypot(Math.max(0, Math.abs(dx * cs - dz * sn) - s.hx), Math.max(0, Math.abs(dx * sn + dz * cs) - s.hz)), up = s.wall ? 1.5 : 0.5; /* Measured from the feet, so what hangs high needs the longer arm. */ if (gap < arm) out.push(this.act(`u${i}`, p.x, hy + up, p.z, Math.hypot(r, up) + 0.05, s.act === 'Play' ? `Play ${s.use === 'music' ? `the ${this.culture.music}` : this.culture.game.name}` : s.act ?? s.name, () => L.use(this, p))); });
    if (this.beasts && !out.length) { const q = this.beasts.nearest(M.x, M.z, 1.5); if (q) out.push(this.act('pet', q.x, M.y + 0.3, q.z, 1.7, 'Say hello to them', () => { q.glad = 3; this.c.audio.beast('chitter', 0.35, 0.3); })); }
    return out;
  }
  /** Out of bed on the side there is room. */
  beside(p: Piece, far = 0.75): V3 { const s = specOf(p.k), c = Math.cos(p.r), n = Math.sin(p.r), list = ([[0, s.hz + far], [s.hx + far, 0], [-s.hx - far, 0], [0, -s.hz - far]] as const).map(([u, v]) => ({ x: p.x + c * u + n * v, z: p.z - n * u + c * v })); for (const q of list) { if (Math.abs(q.x) > ROOM.w - 0.45 || q.z < -ROOM.d + 0.45 || q.z > ROOM.d + ROOM.porch - 0.5 || (Math.abs(q.z - ROOM.d) < 0.5 && Math.abs(q.x) > 0.5)) continue; if (!this.S.shove(q.x, this.h.y + 0.1, q.z, 0.35)) return this.spot(q.x, 0.02, q.z); } return this.spot(0, 0.02, 0.6); }
  facing(p: Piece, o = V()) { return this.seat.dirGlobal(b.set(Math.sin(p.r), 0, Math.cos(p.r)), o); }
  spendOn(f: () => boolean) { spend(1, f); }
  override dispose() { this.drop(); for (const m of this.pictures) { m.geometry.dispose(); (m.material as THREE.MeshBasicMaterial).map?.dispose(); (m.material as THREE.Material).dispose(); } super.dispose(); }
}
export { START };
