import * as THREE from 'three';
import { clamp, damp, saturate } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { DelveDeck, type FloorKit } from '../../../render/steads/delvefloor';
import { FoeView } from '../../../render/steads/delvefoe';
import { Kind } from '../../../render/steads/delvekit';
import { WONDER } from '../../../render/steads/delveprops';
import type { Thing } from '../../../universe/delveplan';
import { ITEM } from '../../../universe/items';
import { properName } from '../../../universe/names';
import type { Solid } from '../../../universe/masonry';
import { YIELD } from '../../brood-host';
import type { Act, Ctx, Room, Sight } from '../../field';
import type { GuardSpawn } from '../../firefight';
import type { Quarry } from '../../munitions';
import { Skirmish } from '../../skirmish';
import { openMarket } from '../market';
import type { Stead } from '../kit';
import type { PlanetBody } from '../../../render/planet';
import { Bottom } from './boss';
import { Bugs } from './bug';
import { Foes } from './foes';
import { People, type One } from './people';
import { floorMark, hasRelic, type Mark } from './save';
import { TRAP, Traps } from './traps';
import { AIR, CAPTIVE, KEEPER, RIVALS, STORY } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V();
/** Whoever takes one from floor to floor. */
export interface Diver { readonly c: Ctx; readonly stead: Stead; readonly body: PlanetBody; readonly mark: Mark; go(n: number, how: 'down' | 'up' | 'fall' | 'again'): void; up(): void; won(): void }

/** One floor: everything on it that opens, shuts, bites, burns or talks. */
export class DelveRoom implements Room {
  readonly deck: DelveDeck; readonly lamp = { k: 0.085, wide: 0.8, decay: 0.9 }; readonly foes: Foes; readonly quarry: Quarry; readonly F; private view: FoeView; private traps: Traps; readonly bugs: Bugs | null = null; private war: Skirmish | null = null; private people: People | null = null; private bottom: Bottom | null = null;
  private in = false; private wired: object | null = null; private down = 0; private bits: [number, number, number]; private c: Ctx; private told = new Set<string>(); private safe = V(); private full: Map<number, number>; private cleared = new Set<number>();
  private lids: { t: Thing; k: number; open: boolean }[] = []; private doors: { k: number; open: boolean }[] = []; private lifts: { at: number; to: number; wait: number; was: number }[] = []; private gates = new Map<number, { k: number; solid: Solid | null; open: boolean }>(); private one = new Map<number, number>();
  /** Crypt lamps, by room: 1 lit to 0 out; and when each next goes. */ readonly lit: number[]; private gust: number[]; private sure = new Set<number>(); private pools: { s: Solid; room: number; y: number }[] = []; private low = 0; private drained = false;
  private shelf: { i: number; k: number; at: boolean; other: Solid; slide: number }[] = []; private shelfT = 5; private parcel = 0;
  constructor(readonly d: Diver, readonly kit: FloorKit, how: 'down' | 'up' | 'fall' | 'again') {
    const c = (this.c = d.c), F = (this.F = kit.plan), sort = F.delve.sort, at = how === 'up' && F.down ? step(F.down, 1.6) : how === 'fall' ? F.top : F.top; this.bits = floorMark(d.mark, F.n); this.deck = new DelveDeck(c.world, kit, `delve-${d.stead.id}-${F.n}`, `${d.stead.name}, floor ${F.n}`, at); this.safe.copy(this.deck.door.pos);
    const gone = (room: number) => !!(this.bits[1] & (1 << room)); this.full = new Map(); for (const f of F.foes) if (!gone(f.room)) this.full.set(f.room, (this.full.get(f.room) ?? 0) + 1); for (const R of F.rooms) if (gone(R.id)) this.cleared.add(R.id);
    this.lit = F.rooms.map(() => 1); const g = new Rng(hash32(F.delve.seed, F.n, 7)); this.gust = F.rooms.map((R) => (sort === 'crypt' && R.role !== 'landing' && R.role !== 'camp' && R.role !== 'shop' && R.role !== 'bottom' && R.role !== 'cache' && g.chance(0.45 + 0.5 * (F.n / F.delve.floors)) ? g.range(3, 8) : 1e9)); kit.u.uRoom.value.fill(1);
    this.view = new FoeView(c.world, sort, kit.look); this.deck.group.add(this.view.group); const k = 1 + 0.085 * (F.n - 1);
    this.foes = new Foes(c, this.deck, this.view, F.foes.map((f) => f), { k, calm: sort === 'crypt' ? (r) => this.lit[r]! > 0.5 : undefined, dead: () => this.count(), struck: (r) => { if (this.lit[r]! > 0.5) { this.gust[r] = 0; c.shout('A voice in the wall', 'Well, really.'); } } }, (i) => gone(F.foes[i]!.room));
    this.traps = new Traps(c, this.deck, this.foes, hasRelic(c, 'bank') ? 0.62 : 1);
    if (F.foes.some((f) => f.k === 'bug') || (F.last && sort === 'mine')) { Bugs.warm(); this.bugs = new Bugs(c, this.deck, F.foes, gone, (b, room) => { const r = new Rng(hash32(F.n, b.id.length, Math.round(b.age * 100))); for (const [id, p, lo, hi] of YIELD[b.kind].items) if (r.chance(p * 0.4)) c.pack.add(id, r.int(lo, hi)); if (r.chance(0.3)) this.foes.drop(b.rig.pos, 'heart', 15); if (r.chance(0.4)) this.foes.drop(b.rig.pos, 'coin', r.int(6, 14) + F.n * 2); void room; this.count(); this.bottom?.bug(b); }); }
    const crew = F.foes.filter((f) => f.k === 'crew' && !gone(f.room)); if (crew.length) this.war = new Skirmish(c, { room: this.deck, guards: crew.map((f): GuardSpawn => { const r = new Rng(f.seed); return { pos: V(f.x, f.y, f.z), face: V(Math.sin(f.r), 0, Math.cos(f.r)), room: f.room, rank: r.weighted([['hand', 4], ['guard', 4], ['heavy', F.n > 2 ? 1.4 : 0]] as const), beat: r.chance(0.4) ? 5 : undefined }; }), cover: this.deck.cover, nodes: this.deck.nodes, difficulty: 0.75 + F.n * 0.07, seed: this.deck.def.seed, onDown: (g) => { if (g.pos) this.foes.drop(g.pos.clone().setY(g.pos.y + 0.8), g.seed % 3 ? 'coin' : 'heart', g.seed % 3 ? 10 + F.n * 2 : 18); this.count(); } });
    this.things(); this.folk(); if (F.last && F.bottom) this.bottom = new Bottom(this, this.view);
    for (const R of F.rooms) if (R.shape === 'pool') { const s = F.stone.add({ x: R.x, z: R.z, hw: R.hx - 2.2, hd: R.hz - 2.2, y0: R.y - R.pit - 0.6, y1: R.y - 0.56 }); this.pools.push({ s, room: R.id, y: R.y }); } this.drained = !!(this.bits[2] & WET); this.low = this.drained ? 1 : 0; this.water();
    if (F.shelves.length) F.shelves.forEach((s, i) => { const other = F.stone.add({ x: s.to[0], z: s.to[1], r: s.r, hw: 1.5, hd: 0.34, y0: s.y, y1: s.y + 3.1 }); other.off = true; s.solid.off = false; this.shelf.push({ i, k: 0, at: false, other, slide: 0 }); }); if (F.belts.length) this.view.part('parcel', (W) => { const L = kit.look.paint; W.paint(L.wood); W.box(0, 0.3, 0, 0.34, 0.28, 0.34, 0.03); W.paint([Kind.Hazard, [0.55, 0.34, 0.02]]); W.box(0, 0.3, 0, 0.35, 0.05, 0.35, 0.01); }, 40);
    const q = this.foes.quarry, all: Quarry[] = [q, ...(this.bugs ? [this.bugs.brood.quarry] : []), ...(this.bottom ? [this.bottom.quarry] : [])]; this.quarry = { line: (f, d2, m) => { let best = null as ReturnType<Quarry['line']>; for (const l of all) best = l.line(f, d2, best ? best.d : m) ?? best; return best; }, near: (p, r, o) => { for (const l of all) l.near(p, r, o); }, noise: (p, l) => { for (const x of all) x.noise?.(p, l); } };
    // Something to throw.
    const L = c.touch.loose, r = new Rng(hash32(F.delve.seed, F.n, 0x1005e)), rows = F.rooms.filter((R) => (R.role === 'hall' || R.role === 'down' || R.role === 'bottom' || R.role === 'store') && !R.pit); for (const R of rows) for (let i = 0, m = R.role === 'bottom' ? 7 : 3; i < m; i++) { const x = R.x + r.range(-0.78, 0.78) * (R.hx - R.cut * 0.5), z = R.z + r.range(-0.78, 0.78) * (R.hz - R.cut * 0.5); if (F.stone.blocked(x, R.y + 0.7, z, 0.4) || Math.abs(F.stone.floor(x, R.y + 0.3, z) - R.y) > 0.1) continue; this.strew.push({ k: r.weighted([['keg', sort === 'crypt' || sort === 'library' ? 1.2 : 2.6], ['barrel', 2], ['crate', 1.5], [sort === 'crypt' ? 'bone' : 'rock', 1.6]] as const), p: V(x, R.y + 0.05, z), s: r.seed() }); } void L;
  }
  private strew: { k: string; p: V3; s: number }[] = [];
  get asleep() { return !this.foes.fighting && !this.bugs?.brood.hunting && !(this.war?.alarmed && !this.war.won); }
  key(w: string) { return this.bits[0] & (1 << w.length); }
  private opened(t: Thing) { return t.id < 31 && !!(this.bits[0] & (1 << t.id)); }
  private open(t: Thing) { if (t.id < 31) this.bits[0] |= 1 << t.id; this.c.keep(); }

  // ---- Setting it out

  private things() {
    const { F, kit } = this; for (const t of F.things) { if (t.k === 'chest' || t.k === 'hoard') { const open = this.opened(t); this.lids.push({ t, k: open ? 1 : 0, open }); const p = kit.lids[t.id]; if (p && open) p.mesh.rotation.x = -1.9; } if (t.k === 'captive') { const open = this.opened(t), P = F.props.find((p) => p.k === 'gate' && p.room === t.room), solid = P ? F.stone.solids.find((s) => Math.hypot(s.x - P.x, s.z - P.z) < 0.05 && s.hd < 0.2) ?? null : null; if (solid) solid.off = open; this.gates.set(t.id, { k: open ? 1 : 0, solid, open }); } }
    F.doors.forEach((d, i) => { const open = !!(this.bits[2] & (1 << i)); d.solid.off = open; if (open) kit.opened.add(d.way); this.doors.push({ k: open ? 1 : 0, open }); }); for (const l of F.lifts) { l.solid.y1 = l.lo; l.solid.y0 = l.lo - 0.3; this.lifts.push({ at: l.lo, to: l.lo, wait: 0, was: l.lo }); } kit.show(0);
  }
  private folk() {
    const { F, c, d } = this, list: One[] = [], r = new Rng(hash32(F.delve.seed, F.n, 0xf01)), look = (cast?: number) => ({ cast: cast ?? r.int(0, 4), scale: r.range(0.95, 1.06), cloth: [r.range(0.05, 0.4), r.range(0.05, 0.3), r.range(0.04, 0.25)] as [number, number, number], trim: [r.range(0.1, 0.5), r.range(0.1, 0.4), r.range(0.05, 0.3)] as [number, number, number], seed: r.seed() & 0xffffff });
    for (const t of F.things) { if (t.k === 'keeper') { this.one.set(t.id, list.length); list.push({ pos: V(t.x, t.y, t.z), r: t.r, look: look(), pose: 'work' }); } else if (t.k === 'captive' && !this.opened(t)) { this.one.set(t.id, list.length); list.push({ pos: V(t.x, t.y, t.z), r: t.r, look: look(), pose: 'tap' }); } else if (t.k === 'rivals' && !(t.n === 1 && d.mark.r >= 3)) { this.one.set(t.id, list.length); ROPE.forEach((q, i) => { const s = i * 2.1 + 0.5; list.push({ pos: V(t.x + Math.sin(s) * 1.4, t.y, t.z + Math.cos(s) * 1.4), r: t.n ? s : s + Math.PI, look: q.look, pose: 'stand' }); }); } }
    if (list.length) this.people = new People(c.world, this.deck.group, list, this.kit.look.dark);
  }
  private arrive(c: Ctx) {
    const { F, d, deck } = this, s = F.delve.sort; this.in = true; for (const q of this.strew) c.touch.loose.set(q.k as never, q.p, { owner: this, seed: q.s }); this.strew = []; deck.door.pos.set(F.out.x, F.out.y, F.out.z); if (F.n > d.mark.d) { d.mark.d = F.n; if (hasRelic(c, 'pumps')) c.armed.kit.heal(); c.keep(); } const first = F.n === 1 && !this.bits[1]; c.announce(`Floor ${F.n} of ${F.delve.floors}`, AIR[s][F.n / F.delve.floors > 0.5 ? 1 : 0], 4); if (first) c.found(d.stead as never, 'You have been down it');
    if (F.n / F.delve.floors > 0.5) c.audio.drone(33 - F.n, 0.5, 8);
  }
  /** A fight of its own is there as soon as one comes in, and another once the other lot join. */
  private wire(c: Ctx) {
    const f = c.armed.fight; if (!f || f === this.wired) return; const was = this.wired; this.wired = f; f.onFall = () => { this.down = 1.1; }; if (!f.guards.length && !was) { for (const a2 of c.party({ pos: c.feet!.clone(), face: this.deck.door.face.clone() })) f.addAlly(a2); } f.onAllyLine = (a2, t) => c.shout(a2.name, t); f.onAllyDown = (a2) => c.shout(a2.name, 'I am sitting this one out.');
    const M = this.d.mark; if (M.r === 3 && this.F.n >= this.F.delve.rivals[1]) this.rope(c.feet!); else { const t = this.F.things.find((q) => q.k === 'rivals' && q.n === 1); if (t && M.r < 3) { this.rope(V(t.x, t.y, t.z), 1.4); const k = this.one.get(t.id); if (k !== undefined) for (let i = 0; i < 3; i++) this.people!.all[k + i]!.off = true; } }
  }
  private rope(at: V3, r = 1) { const f = this.c.armed.fight; if (!f) return; ROPE.forEach((q, i) => { if (f.allies.some((o) => o.id === q.id)) return; const s = i * 2.1 + 0.5; f.addAlly({ id: q.id, name: q.name, seed: q.look.seed, arm: q.arm, look: q.look, skill: 0.5, pos: V(at.x + Math.sin(s) * r, at.y, at.z + Math.cos(s) * r), face: V(Math.sin(s), 0, Math.cos(s)) }); }); }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    const { deck, F, foes, kit } = this, feet = c.feet, R = deck.rays, s = F.delve.sort; R.begin(); kit.step(); if (feet && !this.in) this.arrive(c); if (!feet) { deck.air(c.time, deck.door.pos, dt); R.end(dt, c.time); return; }
    this.war?.update(); this.wire(c); const fight = c.armed.fight; if (this.bugs) this.bugs.update(dt, c, deck.toLocal(c.cam, a)); else if (fight) fight.beasts.length = 0;
    if (this.down > 0) { this.down -= dt; if (this.down <= 0) { R.end(dt, c.time); this.fell(); return; } } foes.update(dt); this.traps.update(dt); this.bottom?.update(dt); foes.draw(dt, c.time); this.bottom?.draw(); this.people?.update(dt, feet, deck.toLocal(c.cam, a)); this.moving(dt, feet); if (s === 'crypt') this.lamps(dt); deck.air(c.time, feet, dt); this.fires(c); this.view.end();
    // The long drops.
    const room = F.rooms[deck.room]!, ground = c.walker?.grounded ?? true; if (ground && feet.y > room.y - 1.4) this.safe.copy(feet); if (room.shape === 'gulf' && feet.y < room.y - 11) { if (!F.last) this.d.go(F.n + 1, 'fall'); else { foes.strike(null, 20, feet); c.walker!.pos.copy(this.safe); c.walker!.vel.set(0, 0, 0); } R.end(dt, c.time); return; }
    const t = this.traps.ahead(feet); if (t && !this.told.has(t.k)) { this.told.add(t.k); c.say(TRAP[t.k]); } const A = c.armed; if (!this.asleep && !this.told.has('drawn')) { this.told.add('drawn'); if (c.walker && !A.drawn && A.kit.owned.length) A.draw(true, c.walker); }
    for (const q of F.things) if (q.k === 'captive' && !this.opened(q) && !this.told.has('help') && Math.hypot(q.x - feet.x, q.z - feet.z) < 9) { this.told.add('help'); c.shout('Somebody', CAPTIVE[(q.n + F.delve.seed) % CAPTIVE.length]![0]); } else if (q.k === 'rivals' && q.n === 1 && this.d.mark.r < 3 && !this.told.has('rope') && Math.hypot(q.x - feet.x, q.z - feet.z) < 13) { this.told.add('rope'); c.shout(RIVALS.names[0]!, RIVALS.pinned); foes.wake(q.room); }
    R.end(dt, c.time);
  }
  private fires(c: Ctx) { const t = this.F.things.find((q) => q.k === 'fire'), L = this.deck.lights.sparks; L.length = 0; if (t) { const R = this.F.rooms[t.room]!; const k = 1 + 0.2 * Math.sin(c.time * 9) * Math.sin(c.time * 5.7); this.deck.rays.glow(R.x, R.y + 0.5, R.z, 0.9, [1, 0.42, 0.1], 0.7 * k); if (Math.random() < 0.35) this.deck.rays.mote(R.x + (Math.random() - 0.5) * 0.4, R.y + 0.4, R.z + (Math.random() - 0.5) * 0.4, 0, 1.5, 0, 0.7, 0.16, [1, 0.45, 0.1], 0.6); L.push({ x: R.x, y: R.y + 1, z: R.z, r: 9, c: [4 * k, 1.8 * k, 0.5 * k] }); } for (const b of this.foes.bolts) if (L.length < 5) L.push({ x: b.pos.x, y: b.pos.y, z: b.pos.z, r: 6, c: [b.rgb[0] * 3, b.rgb[1] * 3, b.rgb[2] * 3] }); this.bottom?.light(L); }
  private moving(dt: number, feet: V3) {
    const { F, kit, c, deck } = this, w = c.walker; for (const l of this.lids) if (l.open && l.k < 1) { l.k = Math.min(1, l.k + dt * 2.4); const p = kit.lids[l.t.id]; if (p) p.mesh.rotation.x = -1.9 * (1 - (1 - l.k) ** 2); }
    this.doors.forEach((d, i) => { if (d.open && d.k < 1) { d.k = Math.min(1, d.k + dt * 0.7); } const p = kit.doors[i]; if (p) { p.mesh.position.y = p.at.y - d.k * (F.doors[i]!.h + 0.05); p.mesh.visible = d.k < 1; } }); for (const [id, g] of this.gates) { if (g.open) g.k = Math.min(1, g.k + dt * 0.8); const p = kit.gates[id]; if (p) p.mesh.position.y = p.at.y + g.k * 2.3; }
    F.lifts.forEach((l, i) => { const S = this.lifts[i]!, on = Math.abs(feet.x - l.x) < l.half && Math.abs(feet.z - l.z) < l.half && Math.abs(feet.y - S.at) < 0.5; if (S.at === S.to) { S.wait = on ? S.wait + dt : 0; if (on && S.wait > 0.5 && S.was !== S.at) { S.to = S.at === l.lo ? l.hi : l.lo; c.audio.grind(0.8, 2); } if (!on) S.was = -99; } else { S.at += clamp(S.to - S.at, -dt * 2.2, dt * 2.2); if (Math.abs(S.to - S.at) < 1e-3) { S.at = S.to; S.was = S.at; S.wait = 0; c.audio.rap('metal', 0.7, 0.6); } } l.solid.y1 = S.at; l.solid.y0 = S.at - 0.25; if (on && w && Math.abs(w.pos.y - S.at) < 0.35 && w.vel.y <= 0.1) w.pos.y = S.at; const p = kit.lifts[i]; if (p) p.mesh.position.y = S.at; });
    F.belts.forEach((b) => { const s = Math.sin(b.r), q = Math.cos(b.r), dx = feet.x - b.x, dz = feet.z - b.z; if (w && Math.abs(dx * q - dz * s) < b.hw && Math.abs(dx * s + dz * q) < b.hl && Math.abs(feet.y - b.y) < 0.25) { w.pos.x += s * 1.7 * dt; w.pos.z += q * 1.7 * dt; } if (!kit.seen.has(b.room)) return; this.parcel += 0; const n = Math.floor(b.hl / 1.6); for (let i = 0; i < n; i++) { const v = (((c.time * 1.7 + (i / n) * b.hl * 2) % (b.hl * 2)) - b.hl) * 0.97; this.view.root(b.x + s * v, b.y - 0.02, b.z + q * v, b.r + (i % 3) * 0.13, 0.8 + (i % 4) * 0.09); this.view.put('parcel', 0, 0, 0, 0, 0, 0, 0, 0); } });
    if (this.drained && this.low < 1) { this.low = Math.min(1, this.low + dt / 6); this.water(); } for (const t of F.things) if (t.k === 'wheel') { const p = kit.wheels[t.id]; if (p) p.mesh.rotation.z = this.low * 9; }
    if (this.shelf.length) { this.shelfT -= dt; if (this.shelfT < 0) { this.shelfT = 4 + Math.random() * 5; const o = this.shelf.filter((q) => kit.seen.has(F.shelves[q.i]!.room) && q.slide === 0); const q = o[(Math.random() * o.length) | 0], to = q && (q.at ? F.shelves[q.i]! : { x: F.shelves[q.i]!.to[0], z: F.shelves[q.i]!.to[1] }); if (q && to && Math.hypot(feet.x - to.x, feet.z - to.z) > 2.2 && !this.foes.all.some((f) => f.state !== 'dead' && Math.hypot(f.pos.x - to.x, f.pos.z - to.z) < 1.5)) { q.slide = 1e-3; c.audio.grind(0.6 * this.foes.near(V(to.x, feet.y, to.z)), 1.6); } } for (const q of this.shelf) { const s = F.shelves[q.i]!; if (q.slide > 0) { q.slide = Math.min(1, q.slide + dt / 1.5); q.k = q.at ? 1 - q.slide : q.slide; if (q.slide > 0.5) { s.solid.off = !q.at; q.other.off = q.at; } if (q.slide >= 1) { q.at = !q.at; q.slide = 0; q.k = q.at ? 1 : 0; } } const p = kit.shelves[q.i], e = q.k * q.k * (3 - 2 * q.k); if (p) { p.mesh.position.x = s.x + (s.to[0] - s.x) * e; p.mesh.position.z = s.z + (s.to[1] - s.z) * e; } } } void deck;
  }
  private water() { for (const p of this.pools) { const R = this.F.rooms[p.room]!, k = this.low * this.low * (3 - 2 * this.low); p.s.y1 = p.y - 0.56 - k * (R.pit - 0.6); const m = this.kit.water[p.room]; if (m) { m.position.y = p.y - 0.2 - k * (R.pit - 0.15); m.visible = k < 0.995; } p.s.off = k > 0.99; } }
  /** The dead have beautiful manners until it gets dark. */
  private lamps(dt: number) {
    const { c, kit, F, deck } = this, U = kit.u.uRoom.value, room = deck.room; F.rooms.forEach((R) => { const i = R.id; if (i === room && this.lit[i] === 1 && !this.sure.has(i) && !(this.bits[1] & (1 << i)) && this.foes.alive(i)) { this.gust[i]! -= dt; if (this.gust[i]! <= 0) { this.lit[i] = 0.99; c.audio.whoosh(0.8); c.audio.groan(0.4); if (!this.told.has('dark')) { this.told.add('dark'); c.say('The lamps are going out', 'Light a candle stand to make peace again.'); } } } if (this.lit[i]! < 1 && this.lit[i]! > 0 && !this.sure.has(i)) { this.lit[i] = Math.max(0, this.lit[i]! - dt / 1.8); if (this.lit[i]! <= 0.5) this.foes.wake(i); } const want = this.lit[i]! >= 1 ? 1 : this.lit[i]! > 0 ? this.lit[i]! * (0.6 + 0.4 * Math.sin(c.time * 37 + i)) : 0.045; U[i] = U[i]! + (want - U[i]!) * damp(9, dt); });
  }
  private light(room: number) { const { c } = this; this.lit[room] = 1; this.gust[room] = hasRelic(c, 'crypt') ? 1e9 : 24 + this.F.n; if (this.gust[room]! > 1e8) this.sure.add(room); c.audio.chime(62, 0.9, 1.4); c.audio.whoosh(0.3); const t = this.F.things.find((q) => q.k === 'sconce' && q.room === room); if (t) this.deck.rays.sparks(20, t.x, t.y + 1.5, t.z, 1.5, [1, 0.6, 0.2]); if (!this.told.has('peace')) { this.told.add('peace'); c.shout('A voice in the wall', 'Oh, I do beg your pardon. Was that us?'); } }
  /** Whether a room has nobody left in it who minds. */
  private count() {
    const { F, c } = this; for (const [room] of this.full) { if (this.cleared.has(room)) continue; const own = this.foes.alive(room), crew = this.war?.fight?.guards.filter((g) => g.room === room && g.state !== 'down' && g.state !== 'surrender').length ?? 0, bugs = this.bugs?.brood.all.filter((b) => b.den === room && b.state !== 'dead').length ?? 0; if (own + crew + bugs) continue; if (this.war && !this.war.fight && F.foes.some((f) => f.k === 'crew' && f.room === room)) continue; this.cleared.add(room); this.bits[1] |= 1 << room; c.keep(); c.audio.chime(67, 0.8, 1.2); c.audio.chime(74, 0.6, 1.4); const q = F.things.find((t) => t.room === room && t.k === 'captive'); c.say('The room is clear', q ? 'Somebody is waiting behind the bars.' : this.cleared.size >= this.full.size ? 'That is everybody on this floor.' : ''); }
  }
  /** Not the end of anything: one is on one's feet again by the stairs. */
  private fell() {
    const { c, F, d } = this, K = c.armed.kit; if (hasRelic(c, 'library') && !(this.bits[2] & SAVED) && !F.last) { this.bits[2] |= SAVED; const at = this.safe.clone(); K.heal(); d.go(F.n, 'again'); const w = c.walker; if (w) w.pos.copy(at); c.say('You get up where you fell', 'The bookmark kept your place. It does this once on each floor.'); return; } const lost = Math.min(200, Math.round(c.deals.p.credits * 0.05)); K.heal(); if (lost) c.deals.earn(-lost); d.go(F.n, 'again'); c.say(`You fell on floor ${F.n}`, `You wake by its stairs, ${lost ? `${lost} credits lighter, and ` : ''}what you cleared is still clear.`);
  }

  // ---- What can be done

  acts(feet: V3): Act[] {
    const { F, c, d } = this, out: Act[] = [], near = (x: number, y: number, z: number, r = 4) => Math.hypot(x - feet.x, z - feet.z) < r && Math.abs(y - feet.y) < 2.4, n = F.n; if (this.down > 0) return out;
    if (F.down && near(F.down.x, F.down.y, F.down.z)) out.push({ key: 'down', pos: step(F.down, 0.9), reach: 2.1, label: `Go down to floor ${n + 1}`, do: () => { c.audio.close(0.5); d.go(n + 1, 'down'); } }); if (n > 1 && near(F.up.x, F.up.y, F.up.z)) out.push({ key: 'up', pos: step(F.up, 0.9), reach: 2, label: `Go up to floor ${n - 1}`, do: () => { c.audio.close(0.5); d.go(n - 1, 'up'); } });
    for (const t of F.things) {
      if (!near(t.x, t.y, t.z, 5)) continue; const pos = V(t.x, t.y, t.z), open = this.opened(t), put = (label: string, fn: () => void, o: Partial<Act> = {}) => out.push({ key: `${t.k}${t.id}`, pos, reach: 2, label, do: fn, ...o }), salt = hash32(F.delve.seed, n, t.id), lid = () => { const l = this.lids.find((q) => q.t === t)!; l.open = true; this.open(t); c.audio.lid(0.8, t.k === 'chest'); if (hasRelic(c, 'gaol')) this.foes.drop(pos.clone().setY(t.y + 0.8), 'coin', 12 + n * 4); }, site = { seed: salt, tier: (n / F.delve.floors > 0.7 ? 3 : n / F.delve.floors > 0.35 ? 2 : 1) as 1 | 2 | 3 };
      switch (t.k) {
        case 'chest': if (!open) put('Open the chest', () => { lid(); c.loot(site, n > 7 ? 'relic' : n > 3 ? 'locker' : 'crate', salt, 'Chest'); }); break;
        case 'hoard': if (!open) put('Open the strongbox', () => { lid(); c.loot(site, 'hoard', salt, 'Strongbox'); c.audio.discover(); }, { hold: 1 }); break;
        case 'note': put('Read it', () => { const S = STORY[F.delve.sort], q = S[(t.n + n) % S.length]!; if (!open) this.open(t); c.read(q.title, q.text); }); break;
        case 'body': put(open ? 'Read their notes' : 'Go through the pockets', () => { const S = STORY[F.delve.sort], q = S[(t.n + n) % S.length]!; if (!open) { this.open(t); c.loot(site, 'body', salt, 'Somebody who sat down'); } c.read(q.title, q.text); }, { hold: open ? 0 : 0.6 }); break;
        case 'wonder': { const list = WONDER[F.delve.sort], q = list[(n - 1) % list.length]!; put(q.act, () => { if (q.does === 'song' || q.shape === 'bell') { [45, 52, 57, 64].forEach((m, i) => c.audio.chime(m - (i ? 0 : 5), 1 - i * 0.18, 3, (i - 1.5) * 0.3)); } else c.audio.monolith(); if (!open) { this.open(t); const k = 1 + n * 0.3; if (q.does === 'heal') { c.armed.kit.heal(); c.say('Fully repaired'); } else if (q.does === 'coin') { const m = Math.round(70 * k); c.deals.earn(m); c.audio.coin(); c.say(`${m} credits`, 'They were under it.'); } else if (q.does === 'item') c.loot(site, 'relic', salt, q.name); else { let m = 0; F.doors.forEach((_, i) => { if (!this.doors[i]!.open) m++; }); this.marked = true; c.say('You know this floor now', m ? `Everything on it is marked, ${m === 1 ? 'and one hidden door' : `and ${m} hidden doors`}.` : 'Everything on it is marked.'); } } c.read(q.name, q.text); }, { reach: 2.3 }); break; }
        case 'lift': { const S = this.lifts[t.n]!, l = F.lifts[t.n]!; if (Math.abs(S.at - l.lo) > 0.2 && S.to !== l.lo) put('Call the lift', () => { S.to = l.lo; c.audio.grind(0.8, 2); }); break; }
        case 'wheel': if (!this.drained) put('Open the drain', () => { this.drained = true; this.bits[2] |= WET; c.keep(); c.audio.grind(1, 3); c.audio.spout(0.8, 1); c.say('The water is going down', 'The pools on this floor can be crossed on foot.'); for (const p of this.pools) { const R = F.rooms[p.room]!; for (let i = 0; i < 4; i++) this.foes.drop(V(R.x + (i - 1.5) * 1.4, R.y - R.pit + 0.6, R.z + (i % 2) * 1.5), 'coin', 14 + n * 4); } }, { hold: 1.4 }); break;
        case 'sconce': if (this.lit[t.room]! < 1) put('Light the candles', () => this.light(t.room), { hold: 0.7, reach: 2.3 }); break;
        case 'fire': put('Rest by the fire', () => { c.armed.kit.heal(); this.bits[2] |= REST; c.keep(); c.audio.purr(); c.rest(900); c.say('You rest until you are whole again', 'If you climb out now, you can come straight back to this fire.'); }, { hold: 1, off: this.asleep ? null : 'You cannot rest with something after you', reach: 2.6 }); break;
        case 'captive': if (!open) put('Lift the gate', () => { this.open(t); const g = this.gates.get(t.id)!, k = this.one.get(t.id), q = CAPTIVE[(t.n + F.delve.seed) % CAPTIVE.length]!, r = new Rng(salt); g.open = true; if (g.solid) g.solid.off = true; d.mark.c |= 1 << t.n; c.keep(); c.audio.grind(0.9, 1.2); if (k !== undefined) this.people!.all[k]!.pose = 'stand'; const pay = 120 + 40 * n; c.talk.open({ name: properName(r), title: 'Was a prisoner', line: q[1], options: [{ label: 'Go well. Keep to the lit side', note: `They press ${pay} credits on you`, pick: () => { c.deals.earn(pay); c.audio.coin(); c.talk.close(); } }] }); }, { hold: 1.3, reach: 2.9, off: this.cleared.has(t.room) || !this.full.has(t.room) ? null : 'Deal with the guards first' }); break;
        case 'keeper': put('Talk to the shopkeeper', () => this.shop(t), { reach: 3.4 }); break;
        case 'rivals': this.ropes(t, put); break;
        default: break;
      }
    }
    F.doors.forEach((q, i) => { if (!this.doors[i]!.open && near(q.x, q.y, q.z, 3.4)) out.push({ key: `hid${i}`, pos: V(q.x, q.y, q.z), reach: 1.9, label: 'Push the loose wall', hold: 0.6, do: () => { this.doors[i]!.open = true; q.solid.off = true; this.kit.opened.add(q.way); this.kit.show(this.deck.room); this.bits[2] |= 1 << i; c.keep(); c.audio.grind(1, 1.6); c.audio.discover(); this.deck.rays.puff(14, q.x, q.y + 0.3, q.z, 1, [0.3, 0.27, 0.23], { a: 0.4, size: 0.6 }); } }); });
    if (hasRelic(c, 'hulk') && this.asleep && !out.length) out.push({ key: 'whistle', pos: feet.clone(), reach: 1, label: 'Blow the whistle to climb out', hold: 2.2, do: () => { c.audio.whistle(); d.up(); } });
    if (this.bottom) out.push(...this.bottom.acts(feet)); return out;
  }
  private marked = false;
  private shop(t: Thing) {
    const { c, F } = this, q = new Rng(hash32(F.delve.seed, F.n, t.id)), name = properName(q), D = c.deals, k = (hasRelic(c, 'works') ? 0.67 : 1) * (1 + F.n * 0.03), open = (line: string) => c.talk.open({ name, title: 'Shopkeeper', line, options: [...([['patch', 60], ['charge', 80], ['bomb', 125], ['fuelcan', 45]] as [string, number][]).filter(([id]) => ITEM[id]).map(([id, p]) => { const cost = Math.round((p * k) / 5) * 5; return { label: ITEM[id]!.name, note: `${cost} credits. You have ${c.pack.count(id)}`, off: D.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { D.earn(-cost); c.pack.add(id, 1); c.audio.coin(); open('Mind how you go with that.'); } }; }), { label: 'Repair me', note: `${Math.round(40 * k)} credits`, off: D.p.credits < 40 * k ? 'You cannot afford it' : c.armed.kit.hull >= 100 ? 'Nothing needs repair' : undefined, pick: () => { D.earn(-Math.round(40 * k)); c.armed.kit.heal(); c.audio.confirm(); open('There. Good as old.'); } }, { label: 'Buy and sell goods', pick: () => { c.talk.close(); openMarket(c, this.d.stead, this.d.body); } }, { label: 'What is further down?', pick: () => open(F.n + 1 >= F.delve.floors ? 'The bottom. I have never been. I have had customers who were going.' : `${F.delve.floors - F.n} more floors. They get bigger, and then they get stranger. The fire is on ${F.delve.camp}, if you can get so far.`) }, { label: 'I should go', pick: () => c.talk.close() }] }); open(q.pick(KEEPER[F.delve.sort]));
  }
  private ropes(t: Thing, put: (l: string, f: () => void, o?: Partial<Act>) => void) {
    const { c, d, F } = this, M = d.mark, say = (line: string, options: { label: string; note?: string; off?: string; pick(): void }[]) => c.talk.open({ name: RIVALS.names[0]!, title: RIVALS.title, line, options });
    if (t.n === 0) { if (M.r >= 3) return; put('Talk to the other party', () => { const r = new Rng(F.delve.seed); if (M.r === 0) M.r = 1; c.keep(); say(r.pick(RIVALS.meet), [...(M.r === 1 ? [{ label: 'Care to bet on it?', note: '300 credits says you get to the bottom first', pick: () => say(RIVALS.bet, [{ label: 'You are on', pick: () => { M.r = 2; c.keep(); c.audio.confirm(); c.talk.close(); } }, { label: 'I only came to look', pick: () => c.talk.close() }]) }] : []), { label: 'Seen anything worth knowing?', pick: () => { this.marked = true; say(F.doors.length ? 'One wall on this floor rings hollow. We put a cross by it on the map. Here, look on ours. Call it a handicap.' : 'The stairs are that way. We always say so. It saves having to talk about the rest.', [{ label: 'Kind of you', pick: () => c.talk.close() }]); } }, { label: 'See you at the bottom', pick: () => c.talk.close() }]); }, { reach: 3.2 }); return; }
    if (M.r >= 3) return; const clear = this.cleared.has(t.room) || !this.full.has(t.room); put('Talk to the rope company', () => say(RIVALS.saved, [{ label: 'Come down with me', note: 'Three more guns, to the bottom', pick: () => { M.r = 3; c.keep(); this.open(t); say(RIVALS.with, [{ label: 'Down we go', pick: () => c.talk.close() }]); } }, { label: 'Go up and keep the fire', note: 'They leave you what they had found', pick: () => { M.r = 4; c.keep(); this.open(t); const f = c.armed.fight; if (f) for (let i = f.allies.length - 1; i >= 0; i--) if (f.allies[i]!.id.startsWith('rope')) { f.allies.splice(i, 1); (f as never as { pals: unknown[] }).pals.splice(i, 1); } c.loot({ seed: F.delve.seed, tier: 3 }, 'relic', 77, 'The Company’s takings'); say(RIVALS.home, [{ label: 'Save me a seat', pick: () => c.talk.close() }]); } }]), { reach: 3.6, off: clear ? null : 'Help them first' });
  }
  sights(feet: V3): Sight[] {
    const { F, c } = this, out: Sight[] = [], eye = V(feet.x, feet.y + 1.5, feet.z), sees = (x: number, y: number, z: number) => this.deck.sight(eye, V(x, y, z)), all = this.marked; const D = F.down; if (D) { const p = step(D, 0.4), far = Math.hypot(p.x - feet.x, p.z - feet.z), known = this.told.has('way') || all; if (!known && far < 20 && sees(p.x, p.y + 2, p.z)) this.told.add('way'); if (known && far > 4) out.push({ key: 'down', pos: V(p.x, p.y + 2.6, p.z), label: 'Stairs down', sub: `${Math.round(far)} m`, edge: true }); }
    const up = Math.hypot(F.out.x - feet.x, F.out.z - feet.z); if (up > 9) out.push({ key: 'wayout', pos: V(F.out.x, F.out.y + 2.4, F.out.z), label: 'Way out', sub: `${Math.round(up)} m`, edge: true }); if (all || hasRelic(c, 'hold')) F.doors.forEach((q, i) => { if (!this.doors[i]!.open) out.push({ key: `hid${i}`, pos: V(q.x, q.y + 1.6, q.z), label: 'Hidden door', job: true }); });
    if (all) for (const t of F.things) if ((t.k === 'chest' || t.k === 'hoard') && !this.opened(t)) out.push({ key: `t${t.id}`, pos: V(t.x, t.y + 1, t.z), label: t.k === 'hoard' ? 'Strongbox' : 'Chest', job: true }); for (const t of F.things) if (t.k === 'sconce' && t.room === this.deck.room && this.lit[t.room]! < 1) out.push({ key: 'sconce', pos: V(t.x, t.y + 1.8, t.z), label: 'Light the candles', job: true, edge: true });
    if (hasRelic(c, 'mine')) for (const [room] of this.full) { const k = this.kit.seen.get(room); if (k === undefined || k > 1 || this.cleared.has(room) || room === this.deck.room) continue; const R = F.rooms[room]!, n = this.foes.alive(room) + (this.bugs?.brood.all.filter((b) => b.den === room && b.state !== 'dead').length ?? 0); if (n) out.push({ key: `n${room}`, pos: V(R.x, R.y + 2, R.z), label: `${n} waiting` }); }
    if (this.bottom) out.push(...this.bottom.sights(feet)); return out;
  }
  dispose() { this.c.touch.loose.clear(this); this.war?.dispose(); this.bugs?.dispose(); this.bottom?.dispose(); this.traps.dispose(); this.foes.dispose(); this.people?.dispose(); const f = this.c.armed.fight; if (f) f.beasts.length = 0; for (const p of this.pools) p.s.off = true; for (const q of this.shelf) q.other.off = true; this.deck.dispose(); }
}
const WET = 1 << 20, REST = 1 << 21, SAVED = 1 << 22;
export const RESTED = REST;
const step = (s: { x: number; y: number; z: number; r: number }, d: number) => Object.assign(V(s.x + Math.sin(s.r) * d, s.y, s.z + Math.cos(s.r) * d), { r: s.r });
export const ROPE = [
  { id: 'rope0', name: 'Hask', arm: 'scatter', look: { cast: 3, scale: 1.04, cloth: [0.3, 0.13, 0.04], trim: [0.5, 0.36, 0.1], seed: 4101 } }, { id: 'rope1', name: 'Odile Marr', arm: 'carbine', look: { cast: 1, scale: 0.98, cloth: [0.05, 0.14, 0.2], trim: [0.5, 0.36, 0.1], seed: 4102 } }, { id: 'rope2', name: 'Brother Tun', arm: 'longrifle', look: { cast: 2, scale: 1.1, cloth: [0.22, 0.2, 0.17], trim: [0.5, 0.36, 0.1], seed: 4103 } },
] as { id: string; name: string; arm: 'scatter' | 'carbine' | 'longrifle'; look: One['look'] }[];
export { saturate };
