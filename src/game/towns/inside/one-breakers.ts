import * as THREE from 'three';
import { hash32 } from '../../../core/rng';
import { SLATE, font } from '../../../render/inside-one-board';
import { BELT, hulk, type HulkSet } from '../../../render/inside-one-hulk';
import { ITEM } from '../../../universe/items';
import type { Act, Ctx, Sight } from '../../field';
import type { Guest } from '../../people';
import { DO } from './one-folk';
import { Inside } from './one-room';
import { BELTRUN, HULKS, beltList, beltPay, seams, type Seam } from './one-rules';
import type { InsideOf } from './index';

const at = (p: readonly number[], y = p[1]!) => new THREE.Vector3(p[0], y, p[2]);
const SPEED = 1.05, GAP = 1.75, REACH = 0.42;
/** The Breaking Yard. Pick a ship and take her apart before the tide wants the cradle, and mind what is still in the pipes; or stand at the belt and take the good out of the bad. */
export class Yard extends Inside {
  private set: HulkSet; private master: Guest; private keeper: Guest; private weigher: Guest; private job: { i: number; list: Seam[]; done: boolean[]; t: number; cut: { i: number; t: number } | null; got: Record<string, number>; vent: number } | null = null; private belt: { t: number; list: boolean[]; took: Set<number>; good: number; bad: number } | null = null; private grab = 0; private hiss = 0; private clear = 0;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of); const S = (this.set = hulk(this.deck)), F = this.folk, m = S.m, X = S.X, G = (x: number) => m * x; this.deck.seal(); S.berth(null, 0);
    this.master = F.guest(1, 'master', 'Yard master', S.master[0], S.master[2], -0.5 * m, () => this.yard(), { reach: 3, kin: 'unowned' }); this.keeper = F.guest(2, 'stores', 'Keeper of the stores', G(X + 7.5), 9, -m * Math.PI / 2, () => this.shelf(), { reach: 3.3 }); this.weigher = F.guest(3, 'belt', 'Belt foreman', S.claw[0] + m * 1.7, S.claw[2] + 2.2, Math.PI * -0.2 * m, () => this.foreman(), { reach: 2.6, kin: 'korrum' });
    F.hand(10, G(X - 0.9), -2, -m * Math.PI / 2, DO.sit, { sit: true, title: 'weigh clerk', line: 'By weight she is worth more than she cost. I would not tell the people who built her.' }); for (let i = 0; i < 4; i++) { const b = S.claw[0] + m * 1.15, z = [-13, -9.5, -6, 1.2][i]!; F.hand(11 + i, b, z, -m * Math.PI / 2, DO.sort, { title: 'picker' }); }
    F.hand(20, G(5.2), 11.2, 0.2, DO.hammer, { title: 'breaker' }); F.hand(21, G(6.2), S.z0 + 4.7, Math.PI, DO.haul, { title: 'breaker' }); F.hand(22, -1.4, S.z0 + 4.4, Math.PI, DO.point, { title: 'rigger', line: 'We take the lamps out first. Nobody likes to do the rest with the lights on.' }); F.hand(23, 1.6, S.z0 + 4.5, Math.PI + 0.3, DO.carry, { title: 'breaker' }); F.hand(24, -G(X - 6.9), 10.8, -m * 1.1, DO.mind, { staff: false }); F.hand(25, G(X - 2.75), -9, -m * Math.PI / 2, null, { y: 4.3, staff: false }); F.hand(26, G(X - 2.75), -7.6, -m * Math.PI / 2, DO.mind, { y: 4.3, staff: false });
    for (const e of [-0.7, 0.7]) F.hand(30 + e, G(3.8) + e, 16.55, Math.PI, DO.sit, { sit: true, staff: false }); F.hand(33, G(X + 3.6), 5, Math.PI, DO.mind, { staff: false });
    F.way(-3, 14, 3, 12.4); F.way(-m * 6.6, 3.2, -m * 6.6, -16); F.way(m * 7.4, -14, m * 7.4, 3); F.way(-5, 4.6, 5, 4.4); F.way(m * 8, 9, m * (X + 4), 9.1); F.way(m * (X - 1.9), S.z0 + 3, m * (X - 1.9), 4.6, 4.3); F.stroll(9);
  }
  private left(i: number) { return !this.has(HULKS[i]!.id); }
  protected step(dt: number) {
    const c = this.c, S = this.set, J = this.job, me = c.feet; this.grab = Math.max(0, this.grab - dt * 2.2); S.grab(this.grab); this.chalk(); if (this.clear > 0 && (this.clear -= dt) <= 0 && !this.job) S.berth(null, 0); this.run(dt); if (!J || !me) return;
    const was = J.t; J.t -= dt; if (J.t < 10 && Math.floor(was) !== Math.floor(J.t)) c.audio.click(0.8); S.gas(J.list.map((s, i) => s.gas && !J.done[i])); if ((this.hiss -= dt) < 0) { this.hiss = 1.1; const n = J.list.findIndex((s, i) => s.gas && !J.done[i] && me.distanceTo(at(S.seams[i]!.at)) < 4.5); if (n >= 0) c.audio.whoosh(0.5); }
    const K = J.cut; if (K) { const s = J.list[K.i]!, on = c.input.held('KeyE') && me.distanceTo(at(S.seams[K.i]!.at)) < 2.2; S.spark(on ? [...S.seams[K.i]!.face] as [number, number, number] : null); if (!on) { J.cut = null; J.t = Math.max(J.t, 0.1); } else { K.t += dt; if (Math.floor(K.t * 5) !== Math.floor((K.t - dt) * 5)) c.audio.tink('carbine', 0.3, 0.3 + (K.t / s.secs) * 0.4); if (K.t >= s.secs) this.open(K.i); } }
    if (J.vent > 0) { J.vent = c.input.held('KeyE') && me.distanceTo(at(S.valve)) < 2.2 ? J.vent + dt : 0; if (J.vent > 4) { J.vent = 0; J.list.forEach((s) => { s.gas = false; }); c.audio.whoosh(1); c.audio.confirm(); c.say('The pipes are empty', 'It is safe to cut anywhere.'); } }
    if (this.job && J.t <= 0) this.finish();
  }
  private open(i: number) {
    const c = this.c, J = this.job!, S = this.set, s = J.list[i]!; J.cut = null; S.spark(null); J.done[i] = true; S.peel(i); c.audio.crash(0.4, 0.8);
    if (s.gas) { c.audio.crash(1, 1); c.shake(0.5); c.hurt(34); c.say('There was gas behind it', 'What was in there has burned.', true); } else { c.pack.add(s.item, s.n); J.got[s.item] = (J.got[s.item] ?? 0) + s.n; c.audio.confirm(); c.say(`${ITEM[s.item]!.name} x${s.n}`, `${J.done.filter((q) => !q).length} seams left`); }
    if (J.done.every(Boolean)) this.finish();
  }
  private finish() {
    const c = this.c, J = this.job!, S = this.set, H = HULKS[J.i]!, n = J.done.filter(Boolean).length, all = n === J.list.length, pay = all ? 60 + J.i * 70 + Math.round(J.t) * 2 : 0; this.job = null; S.spark(null); S.gas([]); this.done(H.id); this.clear = 6; const list = Object.entries(J.got).map(([id, k]) => `${ITEM[id]!.name} x${k}`).join(', ');
    if (pay) { c.deals.earn(pay); c.audio.coin(); } else c.audio.horn(9, 0.6); c.say(all ? 'She is stripped' : `Time is up. ${n} of ${J.list.length} seams`, `${list || 'Nothing came out of her'}${pay ? `, and ${pay} credits` : ''}`, !n); this.say(this.master, all ? 'Clean to the ribs. I have hired people for less.' : n ? 'The tide does not wait. What you have, you keep.' : 'She has gone out the way she came in. That is rare. I will tell the others.');
  }
  private yard() {
    const g = this.master; if (this.job) return this.talk(g, 'She is on the cradle and the clock is running. The yellow frames are where she comes apart. If it smokes green, it is not smoke.');
    const open = HULKS.map((_h, i) => i).filter((i) => this.left(i)); if (!open.length) return this.talk(g, 'You have had all three. There will be others, there always are. Somebody is building them right now, and feeling very pleased.', [this.why()]);
    this.talk(g, 'I let visitors strip one. You keep what comes out of her. Stand at a yellow frame and hold the torch on it. Where green is leaking out there is gas behind the plate, and it will take your eyebrows. The valve by her nose empties the pipes, if you have the patience.', [...open.map((i) => { const h = HULKS[i]!; return { label: h.name, note: h.note, pick: () => this.start(i) }; }), this.why()]);
  }
  private why() { return { label: 'Do you mind it, taking ships apart?', pick: () => this.talk(this.master, 'I was built to weld them. Same joints, same torch. They told me it would feel like the opposite. It does not. You learn a thing twice, that is all, once in each direction.') }; }
  private start(i: number) { this.shut(); const H = HULKS[i]!, list = seams(H, hash32(this.of.seed, i, 0x5a)); this.job = { i, list, done: list.map(() => false), t: H.secs, cut: null, got: {}, vent: 0 }; this.clear = 0; this.set.berth(i, list.length); this.c.audio.horn(4, 0.6); this.c.audio.rumble(0.5, 0.8, 'thud'); this.c.say(`${H.name} is on the cradle`, `${H.secs} seconds. Hold E at a yellow frame to cut it.`); }

  // ---- The belt
  private run(dt: number) {
    const S = this.set, B = this.belt, mark = S.claw[2] - (S.z0 + 4); if (!B) { for (let i = 0; i < BELT; i++) { const u = (this.t * SPEED + i * GAP) % (BELT * GAP); S.belt(i, u < S.long ? u : null, hash32(this.of.seed, i, 4) % 3 === 0); } return; }
    B.t += dt; for (let i = 0; i < BELT; i++) S.belt(i, null, false); for (let k = 0; k < B.list.length; k++) { const u = B.t * SPEED - k * GAP + mark - 6; if (u > 0 && u < S.long && !B.took.has(k)) S.belt(k % BELT, u, B.list[k]!); }
    const last = B.t * SPEED - (B.list.length - 1) * GAP - 6; if (last > 1.2 || !this.c.feet || this.c.feet.distanceTo(at(S.claw)) > 7) this.tally();
  }
  private pick() {
    const B = this.belt!, c = this.c; this.grab = 1; const k = B.list.findIndex((_g, i) => !B.took.has(i) && Math.abs(B.t * SPEED - i * GAP - 6) < REACH); if (k < 0) { c.audio.click(1, true); return; } B.took.add(k); if (B.list[k]) { B.good++; c.audio.confirm(); } else { B.bad++; c.audio.deny(); }
  }
  private tally() { const B = this.belt!, c = this.c, n = this.times('belt', 4), pay = beltPay(B.good, B.bad, n), all = B.list.filter(Boolean).length; this.belt = null; if (!B.good && !B.bad) { this.say(this.weigher, 'You have to pull the lever. That is most of it.'); return; } this.again('belt', 4); if (pay) { c.deals.earn(pay); c.audio.coin(); } c.say(`${B.good} of ${all} boards saved${B.bad ? `, and ${B.bad} lumps of scrap` : ''}`, pay ? `Paid ${pay} credits` : 'No pay. Scrap in the good bin costs more than it earns.', !pay); if (B.good === all && !B.bad) { c.pack.add('circuit', 1); this.say(this.weigher, 'All of them, and nothing else. Keep one. I counted wrong on purpose.'); } }
  private foreman() { const g = this.weigher; if (this.belt) return this.talk(g, 'Watch the belt, not me.'); this.talk(g, 'Boards with lights on are worth having. Everything else goes in the furnace. When a board is under the claw, pull. Pull on scrap and I take it off your pay.', [{ label: 'Work the claw', note: `Up to ${beltPay(BELTRUN.good, 0, this.times('belt', 4))} credits. Takes half a minute`, pick: () => { this.shut(); this.belt = { t: 0, list: beltList(hash32(this.of.seed, this.times('belt', 4), Math.floor(this.c.time))), took: new Set(), good: 0, bad: 0 }; this.c.audio.machine('wake', 0.8); this.c.say('Stand at the claw', 'Press E when a board with lights is between the green marks.'); } }]); }

  // ---- The stores
  private shelf() { const g = this.keeper, c = this.c; this.talk(g, 'Out of the last hundred ships. All of it works, or worked. I test everything twice, once for the customer and once because I enjoy it.', (['wiring', 'circuit', 'titanium', 'powercell', 'coil'] as const).map((id) => { const I = ITEM[id]!, cost = Math.round(I.worth * 1.3); return { label: I.name, note: `${cost} credits. You have ${c.pack.count(id)}`, off: c.deals.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { c.deals.earn(-cost); c.pack.add(id, 1); c.audio.coin(); this.shelf(); } }; })); }
  private chalk() {
    const J = this.job, C = SLATE[this.of.style], t = J ? Math.ceil(J.t) : 0; this.set.board.show(J ? `${J.i}:${t}:${J.done.filter(Boolean).length}` : `idle${HULKS.map((h) => this.has(h.id))}`, (g, W, H) => {
      g.fillStyle = C[0]; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = C[1]; g.font = font(H * 0.13);
      if (J) { g.fillText(HULKS[J.i]!.name, W * 0.04, H * 0.18); g.textAlign = 'right'; g.fillStyle = t < 11 ? '#ff7a4a' : C[2]; g.font = font(H * 0.5); g.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, W * 0.95, H * 0.6); J.done.forEach((q, i) => { g.fillStyle = q ? '#7fd08a' : 'rgba(255,255,255,.18)'; g.fillRect(W * 0.04 + (i % 5) * W * 0.085, H * (0.42 + Math.floor(i / 5) * 0.24), W * 0.07, H * 0.17); });return; }
      g.fillText('Waiting for the cradle', W * 0.04, H * 0.18); HULKS.forEach((h, i) => { const gone = this.has(h.id); g.globalAlpha = gone ? 0.4 : 1; g.fillStyle = C[2]; g.font = font(H * 0.13); g.fillText(h.name, W * 0.04, H * (0.42 + i * 0.2)); g.fillStyle = C[1]; g.textAlign = 'right'; g.font = font(H * 0.11); g.fillText(gone ? 'Broken up' : `${h.seams} seams, ${h.secs} s`, W * 0.96, H * (0.42 + i * 0.2)); g.textAlign = 'left'; }); g.globalAlpha = 1;
    });
  }
  protected override stop() { if (this.job) { this.job = null; this.set.spark(null); this.set.gas([]); } this.belt = null; }
  protected offers(): Act[] {
    const J = this.job, S = this.set, out: Act[] = [], c = this.c; if (this.belt) out.push({ key: 'claw', pos: at(S.claw).setX(S.claw[0] + S.m * 1.2), reach: 2.6, label: 'Pull the lever', do: () => this.pick() });
    if (J) { J.list.forEach((s, i) => { if (!J.done[i]) out.push({ key: `seam${i}`, pos: at(S.seams[i]!.at), reach: 1.5, label: J.cut?.i === i ? `Cutting. ${Math.round((J.cut.t / s.secs) * 100)}%` : s.gas ? 'Hold to cut. There is gas behind it' : 'Hold to cut', do: () => { J.cut = { i, t: 0 }; c.audio.machine('beam', 0.7); } }); }); if (J.list.some((s, i) => s.gas && !J.done[i])) out.push({ key: 'valve', pos: at(S.valve), reach: 1.7, label: J.vent ? `Emptying the pipes. ${Math.round((J.vent / 4) * 100)}%` : 'Hold to empty the pipes', do: () => { J.vent = 0.01; c.audio.whoosh(0.8); } }); }
    return out;
  }
  override sights(): Sight[] {
    const J = this.job, S = this.set; if (this.upset) return []; if (this.belt) return [{ key: 'claw', pos: at(S.claw, 3.9), label: 'Claw', sub: `${this.belt.good} saved`, job: true }]; if (!J) return []; const me = this.c.feet; let best = -1, d = 1e9; J.list.forEach((_s, i) => { const k = me ? me.distanceTo(at(S.seams[i]!.at)) : 0; if (!J.done[i] && k < d) { d = k; best = i; } });
    return best < 0 ? [] : [{ key: 'seam', pos: at(S.seams[best]!.face, 3), label: 'Seam', sub: `${Math.ceil(J.t)} seconds left`, css: J.list[best]!.gas ? '#8fe08a' : undefined, job: true, edge: true }];
  }
}
