import type * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { spend } from '../../../core/spare';
import type { PlanetBody } from '../../../render/planet';
import { FloorKit } from '../../../render/steads/delvefloor';
import { drawMouth } from '../../../render/steads/delvemouth';
import { Kit } from '../../../render/stationkit';
import { RULE, delveOf, planFloor, sortOf, type Delve, type Sort } from '../../../universe/delveplan';
import { properName } from '../../../universe/names';
import type { Prop, PropKind } from '../../../universe/openplan';

import { DelveRoom, RESTED, ROPE, type Diver } from './room';
import { SteadPlace, V, asSite, type Act, type Ctx, type Stead, type SteadMaker } from '../kit';
import { openMarket } from '../market';
import type { Soul } from '../../places/open';
import { markOf, relics, type Mark } from './save';
import { AGAIN, CAPTIVE, RELIC, RIVALS, TOP } from './words';

const DOOR = -13;
/** A door in the ground, somebody who minds the rope, and five to twelve floors. Keeps the floors either side of whoever is down there ready, so that a stair is only a stair. */
export class DelvePlace extends SteadPlace implements Diver {
  /** For tools/delve.mjs: every mouth there is, on one hill. */ static force: Sort | null = null;
  readonly mark: Mark; sort: Sort; delve: Delve; private kits = new Map<number, FloorKit>(); private at = 0; private out: THREE.Vector3 | null = null; private sill: number; private keeper: Soul; private name: string; private met = false; private back = 0; private guests: { s: Soul; name: string; line: string }[] = [];
  constructor(stead: Stead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); this.sort = DelvePlace.force ?? sortOf(body.def.seed, stead.nth); this.delve = delveOf(stead.seed, stead.tier, this.sort); this.mark = markOf(c, stead, body); this.most = 9;
    const r = this.rng, g = this.ground, sill = (this.sill = Math.max(g(0, DOOR), g(-2, DOOR + 1), g(2, DOOR + 1), g(0, DOOR + 2)) + 0.42), p = (k: PropKind, x: number, z: number, a: number, n = 0): Prop => ({ k, x, z, r: a, n, seed: hash32(stead.seed, x * 8, z * 8, 3) });
    const props = [p('fire', 6, 3, 0), p('bench', 6, 5.3, Math.PI), p('bench', 8.3, 3, -Math.PI / 2), p('ridge', 14.5, 7.5, -2.2), p('marquee', 17.5, -6, -1.1), p('stack', 8.6, -3.4, 0.3), p('barrels', 15.5, 2.5, 0.6), p('line', 19, 2.5, 0.9), p('lamp', 3.4, -5.5, 0), p('lamp', -4, 2, 0), ...(this.mark.r === 4 || (this.mark.r === 3 && this.mark.e) ? [p('dome', 1, 9.5, 2.9), p('bench', 3.7, 2.6, Math.PI / 2)] : [])];
    this.clear([{ x: 0, z: DOOR - 5, r: 12 }, { x: 0, z: DOOR + 5, r: 6 }, { x: 7, z: 3, r: 8 }, { x: 15, z: 5, r: 5 }, { x: 17.5, z: -6, r: 5 }]); const k = new Kit(); this.drawAll(k, props, true);
    for (const q of props) if (q.k !== 'fire' && q.k !== 'line' && q.k !== 'ridge' && q.k !== 'marquee' && q.k !== 'dome') { const w = q.k === 'bench' ? [0.9, 0.22, 0.45] : q.k === 'lamp' ? [0.14, 0.14, 3] : q.k === 'stack' ? [1.3, 0.7, 1.2] : [0.8, 0.7, 0.9]; this.S.box({ x: q.x, z: q.z, r: q.r, hx: w[0]!, hz: w[1]!, y0: g(q.x, q.z) - 1, y1: g(q.x, q.z) + w[2]!, top: true }); }
    this.later(() => {
      const lamps: typeof this.lamps = [], sparks: typeof this.sparks = [], fires: { x: number; y: number; z: number; size: number; smoke: number }[] = [], S = this.S, up = <T extends { y0?: number; y1?: number; y?: number; z: number }>(b: T): T => { b.z += DOOR; if (b.y0 !== undefined) { b.y0 += sill; b.y1! += sill; } if (b.y !== undefined) b.y += sill; return b; };
      const T = { box: (b: never) => S.box(up(b)), slab: (b: never) => S.slab(up(b)), lid: (b: never) => S.lid(up(b)) } as unknown as typeof S; k.at(0, sill, DOOR, () => drawMouth({ k, rng: new Rng(stead.seed ^ 0xd0), L: this.look, lamps, sparks, S: T, fires }, this.sort)); this.lamps.push(...lamps.map(up)); this.sparks.push(...sparks.map(up)); this.fires.push(...fires.map(up));
    }); this.lamps.push({ x: 6, y: g(6, 3) + 1, z: 3, c: [1, 0.5, 0.2], p: 2.6, r: 11, far: true }); this.fires.push({ x: 6, y: g(6, 3) + 0.12, z: 3, size: 0.9, smoke: 0.5, spit: 0.08 }); this.finish(k);
    const at = (x: number, z: number) => V(x, g(x, z), z), face = (x: number, z: number) => V(6 - x, 0, 3 - z).normalize(); this.name = properName(new Rng(stead.seed ^ 0x40be)); this.keeper = this.add({ pos: at(3.6, -2.5), seed: r.seed() & 0xffffff, face: V(-0.5, 0, 1).normalize(), cloth: [0.34, 0.2, 0.06] }); const M = this.mark;
    for (let i = 0; i < 4; i++) if (M.c & (1 << i)) { const q = CAPTIVE[(i + stead.seed) % CAPTIVE.length]!, x = 5.2 + i * 1.1, z = 5.2; const rr = new Rng(hash32(stead.seed, 0xca, i)); this.guests.push({ s: this.add({ pos: at(x, z), seed: rr.seed() & 0xffffff, face: face(x, z), pose: 'sit' }), name: properName(rr), line: q[2] }); }
    if (M.r === 4 || (M.r === 3 && M.e)) ROPE.forEach((q, i) => { const x = [3.9, 3.9, 2.9][i]!, z = [1.8, 3.4, 5][i]!; this.guests.push({ s: this.add({ pos: at(x, z), seed: q.look.seed, face: face(x, z), cloth: q.look.cloth as Rgb, trim: q.look.trim as Rgb, cast: q.look.cast % 3, pose: i < 2 ? 'sit' : 'stand' }), name: q.name, line: [RIVALS.camp, 'We have voted, and that one counts as ours as well. You may be in the photograph.', 'Hm. Good rope, this.'][i]! }); });
  }

  // ---- Up and down

  private kit(n: number): FloorKit { let k = this.kits.get(n); if (!k) this.kits.set(n, (k = new FloorKit(this.c.world, planFloor(this.delve, n)))); return k; }
  /** One more spoonful of the floors somebody might ask for next. */
  private brew(wants: readonly number[]) {
    for (const [n, k] of this.kits) if (n !== this.at && !wants.includes(n)) { k.dispose(); this.kits.delete(n); }
    for (const n of wants) { if (n < 1 || n > this.delve.floors) continue; const had = this.kits.has(n), k = this.kit(n); if (!had) return; if (!k.fine) { spend(2.5, () => k.step()); return; } }
  }
  /** How often somebody has fallen on the floor they are on. Each time the place is a little kinder about it, until they are through. */ falls = { n: 0, k: 0 }; get ease() { return Math.max(0.45, 1 - 0.18 * this.falls.k); }
  go(n: number, how: 'down' | 'up' | 'fall' | 'again', at?: THREE.Vector3) {
    // The walker in `c` is last frame's until the next one, and where it stands is where one will be put back outside.
    const c = this.c; if (c.room) { c.leave(); if (this.out) c.walker!.pos.copy(this.out); } else if (c.walker) this.out = c.walker.pos.clone(); n = Math.max(1, Math.min(this.delve.floors, n)); this.at = n; if (this.falls.n !== n) this.falls = { n, k: 0 }; const k = this.kit(n); k.rush(); const room = new DelveRoom(this, k, how); if (at) room.deck.door.pos.copy(at); c.enter(room, asSite(this.stead));
  }
  up() { this.c.leave(); }
  won() { this.c.done(asSite(this.stead), 'bottom'); }
  /** For looking at any of them: tools/delve.mjs. */
  dive(n: number, sort = this.sort, how: 'down' | 'up' | 'again' = 'down') { if (sort !== this.sort) { for (const k of this.kits.values()) k.dispose(); this.kits.clear(); this.sort = sort; this.delve = delveOf(this.stead.seed, this.stead.tier, sort); } const t = performance.now(); this.go(n, how); return [this.delve.floors, Math.round(performance.now() - t)]; }
  get now() { return this.kits.get(this.at) ?? null; }
  private get rested() { let n = 0; for (const [k, v] of Object.entries(this.mark.f)) if (v[2] & RESTED) n = Math.max(n, +k); return n; }

  // ---- Up here

  tick(dt: number) {
    const c = this.c, M = this.mark; if (c.room) { if (this.at) this.brew([this.at, this.at + 1, this.at - 1]); return; } if (this.at || this.out) { this.at = 0; this.back = 1.2; this.out = null; const w = c.walker; if (w?.on.body) { const q = this.body.quat, p = this.seat.global(0, this.ground(0, DOOR + 3.4) + 0.05, DOOR + 3.4, V()), on = this.seat.global(0, 2, 30, V()).sub(p).applyQuaternion(q); w.enter(p.applyQuaternion(q).add(this.body.pos), on); } }
    if (this.far < 45 && this.ready) this.brew(M.d > 1 ? [1, M.d] : [1]); else if (this.far > 300 && this.kits.size) this.brew([]);
    if (this.far < 40 && c.feet) c.found(asSite(this.stead), RULE[this.sort].what); if (this.talking && c.talk.isOpen && c.feet && Math.hypot(this.me.x - this.talking.x, this.me.z - this.talking.z) > 9) { c.talk.close(); this.talking = null; }
    if (this.back > 0 && c.feet && (this.back -= dt) <= 0) { this.met = true; c.shout(this.name, this.rng.pick(AGAIN)); } const d = Math.hypot(this.me.x - this.keeper.pos.x, this.me.z - this.keeper.pos.z); if (!this.met && c.free && d < 11) { this.met = true; this.keeper.pose = 'wave'; c.shout(this.name, this.has('met') ? `${this.culture.hello} It is still there. I checked.` : `${this.culture.hello} Come to the fire before you go and do anything deep.`); } if (this.met && this.keeper.pose === 'wave' && d < 4) this.keeper.pose = 'stand';
  }
  private talk(line?: string) {
    const c = this.c, T = TOP[this.sort], M = this.mark, first = !this.has('met'), n = this.delve.floors, me = { name: this.name, title: 'Minds the rope', at: this.keeper.pos }; if (first) this.done('met'); const R = relics(c), told = line ?? (first ? T.first : M.e ? (M.e === 1 ? T.kind : T.hard) : M.d ? `${this.rng.pick(AGAIN)} Floor ${M.d}, was it? There are ${n}.` : T.first);
    this.say(me, told, [
      ...(M.e ? [] : [{ label: 'What should I know?', pick: () => this.talk(T.tip) }, { label: 'How far down does it go?', pick: () => this.talk(`${n} floors. Every one has a stair up, and I will have hold of the other end. What you clear stays clear, and what you open stays open. There is a fire about half way, on floor ${this.delve.camp}. Rest there and you can come back to it.`) }]),
      { label: 'Have you anything to sell?', pick: () => { c.talk.close(); openMarket(c, this.stead, this.body); } }, ...(R.length ? [{ label: 'What are these things I keep bringing up?', pick: () => { c.talk.close(); c.read('From the bottom', R.map((s) => `${RELIC[s].name}. ${RELIC[s].text}\n${RELIC[s].use}`).join('\n\n')); } }] : []),
      { label: 'Tell me something from here', pick: () => this.talk(this.rng.pick([this.culture.tale, `We have a saying. “${this.rng.pick(this.culture.saying)}” I have never found a use for it up here.`, `${this.culture.manner} Down there nobody minds. That is how you can tell it is down there.`])) },
    ]);
  }
  acts(_feet: THREE.Vector3): Act[] {
    if (this.far > 40) return []; const M = this.mark, out: Act[] = [], y = this.sill + 0.8, c = this.c, go = (n: number) => () => { c.audio.close(0.5); this.go(n, 'down'); }, rest = this.rested, deep = Math.max(M.d, rest); out.push(this.act('down', -0.75, y, DOOR - 1.1, 2.1, M.d > 1 ? 'Go down to floor 1' : 'Go down', go(1))); if (deep > 1) out.push(this.act('deep', 0.75, y, DOOR - 1.1, 2.1, `Go back down to floor ${deep}`, go(deep)));
    const k = this.keeper; out.push(this.act('keeper', k.pos.x, k.pos.y + 1, k.pos.z, 2.6, `Talk to ${this.name}`, () => this.talk())); this.guests.forEach((g, i) => out.push(this.act(`g${i}`, g.s.pos.x, g.s.pos.y + 0.8, g.s.pos.z, 1.9, `Talk to ${g.name}`, () => this.say({ name: g.name, title: g.s.seed > 4100 && g.s.seed < 4104 ? RIVALS.title : 'Was a prisoner', at: g.s.pos }, g.line, []))));
    out.push(this.act('fire', 6, this.ground(6, 3) + 0.4, 3, 2.2, 'Warm up by the fire', () => { c.armed.kit.heal(); c.audio.purr(); c.say('Fully repaired'); }, { hold: 0.8 })); return out;
  }
  override dispose() { for (const k of this.kits.values()) k.dispose(); this.kits.clear(); super.dispose(); }
}
const make: SteadMaker = (s, b, c) => new DelvePlace(s, b, c);
export default make;
