import type * as THREE from 'three';
import type { Rgb } from '../../../../core/math';
import { stand, taxi } from '../../../../render/capital/guide';
import { Plates } from '../../../../render/capital/shophall';
import type { PlanetBody } from '../../../../render/planet';
import { lampLight } from '../../../../render/openkit';
import { Kit, livery } from '../../../../render/stationkit';
import { isPrime } from '../../../../universe/capital';
import { CARD, GAME, SORT, bitOf, freshCard, mendCard, portPlan, purse, sortsOf, type Card, type GameId, type PortPlan } from '../../../../universe/capital/abroad';
import type { CityLayout } from '../../../../universe/citylayout';
import type { Site } from '../../../../universe/sites';
import { TASK, WAYS, openPrime } from '../../../capital/guide/ways';
import type { Act, Ctx, Sight } from '../../../field';
import { OpenPlace, V, type Soul, type V3 } from '../../../places/open';
import { GAMES, type Game } from './games';

export interface Spot { key: string; plan: PortPlan; name: string; dir: THREE.Vector3; h: number; turn: number; L: CityLayout; /** Half the apron each way, and how far out the middles of its pads are. */ deck: { hx: number; hz: number; qx: number; qz: number } }
/** Of the stand's own metres. */ const CAR = { x: 5.8, z: 0.6, a: -0.5 };
const me = V(), sound = new WeakSet<object>(), called = new Set<string>(); interface Frame { x: number; z: number; a: number }
const on = (F: Frame, x: number, y: number, z: number, out: V3) => { const c = Math.cos(F.a), s = Math.sin(F.a); return out.set(F.x + c * x + s * z, y, F.z - s * x + c * z); };
export const cardOf = (c: Pick<Ctx, 'bag'>): Card => { const b = c.bag<Card>('prime-abroad', freshCard); if (!sound.has(b)) { mendCard(b); sound.add(b); } return b; };

/**
 * The edge of a port that a ship on one of its four pads points at, so that it is the first thing one sees on the way out of the door: to one
 * side the stand with somebody in it and a taxi, to the other the game, and the street between them.
 */
export class Port extends OpenPlace {
  protected override most = 8; private host: Soul; private hail = 0; readonly game: Game; /** Where the game is, and the stand. */ readonly G: Frame; readonly H: Frame;
  constructor(readonly spot: Spot, body: PlanetBody, c: Ctx, /** Which of the pads: a sign each way. */ readonly pad: readonly [number, number]) {
    super({ id: `abroad-${spot.key}`, seed: spot.plan.seed, name: spot.name, tier: 1, kind: 'outpost', dir: spot.dir, h: spot.h, turn: spot.turn, aloft: true } as unknown as Site, body, c, livery(null)); const W = spot.plan.who, k = new Kit(), D = spot.deck, [sx, sz] = pad, a = sz > 0 ? Math.PI : 0; /* Clear of the tank and the crates, which stand within nine metres of the middle of a rim. */ this.G = { x: sx * Math.max(19, D.qx - 16), z: sz * (D.hz - 4.5), a }; const H = (this.H = { x: sx * Math.min(D.hx - 7, D.qx + 15), z: sz * Math.min(D.hz - 5, D.qz + 25), a });
    this.later(() => k.at(H.x, 0, H.z, () => { stand(k, W.coat, W.trim); k.at(CAR.x, 0.02, CAR.z, () => taxi(k, W.coat), CAR.a); }, a)); const box = (x: number, z: number, hx: number, hz: number, y1: number, r = 0) => { const p = on(H, x, 0, z, V()); this.S.box({ x: p.x, z: p.z, r: a + r, hx, hz, y0: -1, y1 }); };
    for (const s of [-1, 1]) box(s * 1.3, 0.9, 0.75, 1.15, 1.2); box(0, 1.75, 0.9, 0.4, 1.2); box(0, -1.3, 1.6, 0.7, 2.9); box(CAR.x, CAR.z, 1, 2.3, 1.75, CAR.a);
    const l0 = on(H, 0, 2.5, 0.3, V()), l1 = on(H, CAR.x, 2.1, CAR.z, V()); this.lamps.push({ x: l0.x, y: 2.5, z: l0.z, c: [1, 0.74, 0.42], p: 14, r: 9, far: true }, { x: l1.x, y: 2.1, z: l1.z, c: [1, 0.8, 0.45], p: 6, r: 7 }); /* And one on the front of it, for the face of whoever is in there. */ { const q = on(H, 0, 3.6, 5.2, V()); this.lamps.push({ x: q.x, y: 3.6, z: q.z, c: [1, 0.78, 0.5], p: 22, r: 11, far: true }); const g = on(this.G, 0, 4.2, 5.6, V()); this.lamps.push({ x: g.x, y: 4.2, z: g.z, c: [1, 0.8, 0.54], p: 20, r: 13, far: true }); } this.sparks.push({ x: H.x, y: 6.1, z: H.z, c: [1, 0.72, 0.4], s: 1.1, k: 0 });
    this.host = this.add({ pos: on(H, 0, 0.14, 0.95, V()), face: V(Math.sin(a), 0, Math.cos(a)), seed: spot.plan.seed % 9973, cast: spot.plan.cast, cloth: W.coat, trim: W.trim, hat: 1, spared: true });
    this.game = new GAMES[spot.plan.game](this); this.later(() => k.at(this.G.x, 0, this.G.z, () => this.game.build(k), a)); this.finish(k, 0.05);
    this.later(() => { const P = this.plates(1, 6), name = spot.name.toUpperCase(), dark = W.coat.map((v) => v * 0.35) as unknown as Rgb; for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const q = on(H, Math.sin(r) * 1.3, 4.9, Math.cos(r) * 1.3, V()); P.put([q.x, q.y, q.z], a + r, 2.6, 0.36, name, dark); } const q = on(H, 0, 2.28, 2.5, V()); P.put([q.x, q.y, q.z], a, 2.2, 0.2, 'ASK HERE. TAXIS TO ANYWHERE', dark); const g = this.to(0, this.game.sign[0], this.game.sign[1]); P.put([g.x, g.y, g.z], a, 4.4, 0.55, GAME[spot.plan.game].plate, dark); P.build(1.15); });
  }

  // ---- For the game

  /** The game's own metres to those of the patch. */ to(x: number, y: number, z: number, out = V()) { return on(this.G, x, y, z, out); } get a() { return this.G.a; }
  plates(c: number, r: number) { return new Plates({ group: this.group, own: (t) => { this.bin.push(t); return t; } }, c, r, 1024); }
  solid(x: number, z: number, hx: number, hz: number, h: number, top = false, y0 = -1) { const p = this.to(x, 0, z); this.S.box({ x: p.x, z: p.z, r: this.a, hx, hz, y0, y1: h, top }); }
  lamp(x: number, y: number, z: number, c: Rgb, p: number, r: number) { const q = this.to(x, y, z); this.lamps.push({ x: q.x, y, z: q.z, c, p: p * 2.2, r, far: true }); this.sparks.push({ x: q.x, y, z: q.z, c, s: 0.7, k: 0 }); }
  who(x: number, z: number, a: number, o: Partial<Soul> & { seed: number }, y = 0) { const t = this.a + a; return this.add({ pos: this.to(x, y, z), face: V(Math.sin(t), 0, Math.cos(t)), ...o }); }
  /** Something that moves, at a point of the game's own metres. */ part(draw: (k: Kit) => void, x: number, y: number, z: number) { const k = new Kit(); draw(k); lampLight(k, [{ x: -x, y: 3 - y, z: 1 - z, c: [1, 0.76, 0.45], p: 6, r: 9 }] as never, 0.06, 0, k.nv); const m = this.mesh(k); this.to(x, y, z, m.position); m.rotation.y = this.a; m.userData.at = [x, y, z]; return m; }
  move(m: THREE.Object3D, x: number, y: number, z: number) { this.to(x, y, z, m.position); }
  does(key: string, x: number, y: number, z: number, reach: number, label: string, go: () => void, o: { hold?: number; off?: string | null; first?: boolean } = {}) { const p = this.to(x, y, z); return this.act(key, p.x, p.y, p.z, reach, label, go, o); }
  look_<T extends { x: number; z: number }>(l: readonly T[], within: number): T | null { const q = l.map((t) => { const p = this.to(t.x, 0, t.z); return { x: p.x, z: p.z, t }; }); return this.faced(q, within)?.t ?? null; }
  over(key: string, x: number, y: number, z: number, label: string, sub?: string): Sight { const p = this.to(x, y, z); return { key: `${this.site.id}/${key}`, pos: this.seat.global(p.x, p.y, p.z, V()), label, sub }; }
  /** Metres from the game to the player. */ get off() { return Math.hypot(this.me.x - this.G.x, this.me.z - this.G.z); }
  /** Says something, in the keeper's voice. */ cry(name: string, line: string) { if (!this.c.talk.isOpen) this.c.shout(name, line); }
  pays(n: number) { this.c.deals.earn(n); if (n > 0) this.c.audio.coin(); } has_(n: number) { if (this.c.deals.p.credits >= n) return true; this.c.say('You cannot afford this', `It costs ${n} credits`, true); this.c.audio.deny(); return false; }
  /** It went well: a prize that shrinks as one gets used to it, and somebody here who will know one again. */
  won(id: GameId, pay: number, title: string, sub = '') { const B = cardOf(this.c), n = B.won[id] ?? 0, p = pay ? purse(pay, n) : 0; B.won[id] = n + 1; B.at = [...B.at.filter((q) => q[0] !== this.spot.plan.key), [this.spot.plan.key, id] as [number, GameId]].slice(-24); this.c.keep(); if (p) this.pays(p); this.c.say(title, [sub, p ? `+${p} cr` : ''].filter(Boolean).join('. ')); this.cheer(); }
  private glad = 0; /** Everybody puts an arm up. */ cheer(t = 3) { this.glad = t; for (const s of this.souls) if (s !== this.host && s.pose === 'stand') s.pose = 'wave'; }
  ask(name: string, title: string, line: string, l: { label: string; note?: string; pick(): void }[], bye = 'Not now') { this.say({ name, title, css: '#ffcf87', at: this.seat.global(this.G.x, 0, this.G.z, V()) }, line, l, bye); }

  // ---- Every frame

  tick(dt: number) {
    const c = this.c; this.hail -= dt; if (this.glad > 0 && (this.glad -= dt) <= 0) for (const s of this.souls) if (s.pose === 'wave') s.pose = 'stand';
    if (this.far < 90 && c.feet && c.free && !c.room && !called.has(this.spot.key) && !c.talk.isOpen) { called.add(this.spot.key); this.hail = 7; c.shout(this.spot.plan.who.name, cardOf(c).sorts ? `Another one off the pads! Over here, and I’ll tell you about ${this.spot.name}.` : 'You look new. Over here, under the stripes! I’ll tell you where you are.'); }
    if (this.hail > -1) this.host.pose = this.hail > 0 ? 'wave' : 'stand'; if (this.off < 12 && c.feet) TASK.at = c.time; if (this.far < 200 && !c.room) this.game.step(dt); else this.game.quit();
  }
  goal() { return this.far < 120 && !this.c.room ? this.game.goal() : null; }
  acts(feet: THREE.Vector3): Act[] {
    if (this.far > 110 || this.c.talk.isOpen || !this.ready) return []; this.seat.local(feet, me); const l = this.off < 16 ? this.game.acts() : []; const H = this.H, h = on(H, 0, 1, 1.6, V()), v = on(H, CAR.x, 0.6, CAR.z, V()), d = Math.hypot(me.x - H.x, me.z - H.z), e = Math.hypot(me.x - v.x, me.z - v.z);
    if (e < 2.6) l.push(this.act('taxi', v.x, v.y, v.z, 3.6, 'Get into the taxi', () => this.taxi())); else if (d < 6.2) l.push(this.act('host', h.x, h.y, h.z, 5.4, `Talk to ${this.spot.plan.who.name}`, () => this.talk())); return l;
  }
  sights(feet: THREE.Vector3): Sight[] { if (this.far > 130) return []; const o: Sight[] = [], p = this.seat.global(this.H.x, 3.6, this.H.z, V()), d = p.distanceTo(feet), G = GAME[this.spot.plan.game]; if (d > 8 && d < 110) o.push({ key: this.site.id, pos: p, label: this.spot.plan.who.name, sub: 'Tells you where you are. Taxis' }); if (this.off > 11 && this.off < 110) o.push(this.over('game', 0, this.game.sign[0] + 1, this.game.sign[1], G.name)); else if (this.off <= 11) o.push(...this.game.sights()); return o; }

  // ---- The one at the stand

  private bye() { this.c.talk.close(); }
  private tell(line: string, l: { label: string; note?: string; pick(): void }[], bye = 'Just looking') { this.say({ name: this.spot.plan.who.name, title: `${this.spot.name}, a district of ${SORT[this.spot.plan.sort]}`, css: '#ffcf87', at: this.seat.global(this.H.x, 0, this.H.z, V()) }, line, l, bye); }
  private talk() {
    const c = this.c, P = this.spot.plan, B = cardOf(c), G = GAME[P.game], new_ = !(B.sorts & bitOf(P.sort)), was = B.at.find((q) => q[0] === P.key); if (new_) { B.sorts |= bitOf(P.sort); c.keep(); } const n = sortsOf(B), due = CARD[B.got];
    const line = was ? `Back again! They’re still talking about you at ${G.name.replace(/^T/, 't')}. ${P.says}` : P.says;
    this.tell(line, [...(due && n >= due.at ? [{ label: 'Here is my card', note: `${n} sorts of district stamped. There is something for you`, pick: () => this.prize() }] : []),
      { label: 'What is there to do here?', note: 'Near enough to walk', pick: () => this.what() }, { label: 'Take me somewhere different', note: due && n < due.at ? `By taxi. Your card has ${n} of 8 sorts of district on it` : 'By taxi', pick: () => this.taxi() }]);
  }
  private prize() { const c = this.c, B = cardOf(c), p = CARD[B.got]; if (!p || sortsOf(B) < p.at) return; B.got++; c.keep(); this.pays(p.pay); c.say(p.what, `+${p.pay} cr`); if (p.at === 8) c.loot({ seed: this.spot.plan.seed, tier: 3 }, 'hoard', 8, 'A box from the cab drivers'); const q = CARD[B.got]; this.tell(q ? `The cab drivers pay for that. They like anybody who goes the long way round. At ${q.at} there’s more.` : 'That’s all of them. I’ve never met anybody who had all of them. Most people stop at the one with the ducks.', []); }
  private what() {
    const c = this.c, P = this.spot.plan, G = GAME[P.game], L = this.spot.L, d = this.spot.dir, q = L.quarter(d.x, d.y, d.z, 300), go = (at: V3, name: string) => { this.bye(); WAYS.at?.mark(at, name); c.say(name, 'Marked on the little map'); };
    this.tell(`${G.what}, just over there. After that there are the streets. A lamp over a door means there’s somebody behind the counter${isPrime(L) ? ', and anybody with a board has work by the hour' : ''}.`, [
      { label: G.name, note: 'Beside the pads', pick: () => go(this.seat.global(this.G.x, 0, this.G.z, V()), G.name) },
      ...(q ? [{ label: 'The shops behind the port', note: 'Small shops, and people with something they want done', pick: () => go(V(...q.dir).setLength(c.near.length()), 'The shops behind the port') }] : []),
      ...(isPrime(L) ? [{ label: 'And the Metropole?', note: 'Where he lives. Opens its map', pick: () => { this.bye(); openPrime(c); } }] : [])], 'I’ll look round');
  }
  /** Three ports a few kilometres off, of sorts that are not this one: those not on the card yet before the others. */
  private near_() {
    const { L, dir, plan } = this.spot, R = this.body.def.radius, e = V(0, 1, 0).cross(dir).normalize(), f = V().crossVectors(dir, e), B = cardOf(this.c), seen = new Set([plan.sort]), out: { p: PortPlan; at: V3; name: string; km: number }[] = [];
    const all: { at: V3; km: number }[] = []; for (const k of [1, 2, 3]) for (let i = 0; i < 6 * k; i++) { const t = (i / (6 * k)) * Math.PI * 2 + plan.key, r = k * 6200; all.push({ at: dir.clone().addScaledVector(e, (Math.cos(t) * r) / R).addScaledVector(f, (Math.sin(t) * r) / R).normalize(), km: k * 6.2 }); }
    for (const fresh of [true, false]) for (const q of all) { if (out.length >= 3) break; const c = L.toCell(q.at.x, q.at.y, q.at.z), s = portPlan(L, c.face, c.cx, c.cy); if (seen.has(s.sort) || !!(B.sorts & bitOf(s.sort)) === fresh) continue; const pad = L.pad(q.at.x, q.at.y, q.at.z, 1600); if (!pad) continue; const w = L.toCell(...pad.dir), p = portPlan(L, w.face, w.cx, w.cy); if (seen.has(p.sort)) continue; seen.add(p.sort); out.push({ p, at: V(...pad.dir), name: pad.name.split(' port')[0]!, km: q.km }); }
    return out;
  }
  private taxi() {
    const l = this.near_(), B = cardOf(this.c), cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
    this.tell('Anywhere you like, and your ship comes along behind. The district pays. It’s cheaper than a statue.', [...l.map((q) => ({ label: cap(`${SORT[q.p.sort]}: ${q.name}`), note: `${GAME[q.p.game].name}, ${Math.round(q.km)} km${B.sorts & bitOf(q.p.sort) ? '' : '. Not on your card yet'}`, pick: () => { this.bye(); this.c.audio.confirm(); WAYS.at?.land(this.body, q.at, `${q.name} port`); } })), ...(isPrime(this.spot.L) ? [{ label: 'The Metropole', note: 'Point at the map', pick: () => { this.bye(); openPrime(this.c); } }] : [])], 'I’ll walk');
  }
  override dispose() { this.game.quit(); this.game.dispose(); super.dispose(); }
}
