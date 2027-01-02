import * as THREE from 'three';
import type { Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { K, type Kit } from '../../../../render/stationkit';
import { Dial } from '../../../../ui/dial';
import { isPrime } from '../../../../universe/capital';
import { ASKED, ASKED_ELSE, ducks, shuffled, shuffles, winner, type GameId } from '../../../../universe/capital/abroad';
import type { Act, Sight } from '../../../field';
import type { Soul } from '../../../places/open';
import type { Port } from './port';

/** What there is to play beside the pads of a port. Metres are the game's own: +z to the front, where one stands. E does all of it, and walking off ends it. */
const WOOD: Rgb = [0.2, 0.1, 0.045], DARK: Rgb = [0.03, 0.03, 0.035], BRASS: Rgb = [0.5, 0.34, 0.12], CREAM: Rgb = [0.6, 0.55, 0.42], STONE: Rgb = [0.3, 0.28, 0.25], AMBER: Rgb = [1, 0.74, 0.42], STAKE = 20;
export abstract class Game {
  /** Height and depth of the board with its name on. */ sign: [number, number] = [3.55, 2.06]; protected r: Rng; protected t = 0; protected keeper = 'The keeper'; private dial: Dial | null = null; protected bar: { t: number; z: number; wide: number; speed: number; marks: string; name: string; sub: string; on(ok: boolean, k: number): void } | null = null;
  constructor(protected P: Port) { this.r = new Rng(hash32(P.spot.plan.seed, 0x6a3e)); }
  abstract build(k: Kit): void; acts(): Act[] { return []; } sights(): Sight[] { return []; } goal(): { title: string; step: string } | null { return null; }
  step(dt: number) { this.t += dt; this.tick(dt); const b = this.bar; if (!b) return; if (this.P.off > 9 || !this.P.c.feet) { this.bar = null; this.dial?.hide(); this.away(); return; } b.t += dt; (this.dial ??= new Dial()).show({ name: b.name, sub: b.sub, at: this.mark, zone: [b.z, b.z + b.wide], marks: b.marks }); }
  protected tick(_dt: number) { /* Some have nothing that moves. */ } /** Somebody walked off in the middle of it. */ protected away() { /* Nothing lost. */ }
  private get mark() { const b = this.bar!, q = (b.t * b.speed) % 2; return q < 1 ? q : 2 - q; }
  protected shut() { this.bar = null; this.dial?.hide(); }
  /** The mark on the bar, now. */ protected now(label: string): Act { return this.P.does('now', 0, 1, 1.5, 12, label, () => { const b = this.bar; if (!b) return; const m = this.mark, ok = m > b.z - 0.015 && m < b.z + b.wide + 0.015; b.on(ok, ok ? 1 : Math.max(0, 1 - Math.min(Math.abs(m - b.z), Math.abs(m - b.z - b.wide)) * 2.4)); }, { first: true }); }
  quit() { if (this.bar) { this.shut(); this.away(); } } dispose() { this.dial?.dispose(); this.dial = null; }
  protected get coat() { return this.P.spot.plan.who; }
  /** A striped roof on four posts with lamps along the front of it, so that it can be seen from the pads. */
  protected booth(k: Kit, w: number, d: number, h = 3) {
    const { coat, trim } = this.coat, n = Math.round(w / 0.5) * 2, f = d / 2 + 0.3; k.mat(STONE, K.tile).box(0, 0, 0, w + 1.4, 0.06, d + 2, 0.02); k.mat(WOOD); for (const x of [-1, 1]) for (const z of [-1, 1]) { k.box(x * (w / 2), 0, z * (d / 2), 0.12, h + (z < 0 ? 0.7 : 0), 0.12, 0.02); this.P.solid(x * (w / 2), z * (d / 2), 0.12, 0.12, h); }
    for (let i = 0; i < n; i++) { const x0 = -w / 2 - 0.3 + (i * (w + 0.6)) / n, x1 = x0 + (w + 0.6) / n, a = h, b = h + 0.72; k.mat(i % 2 ? coat : CREAM, K.leaf); k.quad([x0, a, f], [x1, a, f], [x1, b, -f], [x0, b, -f]); k.quad([x0, b - 0.03, -f], [x1, b - 0.03, -f], [x1, a - 0.03, f], [x0, a - 0.03, f]); k.tri([x0, a, f], [(x0 + x1) / 2, a - 0.28, f + 0.02], [x1, a, f]); }
    k.mat(trim).box(0, h + 0.28, f + 0.04, w + 0.6, 0.62, 0.05, 0.01); for (let i = 0; i <= 8; i++) { const x = -w / 2 + (i * w) / 8; k.glow(AMBER, 7).ball(x, h - 0.06, f - 0.12, 0.05, 8); } for (const x of [-w / 4, w / 4]) this.P.lamp(x, h - 0.2, f - 0.3, AMBER, 5, 8); this.sign = [h + 0.59, f + 0.1];
  }
  protected crowd(n: number, x: number, z: number, wide: number, seed = 5) { for (let i = 0; i < n; i++) this.P.who(x + (n < 2 ? 0 : (i / (n - 1) - 0.5) * wide) + this.r.range(-0.2, 0.2), z + this.r.range(-0.3, 0.3), Math.PI + this.r.range(-0.3, 0.3), { seed: hash32(this.P.spot.plan.seed, seed, i) % 9973, cast: this.r.int(0, 4) }); }
  /** One of ours behind the counter. */ protected boss(x: number, z: number, name: string) { this.keeper = name; return this.P.who(x, z, 0, { seed: hash32(this.P.spot.plan.seed, 77) % 9973, cast: this.r.int(0, 4), cloth: this.coat.coat, trim: this.coat.trim, hat: 1, spared: true }); }
}

/** Three cups, and a ball under one of them. */
class Cups extends Game {
  private cups: THREE.Mesh[] = []; private ball!: THREE.Mesh; private at = 1; private st: 'idle' | 'show' | 'move' | 'pick' | 'open' = 'idle'; private k = 0; private moves: [number, number][] = []; private pot = 0; private round = 0; private chose = 0; private ok = false;
  build(k: Kit) {
    this.booth(k, 4.4, 3); k.mat(WOOD).box(0, 0.06, 0, 2.6, 0.84, 0.8, 0.02); k.mat(this.coat.coat, K.leaf).box(0, 0.9, 0, 2.7, 0.04, 0.9, 0.01); k.mat(this.coat.trim).box(0, 0.5, 0.42, 2.5, 0.12, 0.02); this.P.solid(0, 0, 1.3, 0.42, 0.94, true);
    for (let i = 0; i < 3; i++) this.cups.push(this.P.part((q) => { q.mat(BRASS, K.metal).lathe([[0.15, 0], [0.16, 0.03], [0.115, 0.3], [0.1, 0.33], [0, 0.335]], 18); }, (i - 1) * 0.7, 0.94, 0)); this.ball = this.P.part((q) => q.glow([1, 0.12, 0.08], 1.1).ball(0, 0.075, 0, 0.075, 12), 0, 0.94, 0); this.boss(0, -0.85, 'Nimble Ned'); this.crowd(2, -2.4, 1.3, 0.1);
  }
  private begin() { this.round++; this.at = this.r.int(0, 2); this.moves = shuffles(this.r.seed(), this.round); this.st = 'show'; this.k = 0; this.P.cry(this.keeper, this.round === 1 ? 'There it is. Say goodbye to it.' : 'Again, then. I shall use both hands this time.'); }
  protected override tick(dt: number) {
    const P = this.P; if (!this.cups.length || !this.ball) return; if (this.st !== 'idle' && P.off > 12) { /* What was won is won, whoever walks away from it. */ if (this.st === 'open' && this.told && this.pot) { this.st = 'idle'; this.take(); return; } if (this.st === 'open' && this.told) { this.reset(); return; } this.reset(); P.c.say('You walked off', 'The game is over. Talk to the keeper to start another', true); }
    this.k += dt; const x = [-0.7, 0, 0.7], y = [0, 0, 0], z = [0, 0, 0], step = Math.max(0.3, 0.64 - this.round * 0.09); let ball = true;
    if (this.st === 'show') { const q = Math.min(1, this.k / 0.4) * Math.min(1, Math.max(0, (2 - this.k) / 0.4)); y[this.at] = 0.45 * q; if (this.k > 2.1) { this.st = 'move'; this.k = 0; } }
    else if (this.st === 'move') { ball = false; const i = Math.floor(this.k / step), m = this.moves[i]; if (!m) { this.st = 'pick'; this.at = shuffled(this.at, this.moves); P.cry(this.keeper, 'Which one?'); } else { const q = this.k / step - i, e = q * q * (3 - 2 * q), [a, b] = m, xa = x[a]!, xb = x[b]!; x[a] = xa + (xb - xa) * e; x[b] = xb + (xa - xb) * e; z[a] = Math.sin(q * Math.PI) * 0.22; z[b] = -Math.sin(q * Math.PI) * 0.22; if (this.last !== i) { this.last = i; P.c.audio.rap('wood', 0.5, 0.25); } } }
    else if (this.st === 'pick') ball = false;
    else if (this.st === 'open') { const q = Math.min(1, this.k / 0.3); y[this.chose] = 0.45 * q; if (this.k > 0.9) y[this.at] = 0.45; if (this.k > 1.1 && !this.told) { this.told = true; if (this.ok) { this.pot *= 2; P.c.audio.confirm(); P.cheer(1.5); P.cry(this.keeper, this.round >= 4 ? 'Four! Nobody has four. Take it and go and sit down somewhere.' : 'I had my eye on that one myself.'); if (this.round >= 4) this.take(); } else { P.c.audio.deny(); P.c.say('Not that one', `${STAKE} cr gone`, true); P.cry(this.keeper, 'So near. They are all near, that’s the trouble with them.'); this.reset(); this.st = 'open'; this.k = 1.2; } } if (this.k > 3.4 && !this.pot) this.st = 'idle'; }
    for (let i = 0; i < 3; i++) P.move(this.cups[i]!, x[i]!, 0.94 + y[i]!, z[i]!); this.ball.visible = ball; P.move(this.ball, [-0.7, 0, 0.7][this.at]!, 0.94, 0);
  }
  private last = -1; private told = false;
  private reset() { this.st = 'idle'; this.pot = 0; this.round = 0; } private take() { const p = this.pot; this.reset(); this.P.won('cups', 0, 'You followed it', `+${p} cr`); this.P.pays(p); }
  override acts(): Act[] {
    const P = this.P; if (this.st === 'idle') return [P.does('cups', 0, 1, 0.6, 2.2, `Follow the ball: ${STAKE} cr`, () => { if (!P.has_(STAKE)) return; P.pays(-STAKE); this.pot = STAKE; this.begin(); })];
    if (this.st === 'pick') { const q = P.look_([-0.7, 0, 0.7].map((x, i) => ({ x, z: 0, i })), 3); return q ? [P.does(`cup${q.i}`, q.x, 1, 0.2, 2.6, ['The left cup', 'The middle cup', 'The right cup'][q.i]!, () => { this.chose = q.i; this.ok = q.i === this.at; this.told = false; this.st = 'open'; this.k = 0; }, { first: true })] : []; }
    if (this.st === 'open' && this.told && this.pot) { const q = P.look_([{ x: -0.9, z: 0, i: 0 }, { x: 0.9, z: 0, i: 1 }], 4); return [q?.i ? P.does('on', 0.9, 1, 0.4, 2.6, `Go on, for ${this.pot * 2} cr`, () => { this.begin(); }, { first: true }) : P.does('take', -0.9, 1, 0.4, 2.6, `Take the ${this.pot} cr`, () => this.take(), { first: true })]; } return [];
  }
  override sights(): Sight[] { return this.st === 'pick' ? [this.P.over('pick', 0, 1.9, 0, 'Look at a cup, and press E')] : this.st === 'open' && this.told && this.pot ? [this.P.over('l', -0.9, 1.7, 0, `Take ${this.pot} cr`), this.P.over('r', 0.9, 1.7, 0, `On, for ${this.pot * 2} cr`)] : []; }
}

/** Four clockwork ducks in a trough. */
class Race extends Game {
  private d: THREE.Mesh[] = []; private list = ducks(this.r.seed()); private st: 'idle' | 'run' | 'end' = 'idle'; private k = 0; private mine = -1; private win = 0; private w: number[][] = []; private said = 0;
  build(k: Kit) {
    const X = 5; this.booth(k, 11.6, 4.2, 3.1); k.mat(WOOD).box(0, 0.06, -0.3, X * 2 + 0.8, 0.7, 2.9, 0.02); k.mat([0.03, 0.2, 0.22], K.glass).box(0, 0.77, -0.3, X * 2 + 0.5, 0.02, 2.6); k.mat(BRASS); for (let i = 0; i <= 4; i++) k.box(0, 0.78, 0.96 - i * 0.63, X * 2 + 0.6, 0.05, 0.03); for (let i = 0; i < 8; i++) k.mat(i % 2 ? CREAM : DARK).box(X - 0.3, 0.8, 0.8 - i * 0.315, 0.16, 0.012, 0.315); this.P.solid(0, -0.3, X + 0.4, 1.45, 0.9);
    const C: Rgb[] = [[0.7, 0.42, 0.03], [0.45, 0.04, 0.03], [0.04, 0.24, 0.4], [0.1, 0.34, 0.08]]; C.forEach((c, i) => this.d.push(this.P.part((q) => { q.mat(c, K.hull).ball(0, 0.15, 0, 0.19, 14, 0.13); q.ball(0.15, 0.34, 0, 0.1, 12); q.mat([0.6, 0.26, 0.02]).box(0.27, 0.3, 0, 0.1, 0.035, 0.08, 0.01); q.mat(c, K.hull).tri([-0.14, 0.2, 0.06], [-0.3, 0.32, 0], [-0.14, 0.2, -0.06]); q.tri([-0.14, 0.2, -0.06], [-0.3, 0.32, 0], [-0.14, 0.2, 0.06]); q.mat(DARK).ball(0.22, 0.37, 0.06, 0.018, 6); q.ball(0.22, 0.37, -0.06, 0.018, 6); q.mat(BRASS, K.metal).box(0, 0.26, 0, 0.02, 0.16, 0.02); q.box(0, 0.4, 0, 0.14, 0.06, 0.02, 0.01); }, -X, 0.79, 0.65 - i * 0.63)));
    C.forEach((c, i) => { const x = -3 + i * 2; k.mat(DARK).box(x, 0.06, 1.95, 0.09, 0.8, 0.09); k.mat(c).box(x, 0.84, 1.95, 0.5, 0.34, 0.08, 0.02); k.mat(CREAM).box(x, 0.9, 2, 0.34, 0.2, 0.01); }); this.boss(-5.2, 1.6, 'The starter'); this.crowd(3, 4.6, 2.4, 2);
  }
  private go(i: number) { const P = this.P; if (!P.has_(STAKE)) return; P.pays(-STAKE); this.mine = i; this.win = winner(this.list, this.r.next()); this.w = this.list.map(() => [this.r.range(0.2, 0.34), this.r.range(0, 6.28), this.r.range(3.2, 5.2), this.r.range(0, 6.28), this.r.range(1, 1.22)]); this.st = 'run'; this.k = -1.6; this.said = 0; P.c.audio.machine('wind', 0.5, 1); P.cry(this.keeper, `${this.list[i]!.name}, is it? Wind them up. Hands off.`); }
  private x(i: number) { if (this.st === 'idle' || this.k < 0) return 0; const w = this.w[i]!, T = i === this.win ? 9 : 9 * w[4]! + 0.3, u = Math.min(1, this.k / T), f = Math.sin(u * Math.PI); return Math.min(1, u + f * (w[0]! * 0.34 * Math.sin(u * w[2]! * 3 + w[1]!) + 0.05 * Math.sin(u * 17 + w[3]!))); }
  protected override tick(dt: number) {
    if (this.d.length < 4) return; const P = this.P, run = this.st === 'run'; this.k += dt; for (let i = 0; i < 4; i++) { const u = Math.max(0, this.x(i)), m = this.d[i]!; P.move(m, -5 + u * 9.7, 0.79 + (run && this.k > 0 ? Math.abs(Math.sin(this.t * 13 + i)) * 0.03 : 0), 0.65 - i * 0.63); m.rotation.z = run && this.k > 0 ? Math.sin(this.t * 13 + i) * 0.09 : 0; }
    if (run) { const s = Math.floor(this.k / 2.6); if (this.k > 0 && s !== this.said && s > 0 && s < 4) { this.said = s; let b = 0; for (let i = 1; i < 4; i++) if (this.x(i) > this.x(b)) b = i; P.cry(this.keeper, `${this.list[b]!.name} in front${s === 3 ? ', and they can see the end' : ''}!`); } if (this.k > 0 && Math.floor(this.t * 6) !== this.q) { this.q = Math.floor(this.t * 6); P.c.audio.rap('wood', Math.max(0, 0.5 - P.off / 40), 0.15); }
      if (this.k > 9) { this.st = 'end'; this.k = 9; const W = this.list[this.win]!; if (this.win === this.mine) { const n = Math.round(STAKE * W.pays); P.won('race', 0, `${W.name} wins`, `+${n} cr`); P.pays(n); } else { P.c.say(`${W.name} wins`, `${this.list[this.mine]!.name} is thinking about it`, true); P.c.audio.deny(); } } } else if (this.st === 'end' && this.k > 14) { this.st = 'idle'; this.list = ducks(this.r.seed()); }
  }
  private q = 0;
  override acts(): Act[] { if (this.st !== 'idle') return []; const P = this.P, l = this.list.map((d, i) => ({ x: -3 + i * 2, z: 1.95, d, i })), q = P.look_(l, 3.2); return q ? [P.does(`duck${q.i}`, q.x, 1, 2.1, 2.6, `Back ${q.d.name}: ${STAKE} cr, pays ${Math.round(STAKE * q.d.pays)}`, () => this.go(q.i))] : []; }
  override sights(): Sight[] { return this.st === 'idle' ? this.list.map((d, i) => this.P.over(`d${i}`, -3 + i * 2, 1.6, 1.95, d.name, `Pays ${Math.round(STAKE * d.pays)}`)) : [this.P.over('m', -5 + this.x(this.mine) * 9.7, 1.6, 0.65 - this.mine * 0.63, `${this.list[this.mine]!.name}`, 'Yours')]; }
}

/** A box that nobody has opened, and three people who want it. */
class Auction extends Game {
  private st: 'idle' | 'on' | 'rest' = 'idle'; private k = 0; private price = 0; private top = -1; private call = 0; private most: number[] = []; private them: Soul[] = []; private lot!: THREE.Mesh; private n = 0; private names = ['The man with the flask', 'Somebody’s aunt', 'The quiet one'];
  build(k: Kit) {
    this.booth(k, 5.4, 3); k.mat(WOOD).box(0, 0.06, -0.3, 4.6, 0.5, 1.8, 0.03); this.P.solid(0, -0.3, 2.3, 0.9, 0.56, true); k.mat(WOOD).box(-1.5, 0.56, 0.1, 0.8, 1.05, 0.5, 0.03); k.mat(this.coat.coat).box(-1.5, 0.8, 0.36, 0.6, 0.6, 0.02); k.mat(BRASS, K.metal).box(-1.35, 1.61, 0.1, 0.22, 0.08, 0.09, 0.02);
    for (let i = 0; i < 7; i++) { const r = new Rng(i * 7 + 3), s = r.range(0.35, 0.7); k.mat(i % 2 ? WOOD : [0.1, 0.13, 0.12], K.box).at(1.9 + r.range(-0.3, 0.9), i > 4 ? 0.7 : 0.06, -1.9 + i * 0.28, () => k.box(0, 0, 0, s, s * 0.8, s, 0.02), r.range(-0.4, 0.4)); } this.lot = this.P.part((q) => { q.mat([0.24, 0.13, 0.06], K.box).box(0, 0, 0, 0.8, 0.6, 0.6, 0.02); q.mat(BRASS, K.metal); for (const s of [-0.25, 0.25]) q.box(s, -0.005, 0, 0.07, 0.62, 0.62); q.box(0, 0.3, 0.31, 0.14, 0.14, 0.03); }, 0.5, 0.56, 0);
    this.boss(-1.5, -0.45, 'The auctioneer').pos.y = 0.56; for (let i = 0; i < 3; i++) this.them.push(this.P.who([-2.2, 1.9, 2.9][i]!, [2.9, 2.7, 3.2][i]!, Math.PI, { seed: hash32(this.P.spot.plan.seed, i, 9) % 9973, cast: [0, 1, 4][i]! }));
  }
  private open() { this.st = 'on'; this.n++; this.price = 15; this.top = -1; this.call = 0; this.k = 0; this.most = [0, 1, 2].map(() => Math.round(this.r.range(35, 190) / 5) * 5); this.P.cry(this.keeper, this.r.pick(['A box. It rattles. I have signed nothing to say that it doesn’t. Fifteen!', 'Found in a cellar, and the cellar has not been found since. Who’ll start me at fifteen?', 'One box, one lid, and no questions. Fifteen credits, and I am robbing myself.'])); }
  private bid(who: number) { this.price += this.top < 0 && who >= 0 ? 0 : who < 0 ? 10 : this.price > 90 ? 15 : 10; this.top = who < 0 ? 9 : who; this.k = 0; this.call = 0; this.P.c.audio.blip(); }
  protected override tick(dt: number) {
    const P = this.P; this.k += dt; for (const [i, s] of this.them.entries()) s.pose = this.st === 'on' && this.top === i && this.k < 1.2 ? 'wave' : 'stand'; if (this.st === 'rest' && this.k > 12) { this.st = 'idle'; if (this.lot) this.lot.visible = true; } if (this.st !== 'on') return;
    if (P.off > 15) { this.st = 'rest'; this.k = 0; return; } if (this.k < 1.7) return; const l = [0, 1, 2].filter((i) => i !== this.top && this.most[i]! > this.price + 10); if (l.length && this.call < 2 && this.r.chance(0.7)) { this.bid(this.r.pick(l)); return; }
    this.k = 0; this.call++; if (this.call === 1) P.cry(this.keeper, `${this.price}. Going once.`); else if (this.call === 2) P.cry(this.keeper, 'Going twice. Look at it. Look at its little lid.'); else { this.st = 'rest'; this.lot.visible = false; P.c.audio.rap('wood', 1, 0.9); if (this.top === 9 && P.c.deals.p.credits >= this.price) { P.pays(-this.price); P.won('auction', 0, 'Sold to you', `${this.price} cr`); P.c.loot({ seed: this.r.seed(), tier: (this.price > 90 ? 2 : 1) as 1 | 2 }, 'locker', this.n, 'In the box'); } else P.cry(this.keeper, `Sold, for ${this.price}. ${this.names[this.top] ?? 'Nobody'} has a box.`); }
  }
  override acts(): Act[] { const P = this.P; if (this.st === 'idle') return [P.does('open', 0, 1, 1.3, 2.8, 'Ask for the next lot', () => this.open())]; if (this.st === 'rest') return [P.does('open', 0, 1, 1.3, 2.8, 'Ask for the next lot', () => {}, { off: 'They are fetching it' })]; const next = this.price + (this.top < 0 ? 0 : 10); return [P.does('bid', 0, 1, 1.5, 9, `Bid ${next} cr`, () => { if (!P.has_(next)) return; this.price = next - 10; this.bid(-1); }, { first: true, off: this.top === 9 ? 'The last bid is yours' : null })]; }
  override sights(): Sight[] { return this.st === 'on' ? [this.P.over('lot', 0.5, 1.5, 0, `${this.price} cr`, this.top === 9 ? 'Yours, so far' : this.top < 0 ? 'No bids yet' : this.names[this.top])] : []; }
}

/** A hammer, a post, and a bell nobody has ever mended. */
class Bell extends Game {
  private puck!: THREE.Mesh; private ham!: THREE.Mesh; private y = 0; private v = 0; private want = 0; private hits = 0; private rung = false; private swing = 0; private sum = 0; static H = 7.4;
  build(k: Kit) {
    const H = Bell.H, { coat, trim } = this.coat; this.sign = [2.6, 0.5]; k.mat(STONE, K.tile).box(0, 0, 0.4, 4.4, 0.08, 4, 0.02); k.mat(WOOD).box(0, 0, -0.3, 1, 0.5, 1, 0.03); k.mat(coat).box(0, 0.5, -0.3, 0.9, H, 0.16, 0.02); for (let i = 0; i < 10; i++) k.mat(i % 2 ? CREAM : trim).box(0, 0.9 + i * 0.66, -0.2, 0.7, 0.34, 0.03); k.mat(DARK, K.metal).box(0, 0.5, -0.16, 0.1, H - 0.2, 0.04); for (const s of [-1, 1]) { k.mat(BRASS, K.metal).rod([s * 1.9, 0, -1.4], [s * 0.35, H, -0.3], 0.05, 6); for (let i = 0; i < 9; i++) k.glow(i % 2 ? AMBER : [1, 0.2, 0.1], 6).ball(s * 0.52, 1 + i * 0.75, -0.2, 0.06, 8); }
    k.mat(BRASS, K.metal).at(0, H + 0.34, -0.15, () => k.lathe([[0.46, 0], [0.42, 0.1], [0.3, 0.34], [0.2, 0.52], [0, 0.56]], 20)); k.mat(DARK, K.metal).lathe([[0.34, 0.08], [0.36, 0.3], [0.3, 0.42], [0.26, 0.44], [0, 0.44]], 18); this.P.solid(0, -0.3, 0.5, 0.5, 9); this.P.lamp(0, H + 0.1, 0.4, AMBER, 7, 12); this.P.lamp(-1.5, 2.6, 0.8, AMBER, 4, 8); this.P.lamp(1.5, 2.6, 0.8, AMBER, 4, 8);
    this.puck = this.P.part((q) => q.glow([1, 0.3, 0.1], 2.5).box(0, 0, 0, 0.34, 0.14, 0.14, 0.02), 0, 0.55, -0.1); this.ham = this.P.part((q) => { q.mat(WOOD).rod([0, 0, 0], [0, 1.05, 0], 0.035, 6); q.mat(DARK, K.metal).box(0, 0.95, 0, 0.3, 0.3, 0.56, 0.03); }, 0.9, 0.08, 0.9); this.boss(-1.7, 0.5, 'The foreman'); this.crowd(3, 0.6, 4.4, 3.6);
  }
  protected override tick(dt: number) {
    if (!this.puck || !this.ham) return; const P = this.P, H = Bell.H; this.swing = Math.max(0, this.swing - dt * 2.4); const s = this.swing; this.ham.rotation.set(0, P.a, 0); this.ham.rotateX(-1.45 * Math.sin(Math.min(1, (1 - s) * 1.6 + (s === 0 ? 1 : 0)) * Math.PI) * (s > 0 ? 1 : 0)); P.move(this.ham, s > 0 ? 0.1 : 0.9, 0.08, s > 0 ? 1.3 : 0.9);
    if (this.want > 0) { this.v = Math.sqrt(2 * 9 * this.want); this.want = 0; } this.v -= 9 * dt; this.y = Math.max(0, this.y + this.v * dt); if (this.y <= 0) this.v = 0; if (this.y > H - 0.5) { this.y = H - 0.5; this.v = -1; if (!this.rung) { this.rung = true; P.c.audio.chime(72, 1, 3); P.c.audio.chime(60, 1, 3); P.c.shake(0.15); } } P.move(this.puck, 0, 0.55 + this.y, -0.1);
  }
  private go() { const P = this.P; this.hits = 0; this.sum = 0; this.rung = false; P.cry(this.keeper, 'Three swings. It isn’t strength. It’s timing, and then it’s strength.'); this.next(''); }
  private next(marks: string) { this.bar = { t: this.r.range(0, 1), z: this.r.range(0.2, 0.7), wide: 0.15 - this.hits * 0.02, speed: 0.9 + this.hits * 0.22, marks: marks + '.'.repeat(3 - this.hits), name: `Swing ${this.hits + 1} of 3`, sub: 'Press E when the mark is in the bright part', on: (ok, k) => this.hit(ok, k, marks) }; }
  private hit(ok: boolean, k: number, marks: string) {
    const P = this.P; this.swing = 1; this.hits++; this.sum += ok ? 1 : k * 0.55; const m = marks + (ok ? 'y' : 'n'), up = ok ? 0.5 + 0.18 * this.hits : 0.16 + 0.4 * k; this.want = Math.min(1.02, up) * (Bell.H - 0.45); P.c.audio.rap('metal', 1, ok ? 0.9 : 0.5); P.c.shake(ok ? 0.1 : 0.04); this.shut(); if (this.hits < 3) { this.next(m); return; }
    const full = m === 'yyy'; if (full) P.won('bell', 90, 'You rang it', 'The whole shift has gone home'); else if (this.sum > 1.4) { P.won('bell', 35, 'A good swing', 'The bell is a little above that'); } else { P.c.say('Not a good swing', 'The foreman says everybody has one of those', true); P.c.audio.deny(); } P.cry(this.keeper, full ? 'That’s the end of the shift! No, no, sit down, it isn’t really. Oh, let them go.' : 'Closer than my brother got. He’s the one under it.');
  }
  override acts(): Act[] { return this.bar ? [this.now('Swing')] : [this.P.does('bell', 0.9, 1, 1.1, 2.7, 'Pick up the hammer', () => this.go())]; }
}

/** A stage with a lamp on it. */
class Song extends Game {
  private n = 0; private best = 0; private who!: Soul; private static TUNE = [60, 62, 64, 67, 69, 67, 64, 62, 60, 64, 67, 72]; private LINES = ['O, the lamps are all lit', 'and the kettle is on', 'and the lift’s stuck at thirty', 'and my umbrella’s gone', 'but the moon’s on the river', '(there isn’t a river)', 'and I’m going home', 'by the long way round'];
  build(k: Kit) {
    const { coat, trim } = this.coat; k.mat(WOOD, K.deck).box(0, 0, -0.6, 6.4, 0.5, 3.6, 0.04); k.mat(DARK).box(0, 0, 1.35, 3, 0.25, 0.5, 0.02); this.P.solid(0, -0.6, 3.2, 1.8, 0.5, true); this.P.solid(0, 1.35, 1.5, 0.25, 0.25, true); for (let i = 0; i < 16; i++) { const x = -3 + i * 0.4; k.mat(i % 2 ? coat : [coat[0] * 0.5, coat[1] * 0.5, coat[2] * 0.5], K.leaf).box(x, 0.5, -2.2 + (i % 2) * 0.06, 0.4, 3.4, 0.05); }
    const N = 22; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI, b = ((i + 1) / N) * Math.PI, p = (t: number, r: number): [number, number, number] => [-Math.cos(t) * r, 0.5 + Math.sin(t) * r * 1.16, -2]; k.glow([1, 0.16, 0.42], 5).rod(p(a, 3.3), p(b, 3.3), 0.045, 6); k.glow([0.1, 0.8, 0.9], 4).rod(p(a, 3.05), p(b, 3.05), 0.03, 6); } for (let i = 0; i < 9; i++) k.glow(AMBER, 6).ball(-3 + i * 0.75, 0.42, 1.24, 0.05, 8);
    k.mat(trim).box(0, 4.55, -1.94, 4.7, 0.7, 0.06, 0.02); this.sign = [4.9, -1.88]; for (const s of [-1, 1]) { k.mat(DARK).box(s * 2.7, 0.5, -0.9, 0.7, 1.3, 0.6, 0.03); k.mat([0.08, 0.08, 0.09], K.radiator).box(s * 2.7, 0.6, -0.59, 0.56, 1.1, 0.02); } k.mat(BRASS, K.metal).rod([0, 0.5, 0.5], [0, 1.95, 0.5], 0.02, 6); k.mat(DARK).ball(0, 1.98, 0.5, 0.06, 10); this.P.lamp(-1.6, 3.9, 0.4, [1, 0.5, 0.62], 6, 9); this.P.lamp(1.6, 3.9, 0.4, [0.5, 0.86, 1], 5, 9);
    this.who = this.boss(-1.7, 0.1, 'The pianist’s cousin'); this.who.pos.y = 0.5; this.crowd(5, 0, 4, 5);
  }
  private go() { this.n = 0; this.best = 0; this.P.cry(this.keeper, 'Somebody’s getting up! Everybody look like you’re listening.'); this.next(''); }
  private next(marks: string) { this.bar = { t: this.bar?.t ?? 0, z: this.r.range(0.08, 0.72), wide: 0.2, speed: 0.72 + this.n * 0.045, marks: marks + '.'.repeat(8 - this.n), name: this.LINES[this.n]!, sub: 'Press E when the mark is in the bright part', on: (ok) => this.note(ok, marks) }; }
  private note(ok: boolean, marks: string) {
    const P = this.P, m = marks + (ok ? 'y' : 'n'), T = Song.TUNE, b = T[(this.n * 3) % T.length]!; for (const [i, q] of [0, 4, 7].entries()) P.c.audio.chime((ok ? b : b - 1) + q - (ok || i ? 0 : 5), 0.8, 1.2); if (ok) this.best++; else P.c.audio.deny(); this.n++; if (ok && this.best === 4) P.cheer(2); if (this.n < 8) { this.next(m); return; } this.shut();
    if (this.best >= 7) { P.won('song', 80, 'They want another', 'There is a hat going round'); P.cheer(6); } else if (this.best >= 4) P.won('song', 30, 'They clapped', 'Most of them, and most of the time'); else { P.c.say('You sang it to the end', 'Everybody was very kind about it', true); } P.cry(this.keeper, this.best >= 7 ? 'Who was that? Get the name! Get the name of the coat!' : this.best >= 4 ? 'I’ve heard it done worse, by the man who wrote it.' : 'That was a different song. I liked it. I think it was several.');
  }
  override acts(): Act[] { return this.bar ? [this.now('Sing')] : [this.P.does('song', 0, 1.4, 0.9, 2.8, 'Get up and sing', () => this.go())]; }
}

/** Supper for a stair: three pots at the back, five people at the front, and one pair of hands. */
class Supper extends Game {
  private static POTS: readonly [string, string, Rgb][] = [['red', 'the red stew', [0.6, 0.05, 0.02]], ['green', 'the green soup', [0.08, 0.4, 0.05]], ['yellow', 'the yellow porridge', [0.7, 0.44, 0.04]]];
  private eat: { s: Soul; x: number; want: number; left: number; bowl: THREE.Mesh }[] = []; private held = -1; private on = false; private k = 0; private good = 0; private n = 0; private wait = 0; private ASK = [['Something red, love.', 'Red. Whatever it is.'], ['Is there any of the green?', 'Green, and don’t tell me what’s in it.'], ['The yellow one. It’s the only one that sits still.', 'Yellow, please, with the lump.']];
  build(k: Kit) {
    this.booth(k, 7.4, 5, 3); const { coat } = this.coat; k.mat(WOOD).box(0, 0.06, 1.1, 6.6, 0.7, 0.16, 0.02); for (const x of [-3, 0, 3]) k.box(x, 0.06, 1.1, 0.1, 0.72, 0.8, 0.02); k.mat(coat, K.leaf).box(0, 0.76, 1.1, 7, 0.05, 1, 0.01); k.mat(WOOD).box(0, 0.06, 2.1, 6.6, 0.4, 0.36, 0.02); this.P.solid(0, 1.1, 3.5, 0.5, 0.82, true); this.P.solid(0, 2.1, 3.3, 0.18, 0.46, true); k.mat(DARK, K.metal).box(0, 0.06, -1.7, 5, 0.8, 0.8, 0.03); this.P.solid(0, -1.7, 2.5, 0.4, 1.5);
    Supper.POTS.forEach(([, , c], i) => k.at(-1.7 + i * 1.7, 0.86, -1.7, () => { k.mat([0.12, 0.12, 0.13], K.metal).lathe([[0, 0], [0.34, 0.02], [0.4, 0.2], [0.38, 0.5], [0.42, 0.54], [0.36, 0.54], [0.34, 0.44]], 20); k.mat(c).lathe([[0.34, 0.47], [0, 0.49]], 20); k.glow(c, 1.3).box(0, 0.14, 0.41, 0.3, 0.2, 0.02); }));
    for (let i = 0; i < 5; i++) { const x = -2.7 + i * 1.35; this.eat.push({ x, want: -1, left: 0, s: this.P.who(x, 2.05, Math.PI, { seed: hash32(this.P.spot.plan.seed, i, 31) % 9973, cast: this.r.int(0, 4), pose: 'chair', curious: false }, 0.02), bowl: this.P.part((q) => { q.mat(CREAM, K.tile).lathe([[0, 0], [0.08, 0], [0.16, 0.1], [0.145, 0.1], [0.07, 0.03], [0, 0.03]], 16); q.glow([1, 0.6, 0.25], 0.25).lathe([[0.12, 0.085], [0, 0.088]], 14); }, x, 0.81, 1.35) }); } for (const q of this.eat) q.bowl.visible = false; this.boss(3.1, -1.5, 'Cook');
  }
  private begin() { this.on = true; this.k = 0; this.good = this.n = 0; this.held = -1; this.wait = 0.5; for (const q of this.eat) { q.want = -1; q.bowl.visible = false; } this.P.cry(this.keeper, 'You’ve got hands! Red, green, yellow. They’ll shout, and you take it to whoever shouted.'); }
  private stop(t: string, bad: boolean) { this.on = false; this.held = -1; for (const q of this.eat) q.want = -1; if (bad) this.P.c.say(t, undefined, true); }
  protected override tick(dt: number) {
    if (!this.on) return; const P = this.P; this.k += dt; if (P.off > 14) { this.stop('You left supper on the stove', true); return; } this.wait -= dt; const open = this.eat.filter((q) => q.want >= 0);
    if (this.n < 8 && open.length < (this.n < 3 ? 1 : 2) && this.wait <= 0) { const q = this.r.pick(this.eat.filter((x) => x.want < 0)); q.want = this.r.int(0, 2); q.left = 17; q.bowl.visible = false; this.n++; this.wait = 2.2; P.cry('At the table', this.r.pick(this.ASK[q.want]!)); }
    for (const q of open) { q.left -= dt; if (q.left <= 0) { q.want = -1; P.c.audio.deny(); P.cry('At the table', 'Never mind. I’ll have bread.'); } }
    if (this.n >= 8 && !this.eat.some((q) => q.want >= 0)) { const g = this.good; this.stop('', false); if (g >= 7) P.won('supper', 85, 'Everybody has eaten', `${g} of 8, and you kept your sleeves out of it`); else if (g >= 4) P.won('supper', 40, 'Most of them have eaten', `${g} of 8`); else P.c.say('Supper is over', `${g} of 8 were fed`, true); P.c.armed.kit.hull = Math.min(100, P.c.armed.kit.hull + 30); P.cry(this.keeper, g >= 7 ? 'Same time tomorrow? Sit down. That one’s yours, and it’s the good one.' : 'Well, nobody’s hungrier than when you started. Much.'); }
  }
  override goal() { return this.on ? { title: 'Supper', step: this.held >= 0 ? `Take ${Supper.POTS[this.held]![1]} to whoever asked for it` : 'Fill a bowl with what they ask for' } : null; }
  override acts(): Act[] {
    const P = this.P; if (!this.on) return [P.does('supper', 3, 1.2, -0.9, 3.4, 'Help with supper', () => this.begin())]; const z = P.look_(Supper.POTS.map((_, i) => ({ x: -1.7 + i * 1.7, z: -1.5, i })), 2.1), e = this.held >= 0 ? P.look_(this.eat.map((q) => ({ x: q.x, z: 1.5, q })), 2.5) : null;
    if (e && this.facing(e.x, 1.5, z ? z.x : 0, z ? -1.5 : 99)) { const q = e.q; return [P.does(`eat${q.x}`, q.x, 1, 1.1, 2.6, 'Put the bowl down here', () => { if (q.want === this.held) { q.want = -1; q.bowl.visible = true; this.good++; P.c.audio.rap('china', 1, 0.4); P.c.audio.confirm(); P.cry('At the table', this.r.pick(['That’s the one.', 'Lovely. Hot. What is it?', 'You’re new. You’re good.'])); } else { P.c.audio.deny(); P.cry('At the table', q.want < 0 ? 'I didn’t ask for anything. I’ll eat it, though. Is it free?' : `No, I said ${Supper.POTS[q.want]![0]}.`); } this.held = -1; }, { first: true })]; }
    return z ? [P.does(`pot${z.i}`, z.x, 1.1, -1.3, 2.4, `Fill a bowl with ${Supper.POTS[z.i]![1]}`, () => { this.held = z.i; P.c.audio.spout(0.3, 0.6); }, { first: true })] : [];
  }
  /** Of two things, whether the first is the one being looked at. */ private facing(x: number, z: number, x2: number, z2: number) { if (z2 > 90) return true; const q = this.P.look_([{ x, z, i: 0 }, { x: x2, z: z2, i: 1 }], 9); return q?.i === 0; }
  override sights(): Sight[] { if (!this.on) return []; return this.eat.filter((q) => q.want >= 0).map((q) => this.P.over(`e${q.x}`, q.x, 1.75, 2, Supper.POTS[q.want]![0].replace(/^./, (c) => c.toUpperCase()), `${Math.ceil(q.left)} s`)); }
}

/** Three questions, and two sorts of right. */
class Quiz extends Game {
  build(k: Kit) { this.booth(k, 5.6, 3.2, 3.2); const { coat, trim } = this.coat; k.mat(STONE, K.tile).box(0, 0.06, -0.6, 4.4, 0.22, 1.7, 0.03); this.P.solid(0, -0.6, 2.2, 0.85, 0.28, true); k.mat(WOOD).box(0, 0.28, -0.3, 1.5, 1.02, 0.6, 0.04); k.mat(coat).box(0, 0.45, 0.01, 1.3, 0.7, 0.02); k.mat(trim).box(0, 1.3, -0.3, 1.6, 0.05, 0.7, 0.01); this.P.solid(0, -0.3, 0.76, 0.32, 1.35); for (let i = 0; i < 9; i++) k.mat(i % 3 ? CREAM : trim, K.leaf).box(-0.5, 1.35 + i * 0.03, -0.35, 0.3, 0.028, 0.22 + (i % 2) * 0.02); k.mat(BRASS, K.metal).at(0.5, 1.35, -0.3, () => k.lathe([[0.13, 0], [0.11, 0.06], [0.03, 0.12], [0, 0.13]], 14)); for (const z of [2.9, 4]) { k.mat(WOOD).box(0, 0.36, z, 4, 0.08, 0.4, 0.02); for (const x of [-1.7, 1.7]) k.box(x, 0, z, 0.1, 0.38, 0.34, 0.01); this.P.solid(0, z, 2, 0.2, 0.42, true); } this.boss(0, -1, 'The examiner').pos.y = 0.28; for (const [i, x] of [-1.3, 0.4, 1.4].entries()) this.P.who(x, 2.9 + (i % 2) * 1.1, Math.PI, { seed: hash32(this.P.spot.plan.seed, i, 51) % 9973, cast: i, pose: 'chair', curious: false }); }
  private go() {
    const P = this.P, bank = [...(isPrime(P.spot.L) ? ASKED : ASKED_ELSE)], l = [0, 1, 2].map(() => bank.splice(this.r.int(0, bank.length - 1), 1)[0]!); let his = 0, so = 0; const ask = (i: number) => {
      const q = l[i]; if (!q) { P.c.talk.close(); this.end(his, so); return; } const o = [{ label: q[1], pick: () => { his++; P.c.audio.blip(); ask(i + 1); } }, { label: q[2], pick: () => { so++; P.c.audio.blip(); P.cheer(1.2); ask(i + 1); } }, { label: q[3], pick: () => { P.c.audio.blip(); ask(i + 1); } }], a = this.r.int(0, 2); P.ask(this.keeper, `Question ${i + 1} of 3`, q[0], [o[a]!, o[(a + 1) % 3]!, o[(a + 2) % 3]!], 'I would rather not say'); }; ask(0);
  }
  private end(his: number, so: number) { const P = this.P; if (his === 3) { P.won('quiz', 60, 'Passed', 'Three official answers, without a pause'); P.cry(this.keeper, 'Word for word. Did you enjoy that? No. That is how I know you passed.'); } else if (so === 3) { P.won('quiz', 75, 'Failed, with applause', 'The benches had a collection'); P.cry(this.keeper, 'Every one of them wrong, and I have written them down, and I shall be reading them again at home.'); } else { P.won('quiz', 20, 'Something in between', 'There is a small fee for taking part'); P.cry(this.keeper, 'You can’t be both. People try. I was both until I was thirty.'); } }
  override acts(): Act[] { return [this.P.does('quiz', 0, 1.2, 0.5, 2.6, 'Sit the examination', () => this.go())]; }
}

/** A row of numbers that only goes two ways. */
class Index extends Game {
  private bars: THREE.Mesh[] = []; private v: number[] = []; private at = 0; private up = 0; private st: 'idle' | 'on' | 'wait' = 'idle'; private pot = 0; private k = 0; private guess = 0; private line = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  build(k: Kit) {
    const { coat, trim } = this.coat; k.mat(STONE, K.tile).box(0, 0, 0, 7.4, 0.06, 4.4, 0.02); k.mat(DARK, K.metal).box(0, 0.06, -1.3, 6.8, 4.5, 0.3, 0.04); k.mat(trim, K.metal); for (const s of [-1, 1]) k.box(s * 3.42, 0.06, -1.25, 0.2, 4.6, 0.5, 0.03); k.box(0, 4.5, -1.25, 7.04, 0.2, 0.5, 0.03); k.mat(coat, K.hull).box(0, 4.7, -1.25, 5, 0.75, 0.2, 0.03); this.sign = [5.07, -1.12]; this.P.solid(0, -1.3, 3.5, 0.25, 5.4); for (let i = 1; i < 9; i++) k.glow([0.2, 0.5, 0.6], 0.3).box(0, 0.5 + i * 0.4, -1.14, 6.4, 0.012, 0.01);
    for (let i = 0; i < 10; i++) this.bars.push(this.P.part((q) => q.glow(i % 2 ? [0.2, 0.95, 0.85] : [0.16, 0.8, 0.95], 1.9).box(0, 0, 0, 0.44, 0.4, 0.05), -2.88 + i * 0.64, 0.5, -1.1)); for (const [x, c] of [[-1.3, [0.1, 0.9, 0.5]], [1.3, [1, 0.24, 0.12]]] as [number, Rgb][]) { k.mat(DARK, K.metal).box(x, 0.06, 0.9, 0.5, 0.9, 0.5, 0.03); k.glow(c, 2.4).box(x, 0.96, 0.9, 0.34, 0.06, 0.34, 0.02); this.P.solid(x, 0.9, 0.26, 0.26, 0.98); } k.mat(WOOD).box(0, 0.06, 0.9, 0.5, 0.8, 0.5, 0.03); k.mat(BRASS, K.metal).box(0, 0.86, 0.9, 0.44, 0.05, 0.4, 0.02); this.P.solid(0, 0.9, 0.26, 0.26, 0.92); this.P.lamp(-2, 4.2, 0, [0.6, 0.9, 1], 5, 9); this.P.lamp(2, 4.2, 0, [0.6, 0.9, 1], 5, 9); this.boss(-2.6, 0.6, 'The broker'); this.crowd(3, 1.2, 3.8, 3.4);
  }
  private go() { const P = this.P; if (!P.has_(STAKE)) return; P.pays(-STAKE); this.v = Array.from({ length: 10 }, () => this.r.int(1, 9)); this.v[0] = this.r.int(3, 7); this.at = 0; this.pot = STAKE; this.st = 'on'; P.cry(this.keeper, `It opens at ${this.v[0]}. Green for up, red for down, and brass for running away.`); }
  private say(g: number) { this.guess = g; this.st = 'wait'; this.k = 0; this.P.c.audio.blip(); }
  protected override tick(dt: number) {
    if (this.bars.length < 10) return; const P = this.P; this.k += dt; if (this.st !== 'idle' && P.off > 13) { this.st = 'idle'; P.c.say('You walked off', 'Your stake stays in the market', true); } this.up += dt;
    if (this.st === 'wait' && this.k > 0.9) { const a = this.v[this.at]!, b = this.v[++this.at]!, d = Math.sign(b - a); if (d === 0) { P.c.say(`${b} again`, 'Nobody wins and nobody loses'); this.st = 'on'; } else if (d === this.guess) { this.pot = Math.round(this.pot * 1.5); P.c.audio.confirm(); this.st = 'on'; } else { P.c.say(`It went to ${b}`, `${STAKE} cr gone`, true); P.c.audio.deny(); P.cry(this.keeper, 'The market has made a decision. Nobody knows who told it to.'); this.st = 'idle'; this.pot = 0; } if (this.st === 'on' && this.at >= 9) this.take(); }
    for (let i = 0; i < 10; i++) { const t = this.st === 'idle' && !this.v.length ? 3 + 2.5 * Math.sin(this.up * 0.7 + i * 0.8) : this.v.length && i <= this.at ? this.v[i]! : 0.12; this.line[i] = this.line[i]! + (t - this.line[i]!) * Math.min(1, dt * 7); this.bars[i]!.scale.y = Math.max(0.05, this.line[i]!); }
  }
  private take() { const p = this.pot, n = this.at; this.st = 'idle'; this.pot = 0; this.P.won('index', 0, n >= 4 ? 'You had a very good year' : 'You got out', `+${p} cr`); this.P.pays(p); }
  override acts(): Act[] { const P = this.P; if (this.st === 'wait') return []; if (this.st === 'idle') return [P.does('index', 0, 1, 1.2, 2.6, `Buy in: ${STAKE} cr`, () => this.go())]; const q = P.look_([{ x: -1.3, z: 0.9, i: 1 }, { x: 0, z: 0.9, i: 0 }, { x: 1.3, z: 0.9, i: -1 }], 4); return q ? [P.does(`ix${q.i}`, q.x, 1, 1.2, 3.2, q.i > 0 ? 'Higher' : q.i < 0 ? 'Lower' : `Sell for ${this.pot} cr`, () => (q.i ? this.say(q.i) : this.take()), { first: true })] : []; }
  override sights(): Sight[] { return this.st === 'on' ? [this.P.over('v', -2.88 + this.at * 0.64, 0.9 + this.v[this.at]! * 0.4, -1.1, `${this.v[this.at]}`, '1 to 9'), this.P.over('h', -1.3, 1.5, 0.9, 'Higher'), this.P.over('l', 1.3, 1.5, 0.9, 'Lower'), this.P.over('s', 0, 1.35, 0.9, `Sell: ${this.pot} cr`)] : []; }
}
export const GAMES: Record<GameId, new (P: Port) => Game> = { cups: Cups, race: Race, auction: Auction, bell: Bell, song: Song, supper: Supper, quiz: Quiz, index: Index };
