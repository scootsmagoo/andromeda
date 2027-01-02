import { EARS } from '../../ranch';
import * as THREE from 'three';
import { TAU, clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { Prof } from '../../../render/stationkit';
import { CrashFx, Puff, type PuffKind } from '../../../render/crashfx';
import type { PlanetBody } from '../../../render/planet';
import { Rings } from '../../../render/steads/lair-fx';
import { K, Kit, type Glints } from '../../../render/stationkit';
import { giantAt, hillAt, mendDeeds, type GiantId, type Hill } from '../../../universe/lair';
import { properName } from '../../../universe/names';
import { PEOPLE_IDS, kinCast } from '../../../universe/peoples';
import { HOMES } from '../../../universe/steads';
import { solidify, type Prop } from '../../../universe/openplan';
import type { Act, Ctx, Sight } from '../../field';
import { SteadPlace, V, type Stead } from '../kit';
import { regardOf, worldKey } from '../regard';
import { ring as alarm } from '../layers/wildways/alarm';
import type { Giant } from './giant';
import { GIANT } from './all';

type V3 = THREE.Vector3;
const a = V();
/** Something the player can carry about, one at a time, from one place to another. */
export interface Load { id: string; label: string }

/** Where a giant lives: the ground it has worn, whoever keeps an eye on it, and what there is to do about it. */
export class Lair extends SteadPlace {
  readonly id: GiantId; readonly giant: Giant; readonly clock = { value: 0 }; readonly rings: Rings; readonly rocks: THREE.InstancedMesh; readonly kit = new Kit(); beat = 0; readonly hills: Hill[] = []; /** Which way out of here is emptiest. */ away = 0; private roll: Rng; private sir = { name: '', soul: null as ReturnType<Lair['add']> | null, x: 0, z: 0, greeted: false }; /** In the player's arms. */ load: Load | null = null; private late: (() => void)[] = []; 
  constructor(stead: Stead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); this.roll = new Rng(hash32(stead.seed, 0xd1ce)); this.id = giantAt(body.def, stead.nth); this.most = 4; this.away = this.rng.range(0, TAU);
    const o = this.seat.origin, q = this.seat.quat; this.puffs = new CrashFx(c.world, body); this.puffs.dust.setRGB(...this.look.earth); this.puffs.lay(o, q); this.rings = new Rings(c.world, body, o, q, this.ground, c.world.tex.detail, this.clock);
    const stone = this.many(); this.rocks = new THREE.InstancedMesh(boulder(this.look.rock), stone, 8); this.rocks.count = 0; this.rocks.castShadow = true; this.rocks.frustumCulled = false; this.group.add(this.rocks); this.bin.push(this.puffs, this.rings, this.rocks, this.rocks.geometry);
    this.giant = new GIANT[this.id](this); const G = this.giant; this.hits = G.quarry; G.begin(); if (this.did('slain')) G.to('dead'); else if (this.did('gone')) G.to('away'); const grow = G.body.grow(c.world.thrifty);
    // A slice at a time, and the cheap one first: it is there before anybody has walked over.
    const some = () => { const end = performance.now() + (this.far < 400 ? 4 : 2.2); while (performance.now() < end) if (grow.next().done) return; this.soon(some); }; if (G.mood !== 'away') this.later(some); this.camp(); G.build(this.kit); this.later(() => this.trail()); this.finish(this.kit, 0.01);
  }
  /** Has been done here; or is now. */ did(w: string, now = false): boolean { if (now) { this.done(w); if (w === 'friend' || w === 'slain' || w === 'gone') { const B = this.c.bag<Record<string, unknown>>('lairs', () => ({})), all = mendDeeds(B), k = worldKey(this.c, this.body); (all[k] ??= {})[this.stead.id] = w; for (const q in B) delete B[q]; Object.assign(B, all); this.c.keep(); } return true; } return this.has(w); }
  /** Seen to for good or ill. */ get over() { return this.did('friend') || this.did('slain') || this.did('gone'); }
  dice() { return this.roll.next(); }
  say2(t: string, s = '', bad = false) { this.c.say(t, s, bad); }
  dust(x: number, y: number, z: number, n: number, size: number, wild: number, kind: PuffKind = Puff.Dust) { const P = this.puffs!; if (this.far > 900) return; for (let i = 0; i < n; i++) { const q = Math.random() * TAU, r = Math.random(); P.put(kind, x + Math.sin(q) * r * size, y, z + Math.cos(q) * r * size, Math.sin(q) * wild * (0.4 + r), Math.random() * wild * 0.45, Math.cos(q) * wild * (0.4 + r), size, 1.4); } }
  /** Everything with legs or wings for so many metres has somewhere else to be. */ scare(r: number) { this.seat.global(this.giant.x, 0, this.giant.z, a); alarm(a.clone(), r); }
  /** Where a place of the patch is, in planet axes. */ out(x: number, y: number, z: number) { return this.seat.global(x, y, z, V()); }
  offer(key: string, x: number, y: number, z: number, reach: number, label: string, fn: () => void, o: { hold?: number; off?: string | null } = {}) { return this.act(key, x, y, z, reach, label, fn, o); }
  spark(x: number, y: number, z: number, s: number, c: Rgb, k = 0) { this.sparks.push({ x, y, z, s, c, k } as never); }
  lamp(x: number, y: number, z: number, c: Rgb, p: number, r: number) { const l = { x, y, z, c, p, r, far: true }; this.lamps.push(l as never); return l; }
  flame(x: number, y: number, z: number, size: number, smoke = 0.6, steam = false) { const f = { x, y, z, size, smoke, steam }; this.fires.push(f); return f; }
  /** Lamps that come and go have to be handed to the ground again. */ relight() { const was = this.mine, on = this.body.lamps === was; this.lights(); if (on) this.body.lamps = this.mine, (this as unknown as { shown: unknown }).shown = this.mine; }
  slice(fn: () => void) { this.later(fn); }
  plot(list: { x: number; z: number; r: number }[]) { this.clear(list); }
  person(s: Parameters<SteadPlace['add']>[0]) { return this.add(s); }
  part(k: Kit, at: THREE.Object3D = this.group) { return this.mesh(k, at, this.many()); }
  speak(who: { name: string; title: string; at?: V3 | null }, line: string, options: { label: string; note?: string; off?: string; pick(): void }[], bye?: string) { this.say(who, line, options, bye); }
  /** A hill of rock, with a way up it. */
  hill(H: Hill) {
    this.hills.push(H); this.S.reach = Math.max(this.S.reach, Math.hypot(H.x, H.z) + H.R); const base = this.ground(H.x, H.z), k = new Kit(), N = 80, M = 28; this.bases.set(H, base); const g = (x: number, z: number) => Math.max(this.ground(x, z) - 0.4, this.hillTop(H, x, z)), step = () => {
      const E = this.look.earth, R0 = this.look.rock, L = (this.body.def.flora?.leaf ?? E) as Rgb, hue = (x: number, z: number, hx: number, hz: number) => { const steep = clamp((Math.hypot(hx, hz) / 1.2 - 0.55) * 2.2 + 0.3 * Math.sin(x * 0.9 + z * 0.4), 0, 1), w = 0.84 + 0.1 * Math.sin(x * 0.53 + Math.sin(z * 0.31) * 2) + 0.1 * Math.sin(z * 0.71 + x * 0.2), g0 = 0.55 + 0.35 * Math.sin(x * 0.17) * Math.sin(z * 0.13 + 1); k.mat([0, 1, 2].map((i) => ((E[i]! * (1 - g0) + L[i]! * g0) * (1 - steep) + (R0[i]! * 1.25 + 0.03) * steep) * w) as Rgb, K.leaf); }; const ids: number[][] = []; for (let j = 0; j <= M; j++) { const r = H.R * Math.pow(j / M, 0.8), row: number[] = []; for (let i = 0; i <= N; i++) { const q = (i / N) * TAU, x = H.x + Math.sin(q) * r, z = H.z + Math.cos(q) * r, e = 0.6, hx = g(x + e, z) - g(x - e, z), hz = g(x, z + e) - g(x, z - e); hue(x, z, hx, hz); row.push(k.vert(x, g(x, z), z, -hx, 2 * e, -hz, x, z)); } ids.push(row); }
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = ids[j]![i]!, q = ids[j]![i + 1]!, r = ids[j + 1]![i + 1]!, s = ids[j + 1]![i]!; k.face(p, s, r); k.face(p, r, q); }
    }; this.later(step); this.later(() => { const m = this.mesh(k, this.group, this.many()); m.receiveShadow = true; }); this.clear([{ x: H.x, z: H.z, r: H.R }]);
  }
  private bases = new Map<Hill, number>();
  hillTop(H: Hill, x: number, z: number) { const h = hillAt(H, x, z); return h > 0 ? (this.bases.get(H) ?? 0) + h : -1e9; }
  /** The ground, hills and all. */ land(x: number, z: number) { let g = this.ground(x, z); for (const H of this.hills) if (Math.hypot(x - H.x, z - H.z) < H.R) g = Math.max(g, this.hillTop(H, x, z)); return g; }

  readonly hilly = (x: number, z: number) => this.land(x, z);

  // ---- Whoever keeps an eye on it
  /** Level ground to put something on, about so far out, nearest to a bearing. */
  level(r: number, way: number, wide = 6): { x: number; z: number } { let best = { x: Math.sin(way) * r, z: Math.cos(way) * r }, cost = 1e9; for (let i = 0; i < 14; i++) { const q = way + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.16, x = Math.sin(q) * r, z = Math.cos(q) * r, h = this.ground(x, z), k = Math.abs(this.ground(x + wide, z) - h) + Math.abs(this.ground(x - wide, z) - h) + Math.abs(this.ground(x, z + wide) - h) + Math.abs(this.ground(x, z - wide) - h) + i * 0.12 + (this.body.def.ocean && h + this.site.h < 1 ? 50 : 0); if (k < cost) { cost = k; best = { x, z }; } } return best; }
  private camp() {
    const r = this.rng, at = this.level(148, this.c.feet || this.far < 1e8 ? Math.atan2(this.me.x, this.me.z) : r.range(0, TAU), 7), k = this.kit, face = Math.atan2(-at.x, -at.z), air = !!this.body.def.atmosphere, put = (kind: Prop['k'], u: number, v: number, t = 0): Prop => ({ k: kind, x: at.x + Math.cos(face) * u + Math.sin(face) * v, z: at.z - Math.sin(face) * u + Math.cos(face) * v, r: face + t, seed: r.seed(), n: 0 });
    const props = [put(air ? 'ridge' : 'dome', -4.6, -3.2, 0.5), put(air ? 'fire' : 'heater', 0, 0), put('bench', 1.9, -1.4, 0.6), put('crate', -2.1, -3.6, 0.2), put('table', 3.9, -2.9, -0.4), put('mast', -7, 1.4), put('lamp', 5.2, 1.6)];
    for (const p of props) solidify(this.S, p, this.ground); this.drawAll(k, props, true); this.clear([{ x: at.x, z: at.z, r: 9 }]); const f = props[1]!; if (air) this.fires.push({ x: f.x, y: this.ground(f.x, f.z) + 0.2, z: f.z, size: 0.7, smoke: 0.5, spit: 0.06 });
    // A glass on a stand, pointed at what there is to look at.
    const g = put('crate', 1.2, 4.2), y = this.ground(g.x, g.z); k.at(g.x, y, g.z, () => { k.mat([0.2, 0.14, 0.08], K.leaf); for (let i = 0; i < 3; i++) { const q = i * 2.094 + 0.4; k.rod([Math.sin(q) * 0.45, 0, Math.cos(q) * 0.45], [0, 1.25, 0], 0.028, 5); } k.mat([0.5, 0.34, 0.12], K.metal).rod([0, 1.22, -0.4], [0, 1.52, 0.75], 0.05, 9, 0.075, true); }, face); this.glass = { x: g.x, z: g.z };
    const s = put('crate', -1.5, 2.1), people = this.stead.town ? null : r.pick(PEOPLE_IDS); this.sir.name = `${properName(r)}`; this.sir.x = s.x; this.sir.z = s.z; this.sir.soul = this.add({ pos: V(s.x, this.ground(s.x, s.z), s.z), face: V(Math.sin(face), 0, Math.cos(face)), seed: r.seed(), ...(people ? { cast: kinCast(people) } : {}), onHurt: () => { if (this.sir.soul) { this.sir.soul.hp = 60; this.c.shout(this.sir.name, 'Not me! Not me! I only watch!'); } } });
  }
  private glass = { x: 0, z: 0 };
  /** Footprints, as far apart as it is large, from the camp to where it lives. */
  private trail() {
    const k = new Kit(), s = this.giant.body.size, step = s * 1.1, [x0, z0] = [this.sir.x * 1.5, this.sir.z * 1.5], L = Math.hypot(x0, z0), ux = -x0 / L, uz = -z0 / L, e = this.look.earth, dark: Rgb = [e[0] * 0.3, e[1] * 0.3, e[2] * 0.32], pale: Rgb = [e[0] * 1.1, e[1] * 1.1, e[2] * 1.1], R = clamp(s * 0.17, 0.9, 2.6); let n = 0;
    const one = (x: number, z: number, side: number) => { const N = 14, r = [0, 0.82, 1.16, 1.5], h = [0.05, 0.06, 0.05 + R * 0.13, -0.15], ring: number[][] = []; for (let j = 0; j < 4; j++) { k.mat(j < 2 ? dark : pale, K.leaf); ring.push(Array.from({ length: N }, (_, i) => { const q = (i / N) * TAU, toe = 1 + (Math.cos(q * 1) > 0.2 ? 0.16 * Math.cos(q * 5) : 0), rr = R * r[j]! * toe, px = x + Math.sin(q + side) * rr, pz = z + Math.cos(q + side) * rr; return k.vert(px, this.ground(px, pz) + h[j]!, pz, j === 2 ? Math.sin(q + side) * 0.4 : 0, 1, j === 2 ? Math.cos(q + side) * 0.4 : 0, px, pz); })); } for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const q = (i + 1) % N, A = ring[j]!, B = ring[j + 1]!; k.face(A[i]!, B[i]!, B[q]!); k.face(A[i]!, B[q]!, A[q]!); } };
    const bare: { x: number; z: number; r: number }[] = [], head = Math.atan2(ux, uz), some = () => { for (let j = 0; j < 2; j++) { const t = n * step * 0.55, side = n % 2 ? 1 : -1; if (t > L * 0.93 || n > 54) { if (k.nv) this.mesh(k, this.group, this.many(), false); this.clear(bare); return; } const w = Math.sin(t * 0.03) * 12, x = x0 + ux * t + uz * (side * s * 0.36 + w), z = z0 + uz * t - ux * (side * s * 0.36 + w); one(x, z, head); n++; if (n % 3 === 1) bare.push({ x, z, r: R * 2.1 }); else bare.push({ x, z, r: R * 1.35 }); } this.soon(some); }; some();
  }
  /** What comes of it, for the places round about that knew it by name. */
  private word(n: number) { let k = 0; for (const s of this.c.steads()) if (HOMES.has(s.kind) && k < 3) { k++; regardOf(this.c, s, this.body).add(n); } }

  // ---- How it ends, one way or another
  befriend(line: string) { if (this.did('friend')) return; this.did('met', true); this.did('friend', true); this.c.audio.discover(); this.c.announce(this.stead.name, 'It knows you now'); this.then(5, () => this.c.say(line, 'Whistle with Y anywhere near here and it will come.')); this.then(13, () => this.c.found(this.site, `${this.stead.name}, ${this.giant.words.kind}, knows you`), true); this.word(8); }
  /** One thing at a time: said a little later, and, if it has to be, on the way out. */ private soonSaid: { t: number; fn(): void; must: boolean }[] = [];
  private then(t: number, fn: () => void, must = false) { this.soonSaid.push({ t, fn, must }); }
  broken() { this.word(-6); }
  beaten() { this.c.say(`${this.stead.name} is down`, 'It cannot fight any more. Go to its head and decide, or walk away.'); }
  private spare() { this.giant.to('leaving'); this.did('met', true); this.c.say(`You let ${this.stead.name} go`, 'It is leaving this place. It will not come back.'); this.word(-4); this.scare(800); }
  private kill() { this.giant.slay(); this.did('met', true); this.did('slain', true); this.c.found(this.site, `${this.stead.name}, ${this.giant.words.kind}. Killed`); this.c.announce(this.stead.name, 'There was only one'); this.word(-15); this.c.life?.startle(this.out(this.giant.x, 0, this.giant.z), 900); }
  private trophy() { const w = this.giant.words; this.did('trophy', true); this.c.loot(this.site, 'hoard', 91, w.trophy); const B = this.c.bag<{ list?: string[] }>('trophies', () => ({ list: [] })), l = (B.list ??= []); l.push(`${w.trophy} of ${this.stead.name}`); if (l.length > 24) l.shift(); this.c.keep(); this.c.read(w.trophy, w.trophySay); }

  // ---- The keeper
  private talk() {
    const w = this.giant.words, n = this.stead.name, t = `Watches ${n}`, who = { name: this.sir.name, title: t, at: this.sir.soul?.pos ?? null }, c = this.c, C = this.culture; const ask = (line: string) => { const o = this.over ? [] : [{ label: `What is ${n}?`, pick: () => ask(w.what) }, { label: 'How do I get near it?', pick: () => ask(w.near) }, { label: 'Does it want something?', pick: () => { this.did('told', true); ask(w.want); } }, { label: 'Has anybody ever fought it?', pick: () => ask(w.fight) }]; this.speak(who, line, [...o, { label: 'May I wait by your fire?', note: 'Sit until the light changes', pick: () => { c.talk.close(); this.sit(); } }, { label: 'Ask about the country round here', pick: () => ask(`${C.saying[this.roll.int(0, C.saying.length - 1)]} That is what they say down there. ${C.tale}`) }]); };
    ask(this.did('slain') ? w.slain : this.did('gone') ? w.gone : this.did('friend') ? w.friend : this.did('heard') ? `${C.hello} It is still there, if that is what you came to ask.` : w.hail); this.did('heard', true);
  }
  /** Until dusk, or until dawn. */
  sit() { const h = this.hour, to = h > 5.5 && h < 18.6 ? 19 : 6.6, d = ((to - h + 24) % 24) / 24 * this.body.def.day; this.c.rest(d); this.giant.rested(d); this.c.say(to === 19 ? 'The sun has gone down' : 'The sun is coming up', ''); this.c.audio.blip(); }

  acts(): Act[] {
    const o: Act[] = [], G = this.giant; if (this.far > 700 || !this.c.feet) return o; const s = this.sir, p = s.soul!.pos;
    if (Math.hypot(this.me.x - p.x, this.me.z - p.z) < 5) o.push(this.act('talk', p.x, p.y + 1, p.z, 2.8, `Talk to ${s.name}`, () => this.talk())); if (Math.hypot(this.me.x - this.glass.x, this.me.z - this.glass.z) < 4 && G.able) o.push(this.act('glass', this.glass.x, this.ground(this.glass.x, this.glass.z) + 1, this.glass.z, 2.2, `Look at ${this.stead.name} through the glass`, () => { this.did('seen', true); this.c.read(this.stead.name, `${G.words.kind[0]!.toUpperCase()}${G.words.kind.slice(1)}. About ${Math.round(G.long)} metres.\n\n${G.words.what}\n\nJust now: ${G.state()}.`); }));
    // At the neck, a few steps behind the head: the middle of a big one is farther in than anybody can walk.
    const h = G.nose, L = Math.hypot(G.x - h.x, G.z - h.z), kx = L > 2 ? ((G.x - h.x) / L) * 7 : 6, kz = L > 2 ? ((G.z - h.z) / L) * 7 : 0; if (G.mood === 'beaten' && Math.hypot(this.me.x - h.x, this.me.z - h.z) < 22) o.push(this.act('spare', h.x, h.y, h.z, 24, 'Let it go', () => this.spare(), { hold: 0.8 }), this.act('kill', h.x + kx, h.y + 3, h.z + kz, 24, 'Kill it', () => this.kill(), { hold: 2.5 }));
    if (G.mood === 'dead' && !this.did('trophy') && Math.hypot(this.me.x - h.x, this.me.z - h.z) < 26) o.push(this.act('trophy', h.x, h.y, h.z, 28, `Take ${G.words.trophy.toLowerCase()}`, () => this.trophy(), { hold: 1.5 }));
    if (G.able && G.mood !== 'rage' && G.mood !== 'beaten') { G.acts(o); if (this.did('friend') && G.mood === 'calm' && h.distanceTo(this.me) < 9) o.push(this.act('pat', h.x, h.y, h.z, 7, `Lay a hand on ${this.stead.name}`, () => { this.c.audio.purr(); G.flinch = 0.2; this.c.say(this.roll.pick(['It breathes out. Your hair stands up', 'It is warmer than you thought', 'It holds very still, so as not to knock you over', 'Something in there is humming']), ''); })); } else if (!G.able) G.after(o); if (this.load && !o.some((q) => q.key.endsWith('there'))) o.push(this.act('drop', this.me.x, this.me.y, this.me.z, 1.2, `Put down ${this.load.label}`, () => { this.load = null; this.c.audio.rap('soft', 1, 0.5); })); return o;
  }
  override update(dt: number, c: Ctx) { super.update(dt, c); }
  tick(dt: number) {
    EARS.add(this.ear); this.beat++; this.clock.value = (this.clock.value + dt) % 36000; const G = this.giant, c = this.c; if (this.far > 2600 && this.beat % 4) return; G.tick(Math.min(dt, 0.1)); this.rings.update((this.u.uDim!.value as THREE.Color).r);
    if (this.fires.length === 0) this.puffs!.update(dt, this.body.def.gravity); for (const f of this.late.splice(0)) f(); if (this.soonSaid.length) { for (const q of this.soonSaid) if ((q.t -= dt) <= 0) q.fn(); this.soonSaid = this.soonSaid.filter((q) => q.t > 0); }
    if (!c.feet || c.room) return; if (!this.sir.greeted && this.sir.soul && this.me.distanceTo(this.sir.soul.pos) < 16) { this.sir.greeted = true; if (!this.did('heard')) c.shout(this.sir.name, G.words.hail.split(/(?<=[.!?]) /)[0]!); }
    if (this.did('friend') && G.able && c.free && c.input.pressed('KeyY') && G.mood === 'calm' && this.far < 2000) { const h = G.whistled(); if (h) { G.voice(1); c.say(`${this.stead.name} heard you`, typeof h === 'string' ? h : G.gap > 60 ? 'It is coming.' : ''); } }
  }
  sights(): Sight[] {
    const o: Sight[] = [], G = this.giant; if (this.far > 900) return o; G.sights(o); if (G.able && !G.rider) { const h = a.copy(G.nose), m = G.gap; if (m < 420) o.push({ key: `${this.site.id}/it`, pos: this.out(h.x, h.y + G.body.size * 0.5 + 2, h.z), label: this.stead.name, sub: G.mood === 'rage' || G.mood === 'dazed' ? `Angry, ${Math.ceil((G.hp / G.most) * 100)}%` : G.state() }); }
    return o;
  }
  private motes = Array.from({ length: 70 }, () => ({ x: 0, y: 0, z: 0, t: -99 })); private mote = 0;
  /** Something that hangs in the air and glows for a while. */ glimmer(x: number, y: number, z: number) { const m = this.motes[(this.mote = (this.mote + 1) % this.motes.length)]!; m.x = x; m.y = y; m.z = z; m.t = this.clock.value; }
  protected override twinkle(g: Glints, k: number) { this.giant.shine?.(g, k); const c = this.giant.body.shape.hide.glow, t = this.clock.value; for (const m of this.motes) { const a = (t - m.t) / 7; if (a < 0 || a > 1) continue; const q = (1 - a) * (1 - a) * k * (0.7 + 0.3 * Math.sin(m.x * 3 + t * 4)); g.add(m.x + Math.sin(t * 0.5 + m.z) * a, m.y - a * 7, m.z, 0.7 + a, c[0] * q, c[1] * q, c[2] * q); } }
  override collide(p: V3, r: number) { super.collide(p, r); if (this.far > 700) return; this.seat.local(p, a); if (this.giant.collide(a, r)) this.seat.global(a.x, a.y, a.z, p); }
  override floor(p: V3) { let f = super.floor(p); if (this.far > 700) return f; this.seat.local(p, a); const x = a.x, y = a.y, z = a.z; f = Math.max(f, this.giant.floor(a.set(x, y, z)) + this.site.h); for (const H of this.hills) if (Math.hypot(x - H.x, z - H.z) < H.R) { const h = this.hillTop(H, x, z); if (y > h - 2.5) f = Math.max(f, h + this.site.h); } return f; }
  override ceiling(p: V3) { let f = super.ceiling(p); if (this.far < 700) { this.seat.local(p, a); f = Math.min(f, this.giant.ceiling(a) + this.site.h); } return f; }
  override blocked(p: V3) { if (super.blocked(p)) return true; if (this.far > 700) return false; this.seat.local(p, a); for (const H of this.hills) if (a.y < this.hillTop(H, a.x, a.z) + 0.2) return true; return this.giant.blocked(a); }
  scan(): string | null { const G = this.giant; if (this.far > 900 || !G.able) return null; this.did('seen', true); return `${this.stead.name}, ${G.words.kind}. ${Math.round(G.long)} metres. ${G.state()[0]!.toUpperCase()}${G.state().slice(1)}`; }
  private ear = () => this.did('friend') && this.giant.able && this.giant.mood === 'calm' && this.far < 2000;
  override dispose() { for (const q of this.soonSaid) if (q.must) q.fn(); EARS.delete(this.ear); this.giant.dispose(); if (this.c.riding?.id === 'giant') this.c.dismount(); super.dispose(); }
}
function boulder(c: Rgb) { const k = new Kit(); k.mat([c[0] + 0.05, c[1] + 0.05, c[2] + 0.05], K.leaf); const p: Prof[] = [[0.01, -1], [0.7, -0.75], [1, -0.1], [0.85, 0.55], [0.01, 0.95]]; k.lathe(p, 7, { flat: true }); return k.build(); }
