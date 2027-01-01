import * as THREE from 'three';
import { Rng, hash32 } from '../../../../core/rng';
import { SlowWork } from '../../../../render/life-mesh';
import type { PlanetBody } from '../../../../render/planet';
import { livery } from '../../../../render/stationkit';
import * as K from '../../../../render/steads/streets-kit';
import { paintWalls } from '../../../../render/steads/streets-sheet';
import { Soup, streetMaterial } from '../../../../render/streetkit';
import type { Block, CityLayout } from '../../../../universe/citylayout';
import { cultureOf } from '../../../../universe/culture';
import { ABOUT, SORT, annals, bell, catNames, catsOf, feastIn, feastNow, garden, hoodOf, shiftOn, type Hood, type Shift } from '../../../../universe/streets';
import type { Rgb } from '../../../../core/math';
import { Dial } from '../../../../ui/dial';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import type { Guest } from '../../../people';
import { V } from '../../../places/open';
import { hourAt, type WorldLayer } from '../../kit';
import { regardOf, worldKey } from '../../regard';
import { nowOf } from '../../economy';
import { Actor, dressIn } from './actor';
import { Revels, feastTale } from './feast';
import { freshBag, isDue, mendBag, type Bag, type Due, type Hub } from './hub';
import { Sound, TUNES } from './music';
import { Patch, type CatSpot, type Ware } from './patch';
import { actsAt, catKey, onJoin, sceneOf, type Scene } from './pieces';
import { Stage, type Play, type Spot, type Tale } from './stage';
import { TALE, taleFor } from './tales';

/**
 * What goes on out of doors in a town: pitches and who keeps them, music, small things that happen, the way over the roofs, cats, and the one day
 * when everybody is out at once. Only the few blocks round the player are ever made; everybody is drawn in the city's own crowd.
 */
type V3 = THREE.Vector3;
const MAKE = 190, DROP = 235, NEAR = 62, HEADS = 27, HIGH = 70, tmp = V(), tmb = V(), lp = V();
const rgb = (s: string): Rgb => { const c = new THREE.Color(s); return [c.r, c.g, c.b]; };
interface Live { P: Patch; scenes: Scene[]; at: number }
interface Cat { c: CatSpot; P: Patch; m: THREE.Mesh; hop: number }

export class Streets implements Layer {
  private L: CityLayout | null = null; private hub: Hub | null = null; private live = new Map<number, Live>(); private work = new SlowWork(); private tex: THREE.CanvasTexture | null = null; private mat: THREE.MeshStandardMaterial | null = null; private painting = false; private geo = new Map<string, THREE.BufferGeometry>(); private cats: Cat[] = []; private wait = 0; private street: unknown = null; private ids = ''; private stage: Stage | null = null; private game: Stage | null = null; private revels: Revels | null = null; private sound: Sound; private dial: Dial | null = null; private told = new Set<string>(); private cried = 0; private band: Actor | null = null; private beat = 0; private walkers: { P: Patch; who: Actor[]; prop: THREE.Mesh | null; kind: string; s: number } | null = null; private climb: { from: V3; over: V3; to: V3; t: number; secs: number } | null = null; private seen = 0; private hood = ''; private feastSaid = -1; private building: Patch | null = null; private roofFolk = new Map<Patch, Actor>();
  /** For tests and the curious. */ cost = 0; worst = 0;
  constructor(readonly body: PlanetBody, private c: Ctx) { this.sound = new Sound(c.audio); onJoin((a, _p, P) => this.join(a, P)); }

  // ---- The town

  private open(L: CityLayout, c: Ctx): Hub {
    const self = this, d = this.body.def, culture = cultureOf(d), f = c.city!.faction, look = L.look(L.toCell(c.near.x / c.near.length(), c.near.y / c.near.length(), c.near.z / c.near.length()) as never), L0 = livery(f), own = culture.colours.map(rgb), cats = catsOf(d), figures = annals(d, culture), bag = mendBag(c.bag<Bag>('streets', freshBag));
    dressIn([...look.cloth, ...own.map((q): Rgb => [q[0] * 0.55 + 0.015, q[1] * 0.55 + 0.012, q[2] * 0.55 + 0.01])]); const paint: K.Paint = { cloth: [...look.cloth, ...own], wood: f.style === 'clean' ? [0.3, 0.24, 0.16] : [0.16, 0.085, 0.04], stone: [0.3, 0.285, 0.26], brass: L0.trim as Rgb, iron: [0.06, 0.065, 0.07], warm: [1, 0.62, 0.3], own };
    paint.brass = [Math.max(0.2, paint.brass[0]), Math.max(0.14, paint.brass[1]), Math.max(0.08, paint.brass[2])];
    const s = this.sites(c.near), ware: Ware = { paint, mat: null as unknown as THREE.Material, culture, cats, figures, seed: d.seed, lean: c.world.lean < 1, wall: (o) => bag.wall.includes(`${worldKey(c, self.body)}/${o.key}`) };
    // Nothing is put out until the pictures for the walls are dry.
    this.painting = true; this.work.add((function* () { const t = yield* paintWalls(hash32(d.seed, 0x57ee7), culture, figures, ware.lean); self.tex = t; self.mat = streetMaterial(self.body.lit, c.city!.kit, t, 125, 165); ware.mat = self.mat; self.painting = false; })());
    return { c, body: this.body, culture, cats, figures, ware, sound: this.sound, bag, get dial() { return (self.dial ??= new Dial()); }, get town() { return s().town; }, get city() { return s().i; }, get cityName() { return s().name; }, hour: 12, day: 0, regard: (h: Hood) => regardOf(c, { id: `hood:${h.key}`, name: h.name } as never, self.body), keep: () => c.keep(), mesh: (k, n) => this.mesh(k, n), patchAt: () => null, walls: new Set() };
  }
  private sites(_p: V3) { const c = this.c; let was = '', got = { town: '', i: 0, name: '' }, n = 0; return () => { if (n++ % 60 && was) return got; const T = this.body.terrain!, u = tmp.copy(c.near).normalize(); let b = 0, bd = -2; T.cities.forEach((s, i) => { const k = s.x * u.x + s.y * u.y + s.z * u.z; if (k > bd) { bd = k; b = i; } }); const s = T.cities[b]; was = 'y'; got = { town: `${worldKey(c, this.body)}/${s ? s.index : 'w'}`, i: s?.index ?? 0, name: (s as { name?: string } | undefined)?.name ?? '' }; return got; }; }
  private mesh(k: K.Thing, seed: number): THREE.Mesh { const two = k === 'chair' || k === 'bonfire' ? 0 : seed % 2, id = `${k}${two}`; let g = this.geo.get(id); if (!g) { const s = new Soup(); s.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]); const P = this.hub!.ware.paint; K.thing(s, new Rng(hash32(two, k.length)), two ? { ...P, own: [P.own[1]!, P.own[2]!, P.own[0]!] } : P, k); this.geo.set(id, (g = s.build(k === 'table' || k === 'float' || k === 'bonfire' ? 7 : 2.4)!)); } const m = new THREE.Mesh(g, this.mat!); m.castShadow = true; m.receiveShadow = true; return m; }
  private leave() {
    this.cries.clear();     this.stage?.dispose(); this.game?.dispose(); this.revels?.dispose(); this.stage = this.game = this.revels = null; for (const l of this.live.values()) l.P.dispose(); this.live.clear(); for (const k of this.cats) k.m.removeFromParent(); this.cats.length = 0; this.dropWalkers(); this.roofFolk.clear(); this.building = null;
    this.work.clear(); this.sound.play(null, 0, 0, 0, 0); this.host(null); for (const g of this.geo.values()) g.dispose(); this.geo.clear(); this.mat?.dispose(); this.tex?.dispose(); this.mat = null; this.tex = null; this.hub = null; this.L = null; this.climb = null; this.dial?.hide(); this.band = null;
  }
  private host(list: readonly Guest[] | null) { const P = this.c.people; if (P !== this.street) { (this.street as typeof P)?.host(this, null); this.street = P; this.ids = ''; } if (!P) return; if (!list) { P.host(this, null); P.street?.keepOff([], this); this.ids = ''; return; } const ids = list.map((g) => g.id).join(); if (ids === this.ids) return; this.ids = ids; P.host(this, list); P.street?.keepOff(list.map((g) => ({ p: g.post!.pos.clone(), r: 1.2 })), this); }

  update(dt: number, c: Ctx) {
    const t0 = performance.now(); this.c = c; const L = c.city?.body === this.body && !c.world.least ? c.city.layout : null;
    if (!L || L.empty) { if (this.L) this.leave(); return; } if (this.L && this.L !== L) this.leave();
    const l = c.near.length(), up = l - this.body.def.radius, high = up - this.body.heightAt(tmp.copy(c.near).divideScalar(l)); if (high > HIGH * (this.hub ? 2 : 1) && this.stage === null) { if (this.live.size) this.leave(); return; }
    this.L = L; const h = (this.hub ??= this.open(L, c)); h.c = c; h.hour = hourAt(this.body, tmp.copy(c.near).normalize()); /* A day here turns over at midnight here, or a feast would be over at a quarter past eight. */ h.day = Math.round(nowOf(c, this.body).day - h.hour / 24) + h.hour / 24;
    this.work.run(c.feet ? 0.8 : 1.6); if ((this.wait -= dt) < 0) { this.wait = 0.4; this.look(h, L); }
    const walking = !!c.feet && !c.room, here = c.near; this.seen += dt;
    for (const q of this.live.values()) for (const S of q.scenes) if (S.p.k === 'busker' || S.p.k === 'piano') for (const a of S.cast) if (a.pose === 'play') a.beat = a === this.band ? this.beat : (c.time / 3) % 1;
    for (const q of this.live.values()) if (q.P.o && this.hot(q.P)) for (const S of q.scenes) for (const a of S.cast) a.step(dt, c.time);
    for (const a of this.roofFolk.values()) a.step(dt, c.time);
    this.music(h, walking); if (walking) this.cry(h, dt); this.ramble(h, dt); this.catwalk(dt); this.up(dt, c);
    if (this.stage) { if (walking || this.stage.busy) this.stage.update(dt); if (this.stage.me.d > (this.stage.busy ? (this.stage.met ? /* The far corner of a big block is further off than one thinks. */ Math.max(170, this.stage.P.ring * 0.42 + 30) : 48) : 110)) this.close(); }
    if (this.game) { this.game.update(dt); if (this.game.over || !walking || this.game.me.d > 9) { this.game.dispose(); this.game = null; } }
    this.revels?.update(dt, [...this.live.values()].map((q) => q.P)); void here;
    this.cost += (performance.now() - t0 - this.cost) * 0.02; this.worst = Math.max(this.worst * 0.999, performance.now() - t0);
  }
  private close() { this.stage?.dispose(); this.stage = null; this.ids = ''; }
  private hot(P: Patch) { return this.gap(P) < 105; }
  private gap(P: Patch) { return Math.max(0, tmb.copy(P.group.position.setFromMatrixPosition(P.group.matrix)).distanceTo(this.c.near) - 60); }

  // ---- Twice a second: who is near enough to matter

  private look(h: Hub, L: CityLayout) {
    const c = this.c, u = tmp.copy(c.near).normalize(), x = u.x, y = u.y, z = u.z, want: { o: Block; d: number }[] = []; L.around(x, y, z, MAKE, (o) => { const d = tmb.set(o.dir[0], o.dir[1], o.dir[2]).multiplyScalar(c.near.length()).distanceTo(c.near); /* All nine round here come back, however far off: what would be dropped again at once is not begun. */ if (d < MAKE) want.push({ o, d }); }); want.sort((a, b) => a.d - b.d);
    for (const [k, q] of this.live) { const d = tmb.set(q.P.o.dir[0], q.P.o.dir[1], q.P.o.dir[2]).multiplyScalar(c.near.length()).distanceTo(c.near); if (d > DROP && this.stage?.P !== q.P && this.revels?.P !== q.P) { q.P.dispose(); this.live.delete(k); this.unpaint(h, q.P); this.roofFolk.delete(q.P); this.cats = this.cats.filter((e) => e.P !== q.P || (e.m.removeFromParent(), false)); } else if (q.P.ready) { const near = d < 112; for (const s of ['always', 'day', 'late', 'night'] as Shift[]) { const m = q.P.meshes[s]; if (m) m.visible = (s === 'always' ? d < 190 : near) && shiftOn(s, h.hour); } } }
    // One at a time, nearest first, so that what is underfoot is there first.
    if (!this.painting && (!this.building || this.building.ready)) { const n = want.slice(0, 7).find((w) => !this.live.has(w.o.key)); if (n) { const paint = h.bag.due.some((d) => d.id === 'mural' && d.at === h.town && isDue(d, h.day, c.deals.p.clock)) && !h.bag.wall.some((k) => h.walls.has(k)), mine = `${worldKey(c, this.body)}/${n.o.key}`; /* Painted while nobody is looking, which is before the block is there at all. */ if (paint) { h.bag.wall.push(mine); h.walls.add(mine); } const P = new Patch(L, n.o, this.body, h.ware); this.building = P; this.live.set(n.o.key, { P, scenes: [], at: -1 }); this.work.add(this.raise(P)); } }
    const bucket = Math.floor(h.hour * 2); let fresh = false; for (const q of this.live.values()) if (q.P.ready && q.at !== bucket && this.stage?.P !== q.P) { q.at = bucket; q.scenes = q.P.list.map((p) => sceneOf(h, q.P, p)).filter((s): s is Scene => !!s); fresh = true; break; } void fresh;
    this.lights(h); this.feast(h, want); this.cast(h); if (c.feet && !c.room) this.enter(h, want[0]?.o ?? null); this.tale(h);
  }
  /** Not there after all, or never come across: then another wall may have them. */
  private unpaint(h: Hub, P: Patch) { const k = `${worldKey(this.c, this.body)}/${P.o.key}`; if (h.walls.delete(k)) h.bag.wall.splice(h.bag.wall.indexOf(k), 1); }
  private *raise(P: Patch): Generator<void, void> { const gone = () => this.live.get(P.o.key)?.P !== P; for (const g = P.build(); !g.next().done; ) { yield; if (gone()) return; } const h = this.hub; if (!h) return; if (!P.mural) this.unpaint(h, P); for (const s of P.cats) { yield; if (gone()) return; this.addCat(h, P, s); } if (P.route) { const R = P.route, r = garden(R), a = Actor.of(P, `roof:${P.o.key}`, 'keeps the garden up here', hash32(P.o.key, 0x100f), { old: true }); a.put(r.x + Math.min(1.6, r.hx - 0.5), r.z + Math.min(1.4, r.hz - 0.5), -1, -0.4, r.t); a.pose = 'tend'; a.meet = () => this.gardener(a, P); this.roofFolk.set(P, a); } }
  private lit = new Set<object>();
  private lights(h: Hub) { const dark = h.hour > 17.6 || h.hour < 6.6; for (const q of this.live.values()) for (const l of q.P.lamps) { const on = dark && l.pos.distanceTo(this.c.near) < 75, has = this.lit.has(l); if (on === has) continue; if (on) { this.body.lamps.push(l); this.lit.add(l); } else { this.lit.delete(l); const i = this.body.lamps.indexOf(l); if (i >= 0) this.body.lamps.splice(i, 1); } } }
  /** Who of them all is drawn: whoever is in the middle of something, then whoever is nearest. */
  private cast(_h: Hub) {
    if (!this.c.people) return; const out: Guest[] = [], n = this.c.near; for (const a of this.stage?.cast ?? []) if (!a.gone) out.push(a.guest); const first = out.length, room = Math.min(44, HEADS + (this.revels ? 16 : 8)) - first;
    const all: { g: Guest; d: number }[] = []; for (const a of this.revels?.hosts ?? []) all.push({ g: a.guest, d: a.pos.distanceTo(n) * 0.4 }); for (const a of this.walkers?.who ?? []) all.push({ g: a.guest, d: a.pos.distanceTo(n) * 0.7 }); for (const a of this.roofFolk.values()) { const d = a.pos.distanceTo(n); if (d < NEAR) all.push({ g: a.guest, d }); } for (const q of this.live.values()) for (const S of q.scenes) for (const [i, a] of S.cast.entries()) { const d = a.pos.distanceTo(n); if (d < NEAR * 1.5) all.push({ g: a.guest, d: d + i * 2 }); }
    all.sort((a, b) => a.d - b.d); for (const q of all.slice(0, Math.max(0, room))) out.push(q.g); this.host(out.sort((a, b) => (a.id < b.id ? -1 : 1)));
  }
  private enter(h: Hub, o: Block | null) {
    if (!o) return; const k = hoodOf(o, h.ware.seed); if (k.key !== this.hood) { this.hood = k.key; if (!this.told.has(k.key) && k.q !== 'kin' && !this.c.talk.isOpen) { this.told.add(k.key); const R = h.regard(k); this.c.say(k.name, R.n >= 8 ? `${ABOUT[k.q]}. They know you here: ${R.word}` : ABOUT[k.q]); } }
    // Anybody they would hide gets a wall.
    const at = `${worldKey(this.c, this.body)}/`; if (h.regard(k).n >= 80 && !h.bag.done.includes(`wall:${at}${k.key}`)) { h.bag.done.push(`wall:${at}${k.key}`); h.bag.due.push({ id: 'mural', at: h.town, day: Math.floor(h.day), w: '' }); h.keep(); }
    const f = feastIn(h.culture.feast, h.day), day = Math.floor(h.day); if (this.seen > 14 && this.feastSaid !== day && f <= 3 && !this.c.talk.isOpen) { this.feastSaid = day; const F = h.culture.feast; this.c.say(f ? `${F.name} ${f === 1 ? 'tomorrow' : `in ${f} days`}` : `Today is ${F.name}`, f ? `${F.what} In every street of every town on ${this.body.def.name}` : 'Parade and food in the streets from dusk, then fireworks'); }
  }

  // ---- Tales

  private owed: Due | null = null;
  private tale(h: Hub) {
    const c = this.c; /* Promised once, and kept until they have really met. */ if (this.stage?.started && this.owed) { const i = h.bag.due.indexOf(this.owed); if (i >= 0) h.bag.due.splice(i, 1); this.owed = null; h.walls.clear(); h.keep(); } if (this.stage) { if (this.stage.over && this.stage.me.d > 70) this.close(); else return; } if (!c.feet || c.room || c.law.hot || this.game) return;
    // On the day of it, whoever keeps the feast has the first word.
    const fete = this.revels?.P; for (const q of fete ? [...this.live.values()].sort((a, b) => Number(b.P === fete) - Number(a.P === fete)) : this.live.values()) {
      const P = q.P; if (!P.ready || P.hood.q === 'kin' || !P.spare.length) continue; const due = h.bag.due.find((d) => d.at === h.town && isDue(d, h.day, c.deals.p.clock) && TALE[d.id] && (d.id !== 'mural' || (!!P.mural && h.ware.wall(P.o)))), key0 = P.o.key, feast = this.revels?.P === P && !h.bag.feast.includes(`${h.town}:${Math.floor(h.day)}`) && (h.hour > 16.5 || h.hour < 3) ? feastTale(this.revels.kind, () => this.revels) : null; const T: Tale | null = feast ?? (due ? TALE[due.id]! : taleFor(key0, h.day, P.hood.q, h.hour, (id) => h.bag.done.includes(`${id}:${h.town}`))); if (!T || this.told.has(`t:${key0}:${Math.floor(h.day)}:${T.id}`)) continue;
      const S: Spot = feast ? { ...this.revels!.at } : P.spare[hash32(key0, 0x7a) % Math.min(P.spare.length, 9)]!, d = P.at(S.x, P.high(S.x, S.z), S.z, tmp).distanceTo(c.near); if (d > (due?.id === 'mural' ? 100 : 62) || (d < 13 && !feast)) continue;
      this.told.add(`t:${key0}:${Math.floor(h.day)}:${T.id}`); this.owed = due && !feast ? due : null; this.stage = new Stage(h, P, S, T, `${T.id}:${h.town}`, due && !feast ? due.w : ''); this.stage.update(0); return;
    }
  }
  /** Something short with a bar to watch, at a pitch. */
  private start(P: Patch, x: number, z: number, run: (s: Stage) => Play) { if (this.game || !this.hub) return; this.game = new Stage(this.hub, P, { x, z, a: 0 }, { id: 'game', run }, 'game'); }
  private join(a: Actor, P: Patch) {
    const b = a.band as keyof typeof TUNES, T = TUNES[b], self = this; this.band = a; this.start(P, a.x, a.z, function* (s) {
      let n = 0, ok = 0, marks = '', last = -1; const act: Act = { key: 'st:jam', pos: V(), reach: 9, label: 'Play', first: true, do: () => { const q = (self.beat * T.n + 0.5) % 1, good = Math.abs(q - 0.5) < 0.2; self.sound.join(b, good, n, a.seed); n++; marks += good ? 'y' : 'n'; if (good) ok++; } }; s.acts().push(act); const e = s.time + 34;
      while (n < 12 && s.time < e) { act.pos.copy(s.feet); const q = (self.beat * T.n + 0.5) % 1; self.hub!.dial.show({ name: T.name, sub: 'Press E as the mark crosses the light', at: q, zone: [0.32, 0.68], marks: marks + '.'.repeat(12 - n) }); if (n !== last) last = n; yield; } s.acts().splice(0); self.hub!.dial.hide(); const good = ok >= 8; self.sound.clap(good ? 1 : 0.35, good ? 30 : 5);
      if (good) { self.hub!.regard(P.hood).add(1.5); self.c.deals.earn(ok); } self.c.shout(a.name, good ? (ok > 10 ? 'Who ARE you? Where were you an hour ago? Half the case is yours, don’t argue.' : 'You’ve got it! You’ve nearly got it! Take that, they threw it at both of us.') : 'You’ve a great feeling for it. It’s a feeling for a different tune, but it’s great.'); if (good) self.c.say('Your share of the case', `+${ok} cr`);
    });
  }
  private play(what: 'crates' | 'arm' | 'piano' | 'show', P: Patch, S: Scene | null, x: number, z: number) {
    const self = this, h = this.hub!, c = this.c;
    if (what === 'crates') this.start(P, x, z, function* (s) { const a = S!.cast[0]!; yield* s.say(a, 'Right! On three! It’s always on three!', true); const n = yield* s.dial('Load the crates', 'Heave when the mark is in the light', 6, 0.75, 0.2), key = `cargo:${h.town}:${P.o.key}:${Math.floor(h.day)}`, first = !h.bag.done.includes(key); if (first) h.bag.done.push(key); const pay = first ? n * 7 : n; c.deals.earn(pay); if (first) h.regard(P.hood).add(n > 3 ? 2 : 0.5); h.keep(); c.audio.coin(); yield* s.say(a, n > 4 ? 'You’ve done this before. Don’t tell me where. Here.' : n > 2 ? 'One of them’s upside down. It’s the one that says so. Never mind.' : 'That was fruit. That WAS fruit.', true); c.say('Crates loaded', `+${pay} cr${first ? '' : '. The day’s work is done, this is beer money'}`); });
    else if (what === 'arm') this.start(P, x, z, function* (s) { const a = S!.cast[0]!; c.deals.earn(-10); let p = 0.5, v = 0, hit = 0; const act: Act = { key: 'st:push', pos: V(), reach: 9, label: 'Push', first: true, do: () => { hit = 1; c.audio.rap('wood', 0.5, 0.2); } }; s.acts().push(act); yield* s.say(a, 'Ready? I’m not. ... NOW I’m ready.', true); const e = s.time + 24; while (p > 0.02 && p < 0.98 && s.time < e) { act.pos.copy(s.feet); const surge = Math.sin(s.time * 1.3) > 0.35 ? 1.9 : 0.55; if (hit) { v += surge > 1 ? 0.035 : 0.085; hit = 0; } v -= s.dt * 0.14 * surge; v *= Math.exp(-s.dt * 2.2); p += v * s.dt * 3.2; h.dial.show({ name: 'Arm wrestling', sub: surge > 1 ? 'They are pushing. Hold on' : 'They are breathing in. Push now, again and again', at: p, zone: [0.9, 1] }); yield; } s.acts().splice(0); h.dial.hide(); const won = p > 0.6; c.audio.rap('wood', 1, 1); if (won) { c.deals.earn(20); const key = `arm:${h.town}`; if (!h.bag.done.includes(key)) { h.bag.done.push(key); h.regard(P.hood).add(4); h.keep(); } self.sound.clap(1, 24); } yield* s.say(a, won ? 'OW. Ha! OW! Nobody! Nobody since the flood! Somebody write that down! Somebody hold my arm!' : 'And down she goes. Good arm, that. Was it expensive?', true); c.say(won ? 'You won' : 'You lost', won ? '+10 cr, and the barrel is yours for the evening' : 'They push in bursts. Push back while they breathe'); });
    else if (what === 'piano') { const a = new Actor(P, 'you', '', '', P.o.key); a.band = 'piano'; a.x = x; a.z = z; P.at(x, P.high(x, z), z, a.pos); this.lone = a; this.join(a, P); }
    else this.start(P, x, z, function* (s) { const G = h.culture.game.name, L: [string, string][] = [['The Bailiff', 'I have come for the rent! And the Goose! And the rent ON the Goose!'], ['The Goose', 'There’s no goose here. I’m a hat.'], ['The Bailiff', 'That hat is LOOKING at me.'], ['The Goose', `I’ll play you for it. ${G}. If I win, you’re the hat.`]]; for (const [n, l] of L) { c.shout(n, l); yield* s.wait(3.1); } s.hub.sound.clap(0.6, 12); c.shout('The Bailiff', 'Children! Is it cheating? Is that Goose CHEATING?'); yield* s.wait(2); let got = -1; c.talk.open({ name: 'The front row', title: 'looking at you', line: 'They have all turned round. Somebody has to say.', options: ['“He’s behind you!”', '“It’s the Bailiff who’s cheating!”', '“That’s a very nice hat”'].map((label, i) => ({ label, pick: () => { got = i; c.talk.close(); } })) }); while (got < 0 && c.talk.isOpen) yield; yield* s.wait(0.4); c.shout(got === 1 ? 'The Goose' : 'The Bailiff', got === 1 ? 'AHA! Turn out his pockets! What’s this? It’s ANOTHER goose!' : got === 2 ? 'It is, isn’t it? I’ve always wanted a... WAIT a minute!' : 'Behind me? There’s never anybody behind... AAAH!'); self.sound.clap(1, 36); yield* s.wait(3); c.shout('The Goose', 'And that’s why there’s no rent on geese. Good night! Good night! Mind the small one!'); const key = `show:${h.town}:${P.o.key}`; if (!h.bag.done.includes(key)) { h.bag.done.push(key); h.regard(P.hood).add(2); h.keep(); } });
  }
  private lone: Actor | null = null;

  // ---- Sound: one band, and whoever is shouting

  private music(h: Hub, walking: boolean) {
    const c = this.c; let best: Actor | null = null, bd = 48; if (walking) { for (const q of this.live.values()) for (const S of q.scenes) for (const a of S.cast) if (a.pose === 'play') { const d = a.pos.distanceTo(c.near) - (a === this.band ? 5 : 0); if (d < bd) { bd = d; best = a; } } for (const a of this.stage?.cast ?? []) if (a.pose === 'play') { const d = a.pos.distanceTo(c.near) - 12; if (d < bd) { bd = d; best = a; } } if (this.revels?.parading) { const d = this.revels.head.distanceTo(c.near) * 0.75; if (d < bd) { bd = d; best = this.revels.hosts[0]!; } } if (this.game && this.lone && this.game.spot.x === this.lone.x) { best = this.lone; bd = 1; } else this.lone = null; }
    if (best !== this.band && !(this.game && this.band)) this.band = best; const a = this.band; if (!a || !best) { this.beat = this.sound.play(null, 0, 0, 0, c.time); return; }
    const d = Math.max(0, a.pos.distanceTo(c.near)), near = Math.pow(Math.max(0, 1 - d / 50), 2) * 0.85, u = tmp.copy(c.near).normalize(), f = tmb.copy(c.look).applyQuaternion(Q.copy(this.body.quat).invert()), side = V().crossVectors(f, u).normalize().dot(V().copy(a.pos).sub(c.near).normalize()); this.beat = this.sound.play(a.band as never, a.seed % 6, c.armed.drawn ? 0 : near, d > 2 ? side * 0.8 : 0, c.time); a.beat = this.beat; void h;
  }
  private cries = new Map<string, number>();
  private cry(h: Hub, dt: number) { if ((this.cried -= dt) > 0 || this.c.talk.isOpen || this.game || (this.stage && this.stage.started && !this.stage.over)) return; let best: Scene | null = null, bd = 17; for (const q of this.live.values()) for (const S of q.scenes) if (S.cry) { const d = S.cry.who.pos.distanceTo(this.c.near); if (d < bd && d > 2.6) { bd = d; best = S; } } if (!best?.cry) { this.cried = 0.7; return; } const q = best.cry, n = this.cries.get(q.who.id) ?? 0; this.cries.set(q.who.id, n + 1); /* Everything once, and then only now and then: whoever lingers has heard it. */ this.cried = q.every * (n + 1 < q.lines.length ? 1 : 3.5); this.c.shout(q.who.name, q.lines[n % q.lines.length]!); this.sound.cry(0.8 - bd * 0.03, q.who.seed); if (best.p.k === 'food') this.sound.sizzle(1); void h; }

  // ---- Whoever is going round the block

  private dropWalkers() { this.walkers?.prop?.removeFromParent(); this.walkers = null; }
  /** Sweepers before the ovens, school before the shops, deliveries till five, the watch after ten: round and round, at a walk. */
  private ramble(h: Hub, dt: number) {
    const H = h.hour, kind = H >= 4.5 && H < 7.5 ? 'sweeper' : (H >= 7.5 && H < 9) || (H >= 14.5 && H < 16) ? 'school' : H >= 9 && H < 17.5 ? 'round' : H >= 21.5 || H < 4.5 ? 'watch' : ''; let P: Patch | null = null, bd = 1e9; for (const q of this.live.values()) if (q.P.ready && q.P.hood.q !== 'kin') { const d = this.gap(q.P); if (d < bd) { bd = d; P = q.P; } }
    const W = this.walkers; if (W && (W.kind !== kind || (W.P !== P && W.who[0]!.pos.distanceTo(this.c.near) > 75))) this.dropWalkers(); if (!kind || !P) return;
    if (!this.walkers) { const id = `go:${P.o.key}:${kind}:`, s = hash32(P.o.key, Math.floor(h.day), kind.length), who: Actor[] = []; const one = (n: string, note: string, o = {}) => { const a = Actor.of(P!, id + n, note, hash32(s, who.length), o); who.push(a); return a; }; let prop: THREE.Mesh | null = null;
      if (kind === 'sweeper') { const a = one('a', 'sweeps the street', { old: true }); a.pose = 'sweep'; prop = this.mesh('wheelie', s); a.meet = () => this.c.shout(a.name, ['Nobody sees it clean but me. Four minutes, it was perfect.', 'You find out a lot about a street from its corners.', 'Market’ll be down in an hour. Then it’s all to do again. I don’t mind. It’s a sort of tide.'][Math.floor(this.c.time / 7) % 3]!); } else if (kind === 'school') { const t = one('a', 'a teacher'); t.pose = 'wave'; t.meet = () => this.c.shout(t.name, 'Two and two! Holding hands! Not THAT hand!'); for (let i = 0; i < 6; i++) { const k = one(`k${i}`, 'a pupil', { child: true }); k.meet = () => this.c.shout(k.name, ['We’re learning about gutters!', 'Are you a grown-up?', 'That one ate chalk.', 'I can walk backwards. Watch.', 'Sir says don’t stare. Can I stare?', 'I’ve lost a tooth! In a good way!'][i]!); } } else if (kind === 'round') { const a = one('a', 'on the round'); a.pose = 'push'; prop = this.mesh('wheelie', s + 1); a.meet = () => this.c.shout(a.name, ['Forty doors, and thirty-nine of them have a dog. Or a door that thinks it’s a dog.', 'If I stop, I’ll never start. Walk with me.'][Math.floor(this.c.time / 7) % 2]!); } else { const a = one('a', 'on the night watch', { cast: 4, cloth: [0.05, 0.07, 0.14] }); a.pose = 'hold'; prop = this.mesh('lantern', s); a.meet = () => this.c.shout(a.name, `${Math.floor(H) % 12 || 12} o’clock, and all’s... well, it’s quiet.`); }
      if (prop) this.body.group.add(prop); this.walkers = { P, who, prop, kind, s: P.nearest(...this.flat(P)) + (s % 2 ? 46 : -46) }; }
    const w = this.walkers!, sp = w.kind === 'sweeper' ? 0.42 : w.kind === 'school' ? 0.95 : 1.05, first = w.who[0]!, stop = first.pos.distanceTo(this.c.near) < 2.2 && first.pos.lengthSq() > 0; if (!stop) w.s += dt * sp; w.who.forEach((a, i) => { const back = i ? 1.2 + Math.floor((i - 1) / 2) * 1.05 : 0, [x, z] = w.P.round(w.s - back), [u, v] = w.P.round(w.s - back + 0.7), l = Math.hypot(u - x, v - z) || 1, side = i ? (i % 2 ? 0.32 : -0.32) : 0; a.x = x - ((v - z) / l) * side; a.z = z + ((u - x) / l) * side; if (((this.tick + i) & 7) === 0 || !a.h) a.h = w.P.high(a.x, a.z); a.look(u - x, v - z); w.P.at(a.x, a.h, a.z, a.pos); a.step(0, this.c.time); a.guest.pace = stop ? 0 : sp; }); this.tick++;
    if (w.prop) { const [x, z] = w.P.round(w.s + (w.kind === 'watch' ? 0.35 : 1.25)), a = first; w.P.at(x, a.h + (w.kind === 'watch' ? 1.02 : 0), z, w.prop.position); const u = tmp.copy(w.prop.position).normalize(), r = V().crossVectors(u, a.face).normalize(); w.prop.quaternion.setFromRotationMatrix(M4.makeBasis(r, u, V().crossVectors(r, u))); }
  }
  private tick = 0;
  private flat(P: Patch): [number, number] { const l = P.local(this.c.near, lp); return [l.x, l.z]; }

  // ---- Cats

  private addCat(h: Hub, P: Patch, s: CatSpot) { const r = new Rng(hash32(P.hood.seed, s.n, 0xc0a7)), coat = h.cats.coats[s.n % h.cats.coats.length]!, pose = (['loaf', 'sit', 'loaf', 'stand'] as const)[r.int(0, 3)]!, id = `cat${s.n % 5}${pose}`; let g = this.geo.get(id); if (!g) { const q = new Soup(); q.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]); K.cat(q, r, h.cats, coat as Rgb, pose); this.geo.set(id, (g = q.build(0.8)!)); } const m = new THREE.Mesh(g, this.mat!); m.castShadow = true; m.visible = false; this.body.group.add(m); const k: Cat = { c: s, P, m, hop: 0 }; this.seat(k, 0, 0); this.cats.push(k); }
  private seat(k: Cat, up: number, turn: number) { const s = k.c, P = k.P; P.at(s.x, s.y + up, s.z, k.m.position); const u = tmp.copy(k.m.position).normalize(), a = s.a + turn, f = P.way(-Math.sin(a), Math.cos(a), tmb), r = V().crossVectors(u, f).normalize(); k.m.quaternion.setFromRotationMatrix(M4.makeBasis(r, u, V().crossVectors(r, u))); }
  private catwalk(dt: number) { for (const k of this.cats) { const d = k.m.position.distanceTo(this.c.near); k.m.visible = d < 42; if (d > 42) continue; const b = 1 + 0.018 * Math.sin(this.c.time * 2.1 + k.c.n); k.m.scale.set(b, b, 1); if (k.hop > 0) { k.hop = Math.max(0, k.hop - dt); const t = 1 - k.hop / 1.1; this.seat(k, Math.max(0, Math.sin(t * 9.42)) * 0.14 * (1 - t), t * 1.3); if (!k.hop) k.c.a += 1.3; } } }

  // ---- The way over the roofs

  private up(dt: number, c: Ctx) { const q = this.climb; if (!q) return; const W = c.walker; if (!W || !c.feet) { this.climb = null; return; } q.t += dt / q.secs; const t = Math.min(1, q.t); W.pos.copy(t < 0.85 ? tmp.lerpVectors(q.from, q.over, t / 0.85) : tmp.lerpVectors(q.over, q.to, (t - 0.85) / 0.15)); W.vel.set(0, 0, 0); if (Math.floor(t * 8) !== Math.floor((t - dt / q.secs) * 8)) c.audio.rap('metal', 0.7, 0.25); if (t >= 1) this.climb = null; }
  private ladder(P: Patch, down: boolean) { const f = P.route!.foot, low = P.at(f.x + f.fx * 0.25, P.high(f.x + f.fx * 0.6, f.z + f.fz * 0.6) + 0.05, f.z + f.fz * 0.25), top = P.at(f.x + f.fx * 0.25, f.top + 0.35, f.z + f.fz * 0.25), on = P.at(f.x - f.fx * f.in, f.top + 0.15, f.z - f.fz * f.in), secs = 1 + f.top / 6; this.climb = down ? { from: top, over: low, to: low, t: 0, secs } : { from: low, over: top, to: on, t: 0, secs }; }
  private gardener(a: Actor, P: Patch) { const h = this.hub!, key = `roof:${h.town}:${P.o.key}`, been = h.bag.done.includes(key), say = (line: string, o: { label: string; pick(): void }[]) => this.c.talk.open({ name: a.name, title: a.guest.note, line, options: o }), bye = { label: 'Mind the edge', pick: () => this.c.talk.close() }; say(been ? 'You again. The beans have been asking.' : 'Oh! People. You came over the planks? Most people come as far as the planks.', [{ label: 'What grows up here?', pick: () => say(`${h.culture.staple.name[0]!.toUpperCase()}${h.culture.staple.name.slice(1)}, in boots. They like boots. And those are bees, or they answer to it. ${been ? '' : 'Here. Take some down with you, they’ll not believe it otherwise.'}`, [bye]) }, ...(been ? [] : [{ label: 'Sit for a while', pick: () => { h.bag.done.push(key); h.regard(P.hood).add(3); this.c.pack.add('seagrape', 2); h.keep(); this.c.audio.tinkle(4, 0.8); say('There. From here you can see who’s got whose washing. That bell at the end, that was the fire bell. Ring it, if you want to see something.', [bye]); } }]), bye]); }
  private rung = -1e9;
  private ring(P: Patch) { const h = this.hub!, c = this.c; if (c.time - this.rung < 8) return; this.rung = c.time; this.sound.bell(1, 55); const key = `bell:${h.town}:${P.o.key}`; if (!h.bag.done.includes(key)) { h.bag.done.push(key); h.regard(P.hood).add(2); h.keep(); } c.say('The old fire bell', 'Windows open all down the street. Everybody waves. You can see who wants a word'); for (const q of this.live.values()) for (const S of q.scenes) for (const a of S.cast) if (a.pose === 'stand') a.pose = 'wave'; }

  // ---- The feast

  private feast(h: Hub, want: { o: Block; d: number }[]) {
    const on = feastNow(h.culture.feast, h.day, h.hour) && !this.c.law.hot; if (this.revels && (!on || this.gap(this.revels.P) > 260)) { this.revels.dispose(); this.revels = null; if (this.stage?.tale.id.startsWith('feast')) this.close(); }
    if (!on || this.revels || !this.c.feet) return; let best: Patch | null = null, bs = -1; for (const w of want) { const P = this.live.get(w.o.key)?.P; if (!P?.ready || P.hood.q === 'kin' || P.spare.length < 2) continue; const s = Math.max(...P.spare.map((q) => q.r)) * 30 + Math.min(40, P.spare.length) - w.d * 0.25; if (s > bs) { bs = s; best = P; } } if (!best || (want.length && this.live.size < Math.min(3, want.length))) return;
    this.revels = new Revels(h, best); this.revels.hoops = (a) => this.hoops(a, best!); if (h.hour > 16 || h.hour < 4) this.c.announce(h.culture.feast.name, h.culture.feast.what, 5);
  }
  private hoops(a: Actor, P: Patch) { const c = this.c, h = this.hub!; if (this.game) return; c.talk.open({ name: a.name, title: a.guest.note, line: 'Five hoops! Three in and you win! What do you win? That’s the exciting part!', options: [{ label: 'Throw', pick: () => { c.talk.close(); this.start(P, a.x, a.z, function* (s) { const n = yield* s.dial('The hoops', 'Let go when the mark is in the light', 5, 0.95, 0.17); if (n > 2) { const it = ['berry', 'fish', 'copper', 'lumen', 'gold'][s.r.int(0, n === 5 ? 4 : 2)]!; c.pack.add(it, 1); s.hub.sound.clap(1, 16); } yield* s.say(a, n > 4 ? 'FIVE! Nobody gets five! I’ve glued one of those! Take the good one, take it!' : n > 2 ? 'And we have a WINNER! It’s in your pack! I don’t know what it is either!' : 'Ohh, so near. So near the next stall.', true); h.keep(); }); } }, { label: 'Not now', pick: () => c.talk.close() }] }); }

  // ---- What the field asks

  acts(feet: V3): Act[] {
    const h = this.hub; if (!h || this.c.room) return []; if (this.game) return [...this.game.acts()]; const out: Act[] = [...(this.stage?.acts() ?? [])]; if (this.climb) return out;
    for (const q of this.live.values()) { const P = q.P; if (!P.ready || this.gap(P) > 90) continue; const l = P.local(feet, lp), lx = l.x, lz = l.z, ly = l.y; for (const p of P.list) { if (Math.abs(p.x - lx) > 5 || Math.abs(p.z - lz) > 5 || ly > 4 || !shiftOn(SORT[p.k].on, h.hour)) continue; const S = q.scenes.find((s) => s.p === p) ?? null; out.push(...actsAt(h, P, S, p, (w) => this.play(w, P, S, lx, lz))); }
      const R = P.route; if (R) { const f = R.foot; if (ly < 3 && Math.hypot(f.x + f.fx * 0.6 - lx, f.z + f.fz * 0.6 - lz) < 3) out.push({ key: `up:${P.o.key}`, pos: P.at(f.x + f.fx * 0.5, P.high(f.x + f.fx, f.z + f.fz) + 1, f.z + f.fz * 0.5), reach: 2.1, label: 'Climb to the roofs', do: () => this.ladder(P, false) }); else if (Math.abs(ly - f.top) < 1.5 && Math.hypot(f.x - lx, f.z - lz) < 5.5) out.push({ key: `dn:${P.o.key}`, pos: P.at(f.x - f.fx * (f.in - 0.5), f.top + 0.5, f.z - f.fz * (f.in - 0.5)), reach: 1.9, label: 'Climb down', do: () => this.ladder(P, true) }); const e = bell(R); if (e !== garden(R) && Math.abs(ly - e.t) < 2 && Math.hypot(e.x - lx, e.z - lz) < 4) out.push({ key: `bell:${P.o.key}`, pos: P.at(e.x, e.t + 1, e.z), reach: 2.1, label: 'Ring the fire bell', do: () => this.ring(P) }); } }
    for (const k of this.cats) if (k.m.visible && k.m.position.distanceTo(feet) < 2.6) { const N = catNames(k.P.hood)[k.c.n]!; out.push({ key: `cat:${k.P.o.key}:${k.c.n}`, pos: k.m.position.clone(), reach: 1.9, label: `Stroke ${N.name}`, do: () => this.stroke(h, k, N) }); }
    return out;
  }
  private stroke(h: Hub, k: Cat, N: { name: string; way: string }) { const c = this.c, key = catKey(h, k.P), was = h.bag.cats[key] ?? 0, bit = 1 << k.c.n; c.audio.purr(); if (!(was & bit)) { h.bag.cats[key] = was | bit; let n = 0; for (let i = 0; i < 7; i++) if ((was | bit) & (1 << i)) n++; c.say(N.name, `${N.way[0]!.toUpperCase()}${N.way.slice(1)}. ${n === 7 ? 'That is all seven. Tell whoever feeds them' : `${n} of 7 met in ${k.P.hood.name}`}`); h.regard(k.P.hood).add(0.5); h.keep(); } else if (Math.random() < 0.4) c.audio.mew(k.c.n); k.hop = 1.1; }
  sights(feet: V3): Sight[] {
    const h = this.hub, out: Sight[] = []; if (!h || this.c.room) return out; this.stage?.sights(out); this.game?.sights(out); const bell = this.c.time - this.rung < 60;
    for (const q of this.live.values()) { if (!q.P.ready || this.gap(q.P) > 60) continue; for (const S of q.scenes) { const a = S.cast[0]; if (!a) continue; const d = a.pos.distanceTo(feet); if (d < (bell ? 120 : 15) && d > 2.4) out.push({ key: `st:${a.id}`, pos: V().copy(a.pos).setLength(a.pos.length() + 2.15), label: a.name, sub: a.guest.note }); } if (bell) for (const k of this.cats) if (k.P === q.P) out.push({ key: `cat:${k.P.o.key}:${k.c.n}`, pos: V().copy(k.m.position).setLength(k.m.position.length() + 0.8), label: `One of the ${h.cats.all}` }); }
    return out;
  }
  goal() { const s = this.stage; return s?.busy && s.goal ? s.goal : null; }
  collide(p: V3, r: number) { const h = this.hub; if (!h || this.climb) return; for (const q of this.live.values()) if (q.P.ready && this.near(q.P, p)) q.P.collide(p, r, (k) => shiftOn(k, h.hour)); this.revels?.collide(p, r); }
  private near(P: Patch, p: V3) { const o = P.o.dir, l = p.length(), x = o[0] * l - p.x, y = o[1] * l - p.y, z = o[2] * l - p.z; return x * x + y * y + z * z < 125 * 125; }
  floor(p: V3): number { let f = -Infinity; for (const q of this.live.values()) if (q.P.route && this.near(q.P, p)) f = Math.max(f, q.P.floor(p)); return f; }
  dispose() { this.leave(); this.sound.dispose(); this.dial?.dispose(); onJoin(null); }
}
const Q = new THREE.Quaternion(), M4 = new THREE.Matrix4();
export default { suits: (d) => d.cities.length > 0 || d.type === 'city', make: (b, c) => new Streets(b, c) } satisfies WorldLayer;
