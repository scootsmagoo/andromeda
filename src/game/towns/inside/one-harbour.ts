import * as THREE from 'three';
import { hash32 } from '../../../core/rng';
import { SLATE, font } from '../../../render/inside-one-board';
import { BAYS, exchange, type QuaySet } from '../../../render/inside-one-quay';
import type { Act, Ctx, Sight } from '../../field';
import type { Guest } from '../../people';
import { DO } from './one-folk';
import { Inside } from './one-room';
import { RACE, field, place, winner, type Runner } from './one-rules';
import type { InsideOf } from './index';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = (p: readonly number[]) => V(p[0], p[1], p[2]);
const LOAD = 8, CLOCK = 105;
/** The Cargo Exchange. A pile that has to be somewhere else before the crane wants the floor, and four ships on the board with money on them. */
export class Exchange extends Inside {
  private set: QuaySet; private tally: Guest; private bookie: Guest; private job: { left: number[]; t: number; hand: number; done: number[]; wrong: number } | null = null;
  private race: { f: Runner[]; seed: number; t: number; on: number; stake: number; win: number; paid: boolean } | null = null; private next: { f: Runner[]; seed: number };
  constructor(c: Ctx, of: InsideOf) {
    super(c, of); const d = this.deck, S = (this.set = exchange(d)), F = this.folk, m = S.m, X = S.X; d.seal(); this.next = this.fresh();
    this.tally = F.guest(1, 'tally', 'Tally clerk', m * (X + 8.6), 10.4, -m * Math.PI / 2, () => this.office(), { reach: 3.4 }); this.bookie = F.guest(2, 'odds', 'Arrivals clerk', 0, 8.4, 0, () => this.odds(), { reach: 3, kin: 'veshi' });
    F.hand(10, m * (X + 4), 6.2, 0, DO.sit, { sit: true, title: 'ledger clerk', line: 'We had a box once that said Do Not Open. So we did not. It has been here thirty years, and it is very popular.' }); for (const e of [-1, 1]) for (let i = 0; i < 2; i++) F.hand(12 + i + e, e * 7.6, 10.6 + i * 3.4, e * Math.PI / 2, DO.sit, { sit: true, title: 'shipping agent' });
    F.hand(20, 2.4, -4.1, -Math.PI / 2, DO.carry, { title: 'porter' }); for (const [i, b] of S.bays.entries()) { const o = Math.sign(b[0]); F.hand(21 + i, b[0] + o * 2.15, b[2] + (i % 2 ? 0.7 : -0.7), o * Math.PI / 2, i % 2 ? DO.sort : DO.haul, { title: 'stower' }); }
    for (let i = 0; i < 4; i++) F.hand(30 + i, (i < 2 ? -1 : 1) * (4 + (i % 2) * 1.1), 15.55, Math.PI, DO.sit, { sit: true, staff: false }); for (let i = 0; i < 3; i++) F.hand(40 + i, -1.9 + i * 1.9 + 0.6, 11.4 + (i % 2) * 0.7, Math.PI, i === 1 ? DO.point : null, { staff: false }); F.hand(45, m * (X - 3), -4, -m * Math.PI / 2, DO.mind, { y: 4.4, staff: false });
    F.way(-3.4, 13.4, 3.4, 13); F.way(-m * 6, 6.6, m * 6, 6); F.way(m * (X - 1.9), 11.9, m * (X + 2.6), 13); F.way(2.6, 3, 2.6, -14); F.way(-2.6, -14, -2.6, 3); F.way(m * (X - 1.9), S.z0 + 10.6, m * (X - 1.9), 3, 4.4); F.stroll(10); S.pile(LOAD);
  }
  private fresh() { const seed = hash32(this.of.seed, this.times('bet', 60), 0xbe7); return { f: field(seed), seed }; }
  protected step(dt: number) {
    const c = this.c, S = this.set, J = this.job, R = this.race;
    if (J) {
      const was = J.t; J.t -= dt; if (J.t < 10 && Math.floor(was) !== Math.floor(J.t)) c.audio.click(0.8);
      if (J.hand >= 0 && c.feet) { const w = this.way; S.hold(J.hand, this.before(0.72, 0.72), Math.atan2(w.x, w.z)); } if (J.t <= 0) this.finish();
    }
    if (R) {
      const was = R.t; R.t += dt; if (Math.floor(R.t * 1.4) !== Math.floor(was * 1.4)) c.audio.click(0.15); const xs = R.f.map((q, i) => place(q, i, R.seed, Math.max(0, R.t - 2))), home = xs.some((x) => x >= 1);
      if (home && !R.paid) { R.paid = true; const won = R.win === R.on, q = R.f[R.win]!; c.audio.horn((R.seed & 255) / 255, 0.6, true); if (won) { const n = Math.round(R.stake * q.pays); c.deals.earn(n); c.audio.coin(); c.say(`${q.name} is in first`, `You win ${n} credits`); this.say(this.bookie, 'I would like it known that I am smiling. This is it.'); } else c.say(`${q.name} is in first`, `You had ${R.f[R.on]!.name}. ${R.stake} credits lost`, true); R.t = Math.max(R.t, RACE + 4); }
      if (R.paid && R.t > RACE + 11) { this.race = null; this.next = this.fresh(); }
    }
    this.chalk();
  }
  /** The board: four lanes of water, and who is where in them. */
  private chalk() {
    const R = this.race, f = R?.f ?? this.next.f, seed = R?.seed ?? this.next.seed, t = R ? Math.max(0, R.t - 2) : 0, C = SLATE[this.of.style], k = R ? Math.floor(R.t * 12) : -1;
    this.set.board.show(`${seed}:${k}`, (g, W, H) => {
      g.fillStyle = C[0]; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.fillStyle = C[1]; g.font = font(H * 0.085); g.textAlign = 'left'; g.fillText(R ? (R.paid ? `First in: ${R.f[R.win]!.name}` : 'Coming in now') : 'Due this hour', W * 0.02, H * 0.09); g.textAlign = 'right'; g.fillText(this.of.town, W * 0.98, H * 0.09); const x0 = W * 0.34, x1 = W * 0.93, h = (H * 0.8) / 4;
      f.forEach((q, i) => { const y = H * 0.18 + h * (i + 0.5), x = x0 + (x1 - x0) * Math.min(1, place(q, i, seed, t)); g.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.07)'; g.fillRect(0, y - h / 2 + 2, W, h - 4); g.textAlign = 'left'; g.fillStyle = R && R.on === i ? '#ffffff' : C[2]; g.font = font(h * 0.44); g.fillText(q.name, W * 0.02, y - h * 0.08); g.fillStyle = C[1]; g.font = font(h * 0.26); g.fillText(`pays ${q.pays} for 1${R && R.on === i ? `, ${R.stake} on it` : ''}`, W * 0.02, y + h * 0.29);
        g.strokeStyle = C[1]; g.globalAlpha = 0.4; g.lineWidth = 2; g.setLineDash([6, 12]); g.beginPath(); g.moveTo(x0, y + h * 0.26); g.lineTo(x1, y + h * 0.26); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; g.save(); g.translate(x, y); const s = h * 0.36; g.fillStyle = BAYS[i]!.css; g.beginPath(); g.moveTo(s * 1.2, 0); g.lineTo(-s * 0.2, -s * 0.52); g.lineTo(-s * 1.5, -s * 0.42); g.lineTo(-s * 1.2, 0); g.lineTo(-s * 1.5, s * 0.42); g.lineTo(-s * 0.2, s * 0.52); g.fill(); if (t > 0 && !R?.paid) { g.fillStyle = '#ffb86a'; g.beginPath(); g.moveTo(-s * 1.4, -s * 0.2); g.lineTo(-s * (1.9 + 0.5 * Math.sin(k * 2 + i)), 0); g.lineTo(-s * 1.4, s * 0.2); g.fill(); } g.restore(); });
      g.strokeStyle = C[2]; g.lineWidth = 4; g.beginPath(); g.moveTo(x1 + h * 0.3, H * 0.19); g.lineTo(x1 + h * 0.3, H * 0.97); g.stroke();
    });
  }
  private office() {
    const g = this.tally, n = this.times('load', 5), pay = this.pay(n);
    if (this.job) return this.talk(g, 'It is on the floor in the hall, and the clock is running. The label is the bay. That is the whole of the trade.');
    this.talk(g, `There are ${LOAD} small crates in the hall that ought to be in the bays, and the crane wants the floor. The colour on the crate is the colour of the bay. ${CLOCK} seconds. I pay ${pay} a crate, and I take it back for any I find in the wrong place.`, [{ label: 'Move the load', note: `Up to ${pay * LOAD + 40} credits`, pick: () => { this.shut(); const r = hash32(this.of.seed, n, 0x10ad); this.job = { left: Array.from({ length: LOAD }, (_, i) => (i + (r >>> 3)) % 4).sort((a, b) => (hash32(r, a, 1) & 63) - (hash32(r, b, 2) & 63)), t: CLOCK, hand: -1, done: [0, 0, 0, 0], wrong: 0 }; for (let i = 1; i < LOAD; i++) { const j = hash32(r, i) % (i + 1), L = this.job.left; [L[i], L[j]] = [L[j]!, L[i]!]; } for (let i = 0; i < 4; i++) this.set.stowed(i, 0); this.set.pile(LOAD); this.c.audio.horn(0.15, 0.5); this.c.say('The clock is running', 'Take a crate from the pile in the hall.'); } },
      { label: 'What is in them?', pick: () => this.talk(g, 'The manifest says general goods. I have been doing this for a long time, and I have never met a specific good.') }]);
  }
  private pay(n: number) { return [16, 13, 11, 9, 7, 5][Math.min(5, n)]!; }
  private finish() { const J = this.job!, c = this.c, ok = J.done.reduce((a, b) => a + b, 0), n = this.times('load', 5), all = ok === LOAD, pay = Math.max(0, (ok - J.wrong) * this.pay(n) + (all ? 40 : 0)); this.job = null; this.set.hold(-1, null); this.set.pile(LOAD); if (!ok) { c.say('Time is up', 'Nothing was moved.', true); return; } this.again('load', 5); c.deals.earn(pay); c.audio.coin(); c.say(all ? 'The load is moved' : `Time is up. ${ok} of ${LOAD} moved`, `Paid ${pay} credits`); if (all && J.t > 30) this.say(this.tally, 'With time over. I shall have to write that down somewhere. We have no column for it.'); }
  private odds() {
    const g = this.bookie, have = this.c.deals.p.credits, f = this.next.f; if (this.race) return this.talk(g, 'They are on their way in. Look at the board, not at me. I know nothing, and it is a strain.');
    this.talk(g, 'Four ships due. The first to touch the quay pays what it says on the board. I set the prices by how well I know the captains, and I have been wrong about captains before.', f.map((q, i) => ({ label: q.name, note: `Pays ${q.pays} for every credit`, off: have < 20 ? 'The smallest stake is 20 credits' : undefined, pick: () => this.talk(g, `${q.name}. ${['She has never been late. She has never been early either.', 'New engines. I am told that is good.', 'The captain waves at lighthouses. It costs time.', 'Somebody has to be last, and she has been very generous about it.'][hash32(this.next.seed, i) % 4]} How much?`, [20, 100, 250].map((n) => ({ label: `${n} credits`, note: `Wins ${Math.round(n * q.pays)}`, off: have < n ? 'You cannot afford it' : undefined, pick: () => { this.shut(); this.c.deals.earn(-n); this.again('bet', 60); this.race = { ...this.next, t: 0, on: i, stake: n, win: winner(f, this.next.seed), paid: false }; this.c.audio.horn(i / 4, 0.7); this.c.say(`${n} credits on ${q.name}`, 'Watch the board.'); } })), 'Not today') })));
  }
  protected stop() { this.job = null; this.set.hold(-1, null); }
  protected offers(): Act[] {
    const J = this.job, S = this.set, c = this.c, out: Act[] = [];
    if (J) { if (J.hand < 0) out.push({ key: 'lift', pos: at(S.stack), reach: 2.3, label: `Take a crate. ${J.left.length} left`, do: () => { J.hand = J.left.pop()!; S.pile(J.left.length); c.audio.rap('wood', 1, 0.6); c.say(`For the ${BAYS[J.hand]!.name.toLowerCase()} bay`, ''); } }); else S.bays.forEach((b, i) => out.push({ key: `bay${i}`, pos: at(b), reach: 2.7, label: `Put it down in the ${BAYS[i]!.name.toLowerCase()} bay`, do: () => { J.done[i]!++; S.stowed(i, J.done[i]!); if (i !== J.hand) { J.wrong++; c.audio.deny(); c.say('That is not its bay', `It wanted the ${BAYS[J.hand]!.name.toLowerCase()} one.`, true); } else { c.audio.rap('wood', 1, 1); c.audio.confirm(); } J.hand = -1; S.hold(-1, null); if (!J.left.length) this.finish(); } })); }
    return out;
  }
  override sights(): Sight[] { const J = this.job, S = this.set; if (!J || this.upset) return []; const left = `${Math.ceil(J.t)} seconds left`; return J.hand < 0 ? [{ key: 'stack', pos: at(S.stack).setY(2.2), label: 'Crates', sub: left, job: true, edge: true }] : [{ key: 'bay', pos: at(S.bays[J.hand]!).setY(3.1), label: `${BAYS[J.hand]!.name} bay`, sub: left, css: BAYS[J.hand]!.css, job: true, edge: true }]; }
}
