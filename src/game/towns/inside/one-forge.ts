import * as THREE from 'three';
import { foundry, type ForgeSet } from '../../../render/inside-one-forge';
import { suitPart, type SuitId } from '../../../universe/bench';
import type { Act, Ctx, Sight } from '../../field';
import type { Guest } from '../../people';
import { DO } from './one-folk';
import { Inside } from './one-room';
import { BLOWS, POUR, blowFor, castable, gradeOf, heatAt, shiftPay } from './one-rules';
import type { InsideOf } from './index';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = (p: readonly number[]) => V(p[0], p[1], p[2]);
const METAL = 60;
type Cast = { id: SuitId; at: 'ready' | 'pouring' | 'full' | 'carried'; fill: number; since: number };
/** The Great Foundry. Whoever pays for the metal may pour something for themselves, once it is good enough; and there is always work at the hammer. */
export class Foundry extends Inside {
  private set: ForgeSet; private boss: Guest; private smith: Guest; private cast: Cast | null = null; private shift: { t: number; good: number; hit: number } | null = null; private lever: V3; private tank: V3; private anvil: V3; private rest = 0;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of); const d = this.deck, S = (this.set = foundry(d)), F = this.folk, m = S.m, X = S.X; d.seal(); this.lever = at(S.lever); this.tank = at(S.tank); this.anvil = at(S.anvil);
    this.boss = F.guest(1, 'founder', 'Master founder', m * 4.2, 10, Math.PI * -0.12 * m, () => this.founder(), { kin: 'korrum' }); this.smith = F.guest(2, 'hammer', 'Hammer driver', m * (X - 3.2), -8.6, m * -1.2, () => this.driver());
    const pit = X - 6.5; for (let i = 0; i < 4; i++) { const e = i % 2 ? 1 : -1, z = S.z0 + 14 + i * 2.9; F.hand(10 + i, e * (pit - 4.9), z, e * Math.PI / 2, i % 3 ? DO.haul : DO.point, { title: 'founder' }); }
    F.hand(20, 1.7, S.z0 + 9.3, -2.2, DO.haul, { title: 'furnace hand', line: 'She has not been let out since the town was built. We take turns being afraid of her.' }); F.hand(21, -1.7, S.z0 + 9.4, 2.2, DO.mind, { title: 'furnace hand' });
    F.hand(22, m * (X + 4), 1.7, Math.PI, DO.hammer, { title: 'pattern maker' }); F.hand(23, m * (X + 6.4), 8.5, 0, DO.sort, { title: 'pattern maker', line: 'It is made in wood first, so that it can be wrong cheaply.' }); F.hand(24, m * (X + 8.6), 4, -m * Math.PI / 2, null, { staff: false });
    F.hand(25, -m * (X - 0.6), S.z0 + 3.8, m > 0 ? Math.PI / 2 : -Math.PI / 2, DO.sit, { y: 4.2, sit: true, title: 'clerk of weights' }); F.hand(26, -m * (X - 3.1), -6, m > 0 ? Math.PI / 2 : -Math.PI / 2, null, { y: 4.2, staff: false });
    for (let i = 0; i < 3; i++) F.hand(30 + i, m * -5.4 + (i - 1) * 0.9, 15.6, Math.PI, DO.sit, { sit: true, staff: false });
    F.way(-4, 13, 4, 12.2); F.way(-m * (X - 2.6), 13.5, -m * (X - 6), 9); F.way(m * 6, 6.6, m * (X + 3), 6.7); F.way(-m * (X - 2.6), S.z0 + 5, -m * (X - 2.6), 4.6, 4.2); F.way(-1.6, 0, -1.6, S.z0 + 13); F.way(1.7, S.z0 + 13, 1.7, 0); F.stroll(9);
  }
  protected step(dt: number) {
    const S = this.set, c = this.c, K = this.cast, me = c.feet; this.rest -= dt;
    if (K && me) {
      if (K.at === 'ready' || K.at === 'pouring') {
        const on = K.at === 'pouring' ? c.input.held('KeyE') && me.distanceTo(this.lever) < 2.6 : false; S.tip(on ? 1 : 0); S.pouring(on);
        if (on) { K.fill += dt / POUR.secs; if (Math.floor(K.fill * 12) !== Math.floor((K.fill - dt / POUR.secs) * 12)) c.audio.tink('carbine', 0.25, 0.2 + K.fill * 0.5); if (K.fill >= 1.06) this.poured('It ran over the top. The founder looked at the floor, and then at you.'); } else if (K.at === 'pouring') this.poured(null);
        S.fill(K.fill);
      } else if (K.at === 'full' || K.at === 'carried') { K.since += dt; const h = heatAt(K.since); if (K.at === 'carried') S.part(h, this.before(0.8, 0.95)); else S.part(h, [S.mould[0], S.mould[1] + 0.12, S.mould[2]]); }
    }
    const W = this.shift; if (!W) { const u = (this.t * 0.55) % 1; S.hammer(u < 0.82 ? Math.min(1, u * 1.9) : (1 - u) / 0.18); S.bar(0.6); return; }
    const was = W.t; W.t += dt; const next = BLOWS.find((b) => b > W.t), last = [...BLOWS].reverse().find((b) => b <= W.t) ?? -9; S.bar(1 - W.t / 26); S.hammer(next === undefined ? 1 : next - W.t < 0.16 ? (next - W.t) / 0.16 : Math.min(1, (W.t - last) / 0.6));
    if (BLOWS.some((b) => was < b && W.t >= b)) { c.audio.rap('metal', 1, 1); c.audio.rumble(0.35, 0.7, 'thud'); c.shake(0.12); }
    if (W.t > BLOWS[BLOWS.length - 1]! + 1.2 || !me || me.distanceTo(this.anvil) > 5) this.knock();
  }
  private poured(bad: string | null) { const S = this.set, K = this.cast!; S.tip(0); S.pouring(false); K.at = 'full'; K.since = 0; S.fill(0); this.c.audio.machine('stop', 0.6); if (bad) this.c.say('Too much metal', bad, true); else this.c.say(K.fill < POUR.lo ? 'The mould is not quite full' : K.fill > POUR.hi ? 'A little over the line' : 'Filled to the line', 'Take the casting out. Quench it when it is cherry red, not before.'); }
  private quench() {
    const c = this.c, K = this.cast!, h = heatAt(K.since), g = gradeOf(K.fill, h), P = suitPart(K.id), suit = c.deals.p.suit; this.cast = null; this.set.part(-1); c.audio.spout(1, 1); c.audio.rap('metal', 0.8, 0.4);
    const why = h > 0.52 ? 'It went in too hot and cracked' : h < 0.36 ? 'It went in too cold and stayed soft' : K.fill < POUR.lo ? 'There was not enough metal in it' : 'It has a skirt where it ran over';
    if (g === 'fine') { suit[K.id] = (suit[K.id] ?? 0) + 1; this.done('poured'); c.deals.earn(0); c.audio.discover(); c.announce('A fine casting', `${P.name}. ${P.gives(suit[K.id])}`); this.say(this.boss, 'That is a proper piece. I will tell people I stood near it.'); }
    else if (g === 'sound') { c.pack.add('titanium', 4); c.audio.confirm(); c.say('A sound casting, but not a fine one', `${why}. You keep it as titanium x4. You can pour again.`); }
    else { c.pack.add('scrapmetal', 3); c.audio.deny(); c.say('It goes back in the pot', `${why}. You keep the scrap. You can pour again.`, true); this.say(this.boss, 'My first forty looked like that. You are ahead of me.'); }
  }
  private knock() { const W = this.shift!; this.shift = null; this.rest = 2; const n = this.times('shift', 4), pay = shiftPay(W.good, n); if (W.good < 3) { this.say(this.smith, 'It comes up, you turn it. It comes down, you do not. Have another go.'); return; } this.again('shift', 4); this.c.deals.earn(pay); this.c.audio.coin(); this.c.say(`${W.good} of ${BLOWS.length} blows in time`, `Paid ${pay} credits`); if (W.good === BLOWS.length) this.say(this.smith, 'Every one. I have only seen that done by the hammer.'); }
  protected stop() { this.shift = null; if (this.cast) { this.set.pouring(false); this.set.tip(0); } }

  private founder() {
    const c = this.c, list = castable(c.deals.p.suit, this.of.seed), have = c.deals.p.credits, iron = c.pack.count('iron') >= 6;
    const g = this.boss; if (this.has('poured')) return this.talk(g, 'You have had yours. One fine piece to a customer, that is the rule of the house, or we would never get a bell out of the door. The hammer always needs hands.', [this.ask()]);
    if (this.cast) return this.talk(g, this.cast.at === 'ready' ? 'It is all set. Hold the lever over and watch the gauge. Let go at the green mark.' : 'Do not talk to me, talk to the metal. Cherry red, then into the tank.');
    if (!list.length) return this.talk(g, 'I would let you pour something, but there is nothing on you I could better. I do not say that often. I did not enjoy it.', [this.ask()]);
    this.talk(g, 'Everybody who comes in may pour one piece for themselves. Metal is sixty credits, or bring six iron. Pour to the line, quench at cherry red. If it is good you wear it. If it is not, you will know, because I will be quiet.', [...list.map((id) => { const P = suitPart(id); return { label: `Pour a part: ${P.name}`, note: P.gives((c.deals.p.suit[id] ?? 0) + 1), off: !iron && have < METAL ? `Metal costs ${METAL} credits, or 6 iron` : undefined, pick: () => { this.shut(); if (iron) c.pack.take('iron', 6); else c.deals.earn(-METAL); this.cast = { id, at: 'ready', fill: 0, since: 0 }; this.set.part(null); c.say('The mould is ready', 'Hold the lever to pour. Let go at the green mark on the gauge.'); c.audio.machine('wake', 0.7); } }; }), this.ask()]);
  }
  private ask() { return { label: 'What is being made today?', pick: () => this.talk(this.boss, ['Bells. A town on the coast has asked for one that can be heard and one that can be ignored.', 'Propeller blades, eleven tonnes each. They will spend their lives under water and nobody will ever say how good the finish is.', 'A gate. They wanted it to look as if it had always been there. That costs extra.'][this.of.seed % 3]!) }; }
  private driver() { this.talk(this.smith, 'I drive, you turn. When the hammer lifts off the bar, turn it, quick. Twelve blows, and it gets faster as it cools. I pay by the blow.', [{ label: 'Work a shift', note: `Up to ${shiftPay(BLOWS.length, this.times('shift', 4))} credits`, pick: () => { this.shut(); this.shift = { t: 0, good: 0, hit: -1 }; this.c.say('Stand at the hammer', 'Press E each time it lifts off the bar.'); } }]); }

  protected offers(): Act[] {
    const c = this.c, K = this.cast, W = this.shift, out: Act[] = [];
    if (K?.at === 'ready' || K?.at === 'pouring') out.push({ key: 'pour', pos: this.lever, reach: 1.9, label: K.at === 'pouring' ? 'Let go at the green mark' : 'Hold to pour', do: () => { K.at = 'pouring'; c.audio.machine('beam', 0.5); } });
    if (K?.at === 'full') out.push({ key: 'take', pos: at(this.set.mould).setY(0), reach: 2.3, label: 'Take the casting with the tongs', do: () => { K.at = 'carried'; c.audio.rap('metal', 1, 0.3); } });
    if (K?.at === 'carried') out.push({ key: 'quench', pos: this.tank, reach: 2.1, label: 'Quench it', do: () => this.quench() });
    if (W) out.push({ key: 'turn', pos: this.anvil, reach: 3, label: 'Turn the bar', do: () => { const i = blowFor(W.t); if (i >= 0 && i > W.hit) { W.hit = i; W.good++; c.audio.click(1); } else { c.audio.click(1, true); W.hit = Math.max(W.hit, BLOWS.findIndex((b) => b > W.t) - 1); } } });
    else if (this.up(this.smith) && this.rest <= 0) out.push({ key: 'shift', pos: this.anvil, reach: 1.7, label: 'Work at the hammer', do: () => this.driver() });
    return out;
  }
  override sights(): Sight[] {
    const K = this.cast, p = !K ? null : K.at === 'ready' || K.at === 'pouring' ? this.lever : K.at === 'full' ? at(this.set.mould).setY(0) : this.tank; if (this.upset) return [];
    if (p) return [{ key: 'pour', pos: p.clone().setY(2.5), label: K!.at === 'ready' || K!.at === 'pouring' ? 'Your mould' : K!.at === 'full' ? 'Your casting' : 'Quenching tank', sub: K!.at === 'pouring' ? `${Math.round(K!.fill * 100)}% full` : K!.at === 'carried' ? (heatAt(K!.since) > 0.62 ? 'Yellow hot' : heatAt(K!.since) > 0.52 ? 'Orange' : heatAt(K!.since) > 0.36 ? 'Cherry red' : 'Going grey') : '', job: true, edge: true }];
    if (this.shift) return [{ key: 'bar', pos: this.anvil.clone().setY(2.4), label: 'Drop hammer', sub: `${this.shift.good} blows in time`, job: true }]; return [];
  }
}
