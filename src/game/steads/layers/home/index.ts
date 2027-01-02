import * as THREE from 'three';
import { hash32, Rng } from '../../../../core/rng';
import type { PlanetBody } from '../../../../render/planet';
import { Seat } from '../../../../render/seat';
import { cultureOf } from '../../../../universe/culture';
import { BEDS, DOES, cropsOf, START, freshBag, freshLife, gather, grown, mendBag, plotBy, priceFor, recipesOf, specOf, wildOf, type HomeBag, type Life, type Piece } from '../../../../universe/dwelling';
import { ARCS, NOTES } from '../../../../universe/dwelling-ties';
import { nearest } from '../../../../universe/economy-routes';
import { tracksOf } from '../../economy';
import { ITEM } from '../../../../universe/items';
import { HOMES, peopled, type Stead } from '../../../../universe/steads';
import { GAMES } from '../../../../universe/village-games';
import { openMaterial } from '../../../../render/openkit';
import { hullUniforms, livery } from '../../../../render/stationkit';
import { HEARTHS } from '../../../ranch';
import { bless } from '../../../places/boons';
import { feastSoon, news, sleepOn } from '../../economy';
import { LOTS, hourAt, type Act, type Ctx, type Layer, type WorldLayer } from '../../kit';
import { regardOf, worldKey } from '../../regard';
import { rollOf } from '../../roll';
import { fishFrom } from '../seaways/api';
import { seas } from '../seaways/sealife';
import { Album } from './album';
import { LODGINGS, type Lodging } from './addresses';
import { HomePlace, curios } from './house';
import { Player } from './music';
import { AT_HEAD } from '../../../../ui/atlas';
import { letterbox, shop, thisWorld, type Pastime } from './page';
import { Kite, Stones, shore } from './play';
import { Sit } from './sit';
import { Sky } from './sky';
import { Ties } from './ties';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), g = V(), COAT = { value: new THREE.Vector4(0, 0, 0, 0) };
const big = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** The key for the page, and how near an edge of a place has to be for its house to stand. */
export const KEY = 'Semicolon'; const REACH = 420;
export interface Plot { dir: V3; h: number; turn: number }

/** Somewhere to live, and a reason to stay in: one house by every place people live, what one does in it of an evening, and who comes round. */
export class HomeLayer implements Layer {
  place: HomePlace | null = null; private old: HomePlace | null = null; nearest: Stead | null = null; readonly album: Album; readonly ties: Ties; readonly key: string; private wait = 0; private kept: HomeBag | null = null; private plots = new Map<string, Plot | null>(); private player: Player; private sky: Sky | null = null; private starry: Sit | null = null; private mat: THREE.Material | null = null; private gone = false; private snap: { t: number; what: string; art: boolean } | null = null; private bell = -1; private told = 0;
  constructor(readonly body: PlanetBody, readonly c: Ctx) { this.key = worldKey(c, body); this.album = new Album(c, () => this.bag, () => this.place?.furnish()); this.ties = new Ties(this, body, c); this.player = new Player(c, this.culture); pages.set(body, this); AT_HEAD.add(this.head); HEARTHS.set(body, this.hearth); LOTS.set(body, (s) => this.plot(s)?.dir ?? null); }
  get culture() { return cultureOf(this.body.def); }
  get bag(): HomeBag { const b = this.c.bag<HomeBag>('home', freshBag); if (b !== this.kept) { mendBag(b); this.kept = b; } return b; }
  /** Looked at, it is there; written down, only once there is something in it. */ get life(): Life { return (this.bag.w[this.key] ??= freshLife()); }
  regard(s: Stead) { return regardOf(this.c, s, this.body).n; }
  ask(s: Stead) { return priceFor(s.kind as 'village', this.regard(s)); }
  get fishKnown() { return Object.keys(seas.get(this.body)?.bag.best[this.key] ?? {}).length; }
  span(secs: number) { const d = this.body.def.day, h = (secs / d) * 24; return h < 1.5 ? 'an hour' : h < 24 ? `${Math.round(h)} hours` : h < 36 ? 'a day' : `${Math.round(h / 24)} days`; }
  ripe() { const H = this.life.home; if (!H) return 0; const cr = this.crops; return H.g.filter((q) => q && grown(q, cr, this.c.deals.p.clock, this.body.def.day) >= 1).length; }
  private get crops() { return (this.cr ??= cropsFor(this.body)); } private cr: ReturnType<typeof cropsFor> | null = null;
  changed() { this.place?.furnish(); }

  // ---- Where it stands

  private plot(s: Stead): Plot | null {
    const had = this.plots.get(s.id); if (had !== undefined) return had; const b = this.body, seat = new Seat(b, s.dir, s.h, s.turn), T = b.terrain!, others = this.c.around(900), near = V().copy(s.dir), roads = (tracksOf(b)?.list ?? []).filter((t) => nearest(t, near, b.def.radius).d < s.radius + 120), p = V(), lay = plotBy(s.radius, s.seed, seat.ground, b.def.ocean ? 1.6 - s.h : -1e9, (x, z) => { const q = seat.global(x, 0, z, p), u = a.copy(q).normalize(); let k = T.cityAt(u.x, u.y, u.z, 1.06) ? 40 : 0; for (const o of others) { const d = o.dir.distanceTo(u) * b.def.radius; if (d < o.radius + 26) k += 12; } for (const t of roads) { const m = nearest(t, u, b.def.radius); if (m.d < 15) k += 20; for (const e of [t.at[0]!, t.at[t.at.length - 1]!]) if (Math.hypot(e.x - u.x, e.y - u.y, e.z - u.z) * b.def.radius < 38) k += 30; } return k; }, s.kind === 'harbour');
    if (!lay) { this.plots.set(s.id, null); return null; } const dir = seat.global(lay.x, 0, lay.z, V()).normalize(), h = b.heightAt(dir), to = new Seat(b, dir, h, 0), c = V(), best = { t: -Math.PI / 2, k: -9 }, home = to.local(a.copy(s.dir).setLength(b.def.radius + s.h), c), toward = Math.atan2(home.x, home.z);
    // The porch looks at the sunset, or as near it as does not put the neighbours' washing in the way.
    for (const t of [-Math.PI / 2, -Math.PI / 2 + 0.55, -Math.PI / 2 - 0.55]) { const off = Math.abs(Math.atan2(Math.sin(t - toward), Math.cos(t - toward))), k = Math.min(off, 1.2) - Math.abs(t + Math.PI / 2) * 0.5; if (k > best.k) { best.k = k; best.t = t; } } const P = { dir, h, turn: best.t }; this.plots.set(s.id, P); return P;
  }
  private look() {
    const c = this.c, b = this.body, roll = rollOf(b); if (!roll.all) return; const n = c.near, R = b.def.radius; if (n.length() - R > 1500) { this.nearest = null; this.take(null); return; } const lodging = LODGINGS.get(b)?.(a.copy(n).normalize()) ?? null, s = lodging?.stead ?? roll.near(n).find((q) => HOMES.has(q.kind)) ?? null; this.lodging = lodging; this.nearest = s; const d = s ? s.dir.distanceTo(a.copy(n).normalize()) * R - s.radius : 1e9;
    if (this.place && (this.place.stead !== s ? true : d > REACH + 300)) this.take(null); if (s && !this.place && d < REACH) { const T = tracksOf(b); if (lodging) { this.take(lodging.make(b, c, this)); return; } if (T && !T.done) { T.work(1); return; } const p = this.plot(s); if (p) this.take(new HomePlace(s, p.dir, p.h, p.turn, b, c, this)); }
  }
  private lodging: Lodging | null = null; private take(p: HomePlace | null) { const o = this.place; this.place = p; if (o) { this.c.touch.loose.clear(o); o.dispose(); } }
  /** The same house, put up again with something about it changed. The old one stands until the new one does. */
  rebuild() { const o = this.place; if (!o) return; if (this.old) this.old.dispose(); this.old = o; this.place = this.lodging?.stead === o.stead ? this.lodging.make(this.body, this.c, this) : new HomePlace(o.stead, o.site.dir, o.site.h, o.site.turn, this.body, this.c, this); this.place.group.visible = false; }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    if (this.gone) return; if ((this.wait -= dt) < 0) { this.wait = 0.7; this.look(); }
    const N = this.place; if (this.old) { this.old.update(dt, c); N?.update(dt, c); if (N) N.group.visible = false; if (!N || N.built) { this.old.dispose(); this.old = null; } } else N?.update(dt, c);
    this.ties.update(dt); this.player.update(dt); this.linger(dt, c);
    if (this.starry?.on && this.sky) this.sky.draw(dt, this.life.sky, (f) => { c.audio.chime(79, 0.7, 2.5); c.say(big(f.name), `${this.life.sky.length} of ${this.sky!.figures.length} found`); c.keep(); if (this.life.sky.length === this.sky!.figures.length) c.announce('The whole sky', `You know it as the ${this.culture.all} do`, 5); });
    if (this.snap && (this.snap.t -= dt) < 0) { const s = this.snap; this.snap = null; c.audio.blip(); this.album.take(s.what, this.key, s.art); }
    if (c.free && !c.room && c.feet && c.input.pressed(KEY) && !c.talk.isOpen) this.open();
    if (N?.mine1) this.daily(N);
    if (!this.bag.told.includes('key') && c.feet && c.free && N && N.far < 120 && N.built && (this.told += dt) > 4) { this.bag.told.push('key'); c.keep(); c.say('There is an empty house here', 'Press ; to see your life on this world, and things to do.'); }
  }
  /** What comes round once a day: the post, and the bell. */
  private daily(N: HomePlace) {
    const c = this.c, L = this.life, day = Math.floor(c.time / this.body.def.day); if (L.vote === 2 && N.far < 260) { const h = N.hour, now = h >= 18 && h < 18.5 ? day : -1; if (now >= 0 && this.bell !== day) { this.bell = day; for (let i = 0; i < 5; i++) setTimeout(() => { if (!this.gone) c.audio.chime(55, Math.max(0.1, 1 - N.far / 260), 4); }, i * 1700); } }
    if (L.day === day) return; const first = L.day < 0, r = new Rng(hash32(this.culture.seed, day, 0x9057)), clock = Math.round(c.deals.p.clock), put = (from: string, text: string) => { L.post.push({ from, text, at: clock }); }; L.day = day;
    if (first) put(N.stead.name, 'Welcome. The roof is sound and the chimney is mostly sound. Milk comes when it comes. Nobody locks anything, but everybody knocks.'); else {
      const pals = Object.values(L.pals).filter((p) => p[0] > 1); if (pals.length && r.chance(0.6)) { const p = r.pick(pals), A = ARCS[p[3]]; if (A) put(p[2], r.pick(A.letters)); } const f = feastSoon(c, this.body); if (f > 0.5 && f < 1.6) put(`Everybody at ${N.stead.name}`, `${big(this.culture.feast.name)} is tomorrow. ${this.culture.feast.what} There is a place for you.`); const n = news(c, this.body); if (n.length && r.chance(0.35)) put('The news, such as it is', r.pick(n).text); if (!pals.length && r.chance(0.5)) put(N.stead.name, r.pick(NOTES));
    } if (L.post.length > 14) L.post.splice(0, L.post.length - 14); c.keep(); if (N.far < 60 && L.post.some((p) => !p.read)) c.say('There is something in your letterbox');
  }

  // ---- Buying it

  offer(H: HomePlace) {
    const c = this.c, L = this.life, n = H.price, had = L.home, C = this.culture, who = { name: H.stead.name, title: 'The board by the gate' }, warm = this.regard(H.stead), line = H.ad ?? (n ? `This house is empty. Hearth, larder, porch, six beds, and the evening sun. ${warm >= 25 ? `For you, ${n.toLocaleString('en')} credits.` : `${n.toLocaleString('en')} credits, and less for people we know.`}` : 'This house is empty, and that is silly, because you have no house. Take it. We are not discussing it.');
    c.talk.open({ ...who, line: had ? `${line} You have a house on this world already. If you move, your things come with you.` : line, options: [{ label: n ? 'Buy it' : 'Say yes', note: n ? `${n.toLocaleString('en')} credits` : `From everybody in ${H.stead.name}`, off: c.deals.p.credits < n ? `You have ${Math.floor(c.deals.p.credits).toLocaleString('en')} credits` : undefined, pick: () => {
      c.talk.close(); if (n) c.deals.earn(-n); c.audio.coin(); L.home = { s: H.stead.id, at: Math.round(c.deals.p.clock), f: had ? had.f : START.map((p) => ({ ...p })), g: Array.from({ length: BEDS }, () => null) }; regardOf(c, H.stead, this.body).add(n ? 4 : 2); c.housed(this.body, H.stead, H.called); c.keep(); this.rebuild(); c.audio.chime(67, 0.8, 3); c.announce('You live here now', `${H.what}, on ${C.home}. It is under Places, among yours.`, 7);
    } }, { label: 'Look round first', pick: () => c.talk.close() }] });
  }
  shop(H: HomePlace) { this.c.sheet.open(shop(this, H)); } letters() { this.c.sheet.open(letterbox(this)); } open() { this.c.sheet.open(thisWorld(this)); }

  // ---- The garden and the kitchen

  sow(H: HomePlace, i: number) { const c = this.c, h = H.mine1; if (!h) return; c.talk.open({ name: 'Your garden', title: 'Seed from the neighbours', line: h.g.some(Boolean) ? 'What goes in this one?' : 'Six beds, and good earth. What comes up here comes up by itself, and waits for you when it is ready.', options: [...H.crops.map((k, n) => ({ label: big(k.name), note: `${big(k.what)}. ${k.days === 1 ? 'One day' : `${k.days} days`}`, pick: () => { c.talk.close(); h.g[i] = [n, Math.round(c.deals.p.clock)]; c.keep(); c.audio.rap('soft', 0.6, 0.6); H.plant(); } })), { label: 'Leave it empty', pick: () => c.talk.close() }] }); }
  reap(H: HomePlace, i: number) { const c = this.c, h = H.mine1, q = h?.g[i], L = this.life; if (!h || !q) return; const k = H.crops[q[0]] ?? H.crops[0]!, key = `c${q[0]}`; h.g[i] = null; L.larder[key] = (L.larder[key] ?? 0) + k.give; c.keep(); c.audio.rap('soft', 0.7, 0.9); c.say(`${big(k.name)} x${k.give}`, 'In your larder'); H.plant(); }
  larder(H: HomePlace) {
    const c = this.c, L = this.life, C = this.culture, names = Object.entries(L.larder).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k[0] === 'c' ? H.crops[+k.slice(1)]?.name : C.dishes[+k.slice(1)]?.name}`), dish = Object.keys(L.larder).filter((k) => k[0] === 'd' && L.larder[k]! > 0);
    c.talk.open({ name: 'Your larder', title: '', line: names.length ? `${big(names.join(', '))}. Nothing in here spoils. Nobody knows why, and nobody asks.` : 'Shelves, a jar with something in it that was here before you, and room for a good deal more.', options: [...dish.slice(0, 5).map((k) => { const D = C.dishes[+k.slice(1)]!; return { label: `Eat some ${D.name}`, note: DOES[D.kind].what, pick: () => { L.larder[k]!--; if (!L.larder[k]) delete L.larder[k]; c.keep(); c.talk.close(); this.eat(+k.slice(1)); } }; }), { label: 'Shut the door', pick: () => c.talk.close() }] });
  }
  private eat(i: number, tang = '') { const c = this.c, D = this.culture.dishes[i]!, E = DOES[D.kind]; c.audio.munch(); c.armed.kit.hull = 100; c.say(big(D.name), tang || D.what); if (E.boon) bless(c, E.boon); }
  cook(H: HomePlace) {
    const c = this.c, L = this.life, rs = recipesOf(this.culture); c.talk.open({ name: 'Your hearth', title: 'What they eat here', line: L.cooked.length ? 'The pot is hot. What will it be?' : 'There are four things they make here, chalked on the chimney by whoever had the house before. The larder and your pack are both to hand, and what you pick out of doors goes in as well.', options: [...rs.map((r) => { const got = gather(r, L.larder, c.pack.all, H.crops); return { label: big(r.dish.name), note: 'lack' in got ? undefined : `With ${listed(named(got.from, H.crops))}. ${DOES[r.dish.kind].what}`, off: 'lack' in got ? `It takes ${r.list}. You need ${got.lack}` : undefined, pick: () => {
      if ('lack' in got) return; const W = [...new Set(got.from.flatMap(([w, id]) => (w === 'p' && wildOf(id) ? [wildOf(id)!] : [])))], tang = W.length ? `${big(listed(W.map((q) => q.name.toLowerCase())))} in it: ${W[0]!.taste}` : ''; for (const [w, id] of got.from) { if (w === 'l') { L.larder[id]!--; if (!L.larder[id]) delete L.larder[id]; } else c.pack.take(id, 1); } const k = `d${r.i}`; L.larder[k] = (L.larder[k] ?? 0) + r.makes - 1 + (W.length ? 1 : 0); const fresh = !L.cooked.includes(r.i); if (fresh) L.cooked.push(r.i); c.keep(); c.talk.close(); for (let j = 0; j < 4; j++) setTimeout(() => { if (!this.gone) c.audio.bubbles(3, 0.6); }, j * 420); setTimeout(() => { if (this.gone) return; this.eat(r.i, tang); if (fresh) c.say(L.cooked.length === rs.length ? 'You can cook everything they cook here' : `You can make ${r.dish.name}`, `${r.makes - 1 + (W.length ? 1 : 0)} more in the larder, to eat or to share`); }, 1900);
    } }; }), { label: 'Let it simmer', pick: () => c.talk.close() }] });
  }

  // ---- What one does in it

  private sit(H: HomePlace, p: Piece, o: Partial<ConstructorParameters<typeof Sit>[1]> = {}) { const s = specOf(p.k), deep = p.k === 'bed' ? 0 : 0.02, at = H.spot(p.x + Math.sin(p.r) * deep, 0, p.z + Math.cos(p.r) * deep); return this.c.ride(new Sit(this.body, { at, face: H.facing(p), off: H.beside(p), name: s.name, lapse: true, rock: p.k === 'rocker', eye: p.k === 'armchair' ? 1.15 : 1.2, ...o })); }
  use(H: HomePlace, p: Piece) {
    const c = this.c, L = this.life, C = this.culture;
    switch (specOf(p.k).use) {
      case 'sleep': this.sleep(H, p); break;
      case 'sit': this.sit(H, p); break;
      case 'bath': c.audio.splash(0.5); c.armed.kit.hull = 100; this.sit(H, p, { name: 'Bath', parting: 'Get out', eye: 0.95, face: H.facing(p) }); c.say('Hot', 'Nobody can reach you here.'); break;
      case 'play': this.game(null); break;
      case 'music': this.music(); break;
      case 'star': this.stars(H.spot(p.x, 0, p.z), H.facing(p), H.beside(p)); break;
      case 'clock': { const h = H.hour, f = feastSoon(c, this.body), m = Math.floor((h % 1) * 60); c.say(`${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}, by this world`, Number.isFinite(f) ? `${big(C.feast.name)} ${f <= 0 ? 'is tonight' : f < 1.2 ? 'is tomorrow' : `is in ${Math.round(f)} days`}` : ''); break; }
      case 'fish': { const all = seas.get(this.body)?.angling.fishes ?? [], best = seas.get(this.body)?.bag.best[this.key] ?? {}, got = all.flatMap((f, i) => (best[i] ? [`${f.name}, ${best[i]} kg`] : [])); c.read('Fish you have met here', got.length ? `${got.join('\n')}\n\n${all.length - got.length ? `There are ${all.length - got.length} more kinds in these waters.` : 'That is every kind there is in these waters.'}` : 'None yet. The ones in the tank came with it. They look as if they know something.'); break; }
      case 'read': { const r = new Rng(hash32(C.seed, Math.floor(c.deals.p.clock / 20))), k = r.int(0, 4); if (k === 0) c.read(`A story from ${C.home}`, C.tale); else if (k === 1) c.read('The Householder’s Companion', `${C.saying.join('\n')}\n\n${C.manner}`); else if (k === 2) c.read(`How to play ${C.game.name}`, `${big(C.game.what)}.\n\n${GAMES[C.game.name]?.how ?? ''}`); else if (k === 3) c.read(`What to eat on ${C.home}`, C.dishes.map((d) => `${big(d.name)}: ${d.what}.`).join('\n')); else c.read('A neighbour’s book', L.rites.includes('tale') ? this.ties.tale() : `${big(C.minder.name)}, ${C.minder.what}.\n\nSomebody has written in the margin: ask who is going to be in the next one.`); break; }
      case 'shelf': { const s = curios(c.pack.all); c.read('Your shelf', s.length ? s.map((id) => `${ITEM[id]!.name}${c.pack.count(id) > 1 ? ` x${c.pack.count(id)}` : ''}. ${ITEM[id]!.note}`).join('\n\n') : 'Nothing on it yet. Whatever odd and lovely things you carry home will stand here.'); break; }
      case 'paint': { const S = this.album.all.filter((s) => !s.art).slice(-6).reverse(); if (!S.length) { c.say('You have nothing to paint from', 'Press ; and photograph a view. Then come back to the easel.'); break; } c.talk.open({ name: 'Your easel', title: '', line: 'Which view will you paint?', options: [...S.map((s) => ({ label: s.what, pick: () => { c.talk.close(); const go = () => { c.audio.rap('soft', 0.4, 0.3); this.album.paint(s); }; c.say('You mix a colour', 'It is the wrong one. You mix another.'); setTimeout(() => { if (!this.gone) go(); }, 1500); } })), { label: 'Nothing today', pick: () => c.talk.close() }] }); break; }
      case 'look': { const S = this.album.all, n = H.mine1!.f.filter((q) => q.k === 'picture').indexOf(p), s = S[S.length - 1 - n]; c.say(s ? s.what : 'An empty frame', s ? (s.art ? 'Your own hand' : 'You were there') : 'It will show a view from your album. Press ; and photograph one.'); break; }
      case 'pet': { const b = H.beasts?.all.find((q) => q.kind === 'pet'); if (b) { b.glad = 4; c.audio.beast('chitter', 0.3, 0.3); } const mine = c.deals.p.beasts.list; c.say(mine.length ? `${mine[0]!.name} has slept here` : 'Still warm', mine.length ? 'There is hair everywhere.' : 'Whoever it was has gone to see about a noise.'); break; }
      default: break;
    }
  }
  private sleep(H: HomePlace, p: Piece) { const c = this.c, h = H.hour, to = h > 6.5 && h < 15 ? 18 : 7, hrs = (to - h + 24) % 24 || 24; c.armed.kit.hull = 100; const out = H.beside(p); if (c.walker) { c.walker.pos.copy(out); c.walker.vel.set(0, 0, 0); } sleepOn(c, (hrs / 24) * this.body.def.day); c.audio.chime(64, 0.8, 3); const r = this.ripe(), n = this.life.post.filter((q) => !q.read).length; c.announce(to === 7 ? 'Morning' : 'Evening', to === 7 ? (r ? `${r === 1 ? 'One of the beds is' : `${r} of the beds are`} ready to pick` : n ? 'There is something in your letterbox' : 'Somebody is already up, and singing badly') : 'The light is going gold on the porch', 5); }
  /** The board game they play here, against whoever is on the porch or the oldest neighbour. */
  game(who: string | null) {
    const c = this.c, C = this.culture, G = GAMES[C.game.name], L = this.life; if (!G) return; const name = who ?? this.ties.guests[0]?.v.name ?? 'A neighbour', r = new Rng((Math.random() * 1e9) | 0), s = G.fresh(r), shut = () => c.talk.close(), say = (line: string, options: { label: string; note?: string; pick(): void }[]) => this.ties.tell({ v: { name, trade: C.game.name } as never }, line, options);
    const turn = (said: string) => { const end = G.over(s); if (end !== null) { if (end > 0) { c.audio.confirm(); L.won++; c.keep(); } say(`${said} ${G.show(s)} ${end > 0 ? 'Yours. I was winning until the end, which is the wrong place to stop.' : end < 0 ? 'Mine. Do not take it to heart. I have nothing else.' : 'Nobody’s. The best sort.'}`, [{ label: 'Again', pick: () => this.game(name) }, { label: 'That is enough for tonight', pick: shut }]); return; } say(`${said} ${G.show(s)}`.trim(), [...G.moves(s).slice(0, 8).map((m) => ({ label: m.label, note: m.note, pick: () => { c.audio.rap('wood', 0.7, 0.5); turn(G.play(s, m.id, r)); } })), { label: 'Leave it there', pick: shut }]); };
    turn(L.won ? '' : G.how);
  }
  music() {
    const c = this.c, n = this.ties.guests.filter((q) => q.v.at === q.at).length || (this.ties.near(14)); this.ties.listen(true); this.player.start(n, (notes, knew) => { this.ties.listen(false); if (notes > 12) { this.life.tunes++; if (n && this.nearest) regardOf(c, this.nearest, this.body).add(knew ? 2 : 1); c.keep(); c.say(n ? (knew ? 'They want to know who taught you that' : 'Somebody claps') : 'The room keeps it for a while', ''); } });
  }
  stars(at: V3, face: V3, off: V3) { const c = this.c; this.sky ??= new Sky(c, this.body, this.culture); if (!this.sky.clear) { c.say('There are no stars to see yet', 'Come back when it is dark.'); return; } const s = new Sit(this.body, { at, face, off, name: 'The sky', eyes: true, parting: 'That is enough sky', eye: 1.5, stand: true, pitch: 0.7, top: 1.5, lapse: true, prompts: () => [['', `${this.life.sky.length} of ${this.sky!.figures.length} found. Rest your eyes where the stars gather`]], gone: () => { this.sky?.shut(); this.starry = null; } }); this.starry = s; if (c.ride(s)) this.sky.open(); else this.starry = null; }

  // ---- Wherever one happens to be

  private stuff() { return (this.mat ??= openMaterial(this.body.lit, hullUniforms(this.c.world.tex.detail, livery(null), null), COAT)); }
  /** Everything there is to do for its own sake on the spot where somebody stands. */
  pastimes(): Pastime[] {
    const c = this.c, f = c.feet, W = c.walker, d = this.body.def, out: Pastime[] = []; if (!f || !W || c.room) return [{ label: 'Get out and walk', off: 'You are not on foot', do: () => undefined }]; const at = f.clone(), look = W.look.clone(), sh = shore(this.body, f, look), name = this.nearest && this.nearest.dir.angleTo(f) * d.radius < this.nearest.radius + 120 ? this.nearest.name : d.name, hour = hourAt(this.body, a.copy(f).normalize()), when = hour < 5 || hour > 20 ? 'at night' : hour < 8 ? 'early' : hour < 11 ? 'in the morning' : hour < 15 ? 'at noon' : hour < 17.5 ? 'in the afternoon' : 'in the evening';
    out.push({ label: 'Photograph this view', do: () => { this.snap = { t: 0.12, what: `${name}, ${when}`, art: false }; } }, { label: 'Paint this view', do: () => { this.snap = { t: 0.12, what: `${name}, ${when}`, art: true }; c.say('Hold still', 'This takes a moment.'); } });
    out.push({ label: `Play the ${this.culture.music}`, do: () => this.music() }); this.sky ??= new Sky(c, this.body, this.culture); out.push({ label: 'Look for figures in the stars', off: !this.sky.clear ? 'when it is dark' : W.on.ceiling(f) - W.on.height(f) < 30 ? 'out from under the roof' : null, do: () => this.stars(at, look, at) });
    if (d.atmosphere) out.push({ label: 'Fly a kite', do: () => { const k = new Kite(c, this.body, this.culture, this.stuff(), at, look, () => { if (k.loops > 2) c.say(`${k.loops} loops`, 'Somebody’s child was watching.'); }); c.ride(k.seat); } });
    if (d.ocean && d.atmosphere) { const no = sh ? null : 'at the water’s edge'; out.push({ label: 'Fish', off: seas.get(this.body) ? no : 'nothing lives in this water', do: () => { if (sh) fishFrom(this.body, sh.at, sh.out, 'Shore'); } }, { label: 'Skip stones', off: no, do: () => { if (!sh) return; const s = new Stones(c, this.body, this.stuff(), sh, this.life.skip, (n) => { if (n > this.life.skip) { this.life.skip = n; c.keep(); } }, () => undefined); c.ride(s.seat); } }); }
    if (c.life?.everyone.length) out.push({ label: 'Watch the animals', off: c.life.close.length ? null : 'when some are near', do: () => this.watch(at, look) }); return out;
  }
  /** Keeping still and looking at one of them for long enough to know something about it. */
  private watch(at: V3, look: V3) {
    const c = this.c, L = this.life, s = new Sit(this.body, { at, face: look, off: at, name: 'Keeping still', parting: 'Stand up', eye: 0.95, lapse: false, fov: () => 34, prompts: () => [['', w.who ? `${w.who}: ${'●'.repeat(Math.min(5, Math.floor(w.t)))}${'○'.repeat(Math.max(0, 5 - Math.floor(w.t)))}` : 'Find one and keep your eyes on it']], each: (dt, _k, _c, way) => { const F = c.life?.close ?? []; let best: (typeof F)[number] | null = null, k = 0.985; g.copy(s.pos).addScaledVector(a.copy(s.pos).normalize(), 0.95); for (const q of F) { const d = V().copy(q.w.p).addScaledVector(a, q.h.owner.size * 0.4).sub(g), l = d.length(); if (l < 1) continue; const x = d.dot(way) / l; if (x > k) { k = x; best = q; } } const n = best?.h.owner.name ?? ''; if (n !== w.who) { w.who = n; w.t = 0; } else if (n) { w.t += dt; if (w.t > 5.9 && !L.beasts.includes(n)) { L.beasts.push(n); c.keep(); c.audio.chime(76, 0.6, 2); c.say(`You know the ${n} a little`, (best!.h.owner as { note?: string }).note ?? ''); } } } }), w = { sit: s, t: 0, who: '' }; c.ride(s);
  }

  // ---- For the walker

  private *on() { if (this.old) yield this.old; else if (this.place) yield this.place; }
  acts(f: V3): Act[] { if (this.old || !this.place) return []; const P = this.place, out = P.acts(f); if (!P.holding) for (const q of this.ties.guests) { if (q.v.at !== q.at) continue; const s = this.ties.where(q.v, V()); if (s && s.distanceTo(f) < 2.6) out.push({ key: `guest${q.v.name}`, pos: s.lerp(f, 0.15), reach: 2.6, label: `Talk to ${q.v.name}`, do: () => this.ties.greet(q.v) }); } return out; }
  collide(p: V3, r: number) { for (const o of this.on()) o.collide(p, r); if (this.old && this.place) this.place.collide(p, r); }
  floor(p: V3) { let y = -Infinity; for (const o of [this.old, this.place]) if (o) y = Math.max(y, o.floor(p)); return y; }
  ceiling(p: V3) { let y = Infinity; for (const o of this.on()) y = Math.min(y, o.ceiling(p)); return y; }
  blocked(p: V3) { for (const o of this.on()) if (o.blocked(p)) return true; return false; }
  get indoors() { return !!this.place?.indoors; } get amid() { return !!this.place && this.place.far < 20; }
  sights(f: V3) { const H = this.place; if (!H?.mine1 || H.far < 26 || H.far > 900) return []; const d = H.far; void f; return [{ key: `home${H.stead.id}`, pos: H.spot(0, 7 + d * 0.014, 0), label: 'Home', sub: `${Math.round(d / 10) * 10} m`, css: '#f2c485', edge: true }]; }
  prompts(): [string, string][] { const H = this.place; if (H?.holding) return [['Backspace', H.holding.was ? 'Send it back for half' : 'Send it back']]; return H?.mine1 && H.far < 24 ? [[';', 'This world']] : this.beach > 2 ? [[';', 'Fish, or skip stones']] : []; }
  /** Seconds somebody has stood about at the water’s edge, where there are things to do that nobody would guess at. */ private beach = 0; private stood = V(); private look1 = 0;
  private linger(dt: number, c: Ctx) { const f = c.feet, d = this.body.def; if (!f || c.room || !d.ocean || !d.atmosphere || !c.walker || f.length() - d.radius > 6) { this.beach = 0; return; } if ((this.look1 -= dt) > 0) return; this.look1 = 0.5; if (f.distanceTo(this.stood) > 1.2) { this.stood.copy(f); this.beach = 0; return; } if (this.beach > 2) return; this.beach = shore(this.body, f, c.walker.look) ? this.beach + 0.5 : 0; }
  /** Where tamed beasts may live. */ private hearth = () => (this.place?.mine1 && this.place.built && !this.old ? this.place.spot(0, 0, 0) : null);
  /** The button on the page of places, while one is about on this world. */
  private head = () => this.c.feet && !this.c.room && this.c.walker?.on.body === this.body ? { label: 'This world', title: 'Your home, friends and standing here', go: () => this.open() } : null;
  dispose() { this.gone = true; AT_HEAD.delete(this.head); if (HEARTHS.get(this.body) === this.hearth) HEARTHS.delete(this.body); this.player.stop(); this.sky?.shut(); this.ties.dispose(); this.old?.dispose(); this.old = null; this.take(null); this.mat?.dispose(); if (pages.get(this.body) === this) pages.delete(this.body); }
}
/** What goes in, by name, each once. */
const named = (from: readonly (readonly ['l' | 'p', string])[], crops: readonly { name: string }[]) => { const n = new Map<string, number>(); for (const [w, id] of from) { const k = w === 'l' ? crops[+id.slice(1)]?.name ?? 'greens' : (ITEM[id]?.name ?? 'a fish').toLowerCase(); n.set(k, (n.get(k) ?? 0) + 1); } return [...n].map(([k, m]) => (m > 1 ? `${k} ×${m}` : k)); };
const listed = (l: readonly string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? '');
const cropsFor = (b: PlanetBody) => cropsOf(b.def.seed);
/** Whichever page there is for a world, for the list of places. */
export const pages = new WeakMap<PlanetBody, HomeLayer>();

const layer: WorldLayer = { suits: (d) => peopled(d) || !!d.prime, make: (b, c) => new HomeLayer(b, c) };
export default layer;
