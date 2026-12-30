import * as THREE from 'three';
import { hash32 } from '../../../core/rng';
import { SLATE, font } from '../../../render/inside-one-board';
import { assembly, type HouseSet } from '../../../render/inside-one-court';
import { CHARGE, FINE, words, type Crime } from '../../law';
import type { Act, Ctx, Sight } from '../../field';
import type { Guest } from '../../people';
import { DO } from './one-folk';
import { Inside } from './one-room';
import { BILLS, PLEAS, division, lessened, pleaded, type Bill } from './one-rules';
import type { InsideOf } from './index';

const at = (p: readonly number[], y = p[1]!) => new THREE.Vector3(p[0], y, p[2]);
const FEE = 90, SITTINGS = 4, DECIDE = 45;
/** The Assembly House. One vote in every sitting belongs to whoever comes in off the street; and downstairs of all that, a clerk with a drawer of warrants. */
export class House extends Inside {
  private set: HouseSet; private speaker: Guest; private clerk: Guest; private usher: Guest; private friend: Guest; private bills: Bill[]; private names: { pro: string; con: string };
  private sit: { bill: Bill; i: number; t: number; said: number; mine: 1 | -1 | 0; voted: number; yes: number; no: number; shown: number } | null = null;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of); const S = (this.set = assembly(this.deck)), F = this.folk, m = S.m, R = S.R, st = of.seed; this.deck.seal(); this.bills = Array.from({ length: SITTINGS }, (_, i) => BILLS[((st >>> 4) % BILLS.length + i * 3) % BILLS.length]!);
    this.speaker = F.guest(1, 'speaker', 'Speaker of the House', S.chair[0], S.chair[2], 0, () => this.bench(), { y: S.chair[1], reach: 4.8 }); this.usher = F.guest(2, 'usher', 'Usher', 2.1, 5.6, Math.PI * 0.9, () => this.ask(), { reach: 3, kin: 'ithiri' });
    this.clerk = F.guest(3, 'warrants', 'Clerk of warrants', m * (R + 8.1), 0, -m * Math.PI / 2, () => this.drawer(), { reach: 3.4, kin: 'tessar' }); this.friend = F.guest(4, 'advocate', 'Advocate, between cases', m * (R + 2.3), 4.6, m * 2.2, () => this.advice(), { staff: false, reach: 2.8 });
    S.seats.forEach((s, i) => { if (hash32(st, i, 6) % 8 < 5 || i < 4) F.hand(100 + i, s.x, s.z, s.a, DO.sit, { y: s.y, sit: true, staff: false, title: 'member', line: s.side < 0 ? 'I sit on this side of the House. My mother did. The draught is terrible, but it is ours.' : 'I have not made up my mind. It is a great nuisance to everybody and I recommend it.' }); });
    for (const e of [-1, 1]) F.hand(10 + e, e * 1.9, S.cz + 0.4, 0, DO.write, { sit: true, title: 'clerk of the House', line: 'I write down everything they say. Afterwards they come and ask me what they meant.' }); F.hand(13, m * (R + 8.6), -3, -m * Math.PI / 2, DO.write, { sit: true, title: 'clerk' }); F.hand(14, m * (R + 8.6), 3, -m * Math.PI / 2, DO.sort, { sit: true, title: 'clerk' });
    for (const [i, z] of [[0, -4.9], [1, -4.2], [2, -2.4]] as const) F.hand(20 + i, m * (R + 1.95), z, m * Math.PI / 2, DO.sit, { sit: true, staff: false }); for (const [i, a] of [0.5, 0.85, 1.2, 1.95, 2.3].entries()) F.hand(30 + i, Math.cos(a) * (R - 0.65), Math.sin(a) * (R - 0.65), Math.atan2(-Math.cos(a), -Math.sin(a)), DO.sit, { y: 4.2, sit: true, staff: false });
    F.way(-1, 14, -1, 3.4); F.way(1, 3.6, 1, 15); F.way(-7, 6.2, 7, 6.6); F.way(7.5, 9, -7.5, 8.6); F.way(m * (R - 3.2), 0.3, m * (R + 4.6), 0.4); F.way(-4, R - 2.3, 4, R - 2.3, 4.2); F.stroll(8); const s0 = S.seats.filter((s) => s.side < 0), s1 = S.seats.filter((s) => s.side > 0); this.names = { pro: F.who(100 + S.seats.indexOf(s0[0]!)).name, con: F.who(100 + S.seats.indexOf(s1[0]!)).name };
  }

  // ---- The House
  private get sat() { return this.times('sat', SITTINGS); }
  protected step(dt: number) {
    this.chalk(); const A = this.sit, c = this.c; if (!A) return; A.t += dt; const B = A.bill;
    const says: [number, () => void][] = [[0.4, () => this.say(this.speaker, `Order. ${B.name}. The House will hear both sides, and will try to look as if it is listening.`)], [6, () => this.say(this.names.pro, B.pro[0])], [13.5, () => this.say(this.names.con, B.con[0])], [21, () => this.say(this.names.pro, B.pro[1])], [28.5, () => this.say(this.names.con, B.con[1])], [36, () => { this.say(this.speaker, 'The House will divide. Green for, red against. The visitor has a vote, and I would ask them to use it.'); this.set.lift(1); c.audio.chime(79, 1); c.say('It is time to vote', 'Stand on the green plate for, or on the red plate against.'); }]];
    while (A.said < says.length && A.t >= says[A.said]![0]) says[A.said++]![1]();
    if (A.said === says.length && !A.voted) { if (A.t > 36 + DECIDE) { A.mine = 0; A.voted = A.t; this.count(); } }
    if (A.voted) { const n = Math.min(A.yes + A.no, Math.floor((A.t - A.voted) * 5)); if (n !== A.shown) { A.shown = n; c.audio.click(0.4); } if (A.t - A.voted > (A.yes + A.no) / 5 + 1.5) this.declare(); }
  }
  private vote(k: 1 | -1) { const A = this.sit!; A.mine = k; A.voted = A.t; this.c.audio.confirm(); this.c.say(k > 0 ? 'You vote for' : 'You vote against', 'They are counting.'); this.count(); }
  private count() { const A = this.sit!, d = division(hash32(this.of.seed, A.i), 24); this.set.lift(0); A.yes = d.yes + (A.mine > 0 ? 1 : 0); A.no = d.no + (A.mine < 0 ? 1 : 0); }
  private declare() {
    const A = this.sit!, c = this.c, won = A.yes > A.no, f = c.world.sys.civ.faction?.id; this.sit = null; this.again('sat', SITTINGS); if (won) this.done(`law${A.i}`); c.audio.rap('wood', 1, 1); this.say(this.speaker, A.yes === A.no ? `${A.yes} for, ${A.no} against. That is a tie, and a tie falls. We could have used one more.` : `${A.yes} for, ${A.no} against. ${won ? 'It is law. Somebody tell the town.' : 'It falls. Somebody tell whoever wrote it, gently.'}`);
    if (A.mine) { c.deals.earn(FEE); if (f !== undefined) c.deals.regard(f, 2); c.audio.coin(); c.say(`${A.bill.name} ${won ? 'is passed' : 'falls'}`, `${FEE} credits for the sitting. The town thinks better of you.`); } else c.say(`${A.bill.name} ${won ? 'is passed' : 'falls'}`, 'You did not vote, so there is no fee.', true);
  }
  private begin() { this.shut(); const i = this.sat; this.sit = { bill: this.bills[i]!, i, t: 0, said: 0, mine: 0, voted: 0, yes: 0, no: 0, shown: 0 }; this.c.audio.rap('wood', 1, 0.8); }
  private ask() {
    const g = this.usher, n = this.sat; if (this.sit) return this.talk(g, 'It has started. Stand where you like, and when they divide, go down into the well and stand on a plate.');
    const last = n ? { label: `What became of ${this.bills[n - 1]!.name.replace(/^The /, 'the ')}?`, pick: () => { const B = this.bills[n - 1]!; this.talk(g, this.has(`law${n - 1}`) ? B.passed : B.fell); } } : null; if (n >= SITTINGS) return this.talk(g, 'The House has risen. They have decided everything they could think of. Please do not suggest anything.', [last]);
    this.talk(g, `One vote in every sitting belongs to whoever comes in off the street. It is the oldest rule we have, and nobody dares to change it, because somebody off the street would have to vote. Next is ${this.bills[n]!.name.replace(/^The /, 'the ')}.`, [{ label: 'Sit in, and vote', note: `${FEE} credits for the sitting. Takes about a minute`, pick: () => this.begin() }, last]);
  }
  private bench() { if (this.sit) return this.talk(this.speaker, 'Order. That includes you.'); this.talk(this.speaker, 'I am the Speaker, which is a joke, because I am the only one here who is not allowed an opinion. If you want to vote, see the usher.', [{ label: 'Do they ever agree?', pick: () => this.talk(this.speaker, 'Twice. Once about the weather. We checked it, and they were wrong.') }]); }
  private chalk() {
    const A = this.sit, C = SLATE[this.of.style], i = Math.min(SITTINGS - 1, this.sat), B = A?.bill ?? this.bills[i]!, risen = !A && this.sat >= SITTINGS, left = A && A.said >= 6 && !A.voted ? Math.max(0, Math.ceil(36 + DECIDE - A.t)) : -1;
    this.set.board.show(`${A ? `${A.i}:${A.shown}:${A.voted > 0}:${left}` : `idle${i}${risen}`}`, (g, W, H) => {
      g.fillStyle = C[0]; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; const fit = (s: string, x: number, y: number, px: number, max: number) => { let q = px; g.font = font(q); while (g.measureText(s).width > max && q > 10) g.font = font((q *= 0.92)); g.fillText(s, x, y); }; g.fillStyle = C[1]; fit(risen ? 'The House has risen' : A ? 'Before the House' : 'Next before the House', W / 2, H * 0.12, H * 0.09, W * 0.9); if (risen) return; g.fillStyle = C[2]; fit(B.name, W / 2, H * 0.28, H * 0.15, W * 0.9);
      if (!A?.voted) { g.fillStyle = C[1]; fit(left >= 0 ? `Voting. ${left} seconds` : A ? 'The members are speaking' : 'Ask the usher for the visitor’s vote', W / 2, H * 0.66, H * 0.1, W * 0.8); return; }
      // As they sit: a half circle of lights, which fills from both ends.
      const n = A.yes + A.no, y = Math.min(A.yes, Math.ceil(A.shown * A.yes / n)), k = A.shown - y; for (let j = 0; j < n; j++) { const row = j % 3, col = Math.floor(j / 3), cols = Math.ceil(n / 3), a = Math.PI - ((col + 0.5) / cols) * Math.PI, r = H * (0.3 + row * 0.09); g.beginPath(); g.arc(W / 2 + Math.cos(a) * r * 1.5, H * 0.92 - Math.sin(a) * r, H * 0.028, 0, 7); g.fillStyle = j < y ? '#6fd07c' : j >= n - k ? '#f07040' : 'rgba(255,255,255,.12)'; g.fill(); } g.fillStyle = '#6fd07c'; fit(`${y}`, W * 0.12, H * 0.75, H * 0.26, W * 0.2); g.fillStyle = '#f07040'; fit(`${k}`, W * 0.88, H * 0.75, H * 0.26, W * 0.2);
    });
  }

  // ---- The drawer of warrants
  private worst(what: Partial<Record<Crime, number>>): Crime { return (Object.keys(what) as Crime[]).filter((k) => (what[k] ?? 0) > 0).sort((a, b) => FINE[b] - FINE[a])[0] ?? 'trespass'; }
  private drawer() {
    const g = this.clerk, law = this.c.law, w = law.warrant; if (law.level > 1) return this.talk(g, 'There are officers outside looking for somebody of your exact description. I do paper. Come back when it is paper.');
    if (!w) return this.talk(g, 'Nothing on file. I have looked twice, because you have the face of somebody with something on file.', [{ label: 'What would you do if there was?', pick: () => this.talk(g, 'I would read it out, and you would tell me about it. If I liked what I heard I would write a smaller number. I have three questions. I have been asking them for thirty years, and I can hear a lie through a door.') }]);
    const key = `plea${Math.round(w.at)}`; if (this.has(key)) return this.talk(g, `I have heard you on this one. It is ${law.fine} credits, and I would only say so again.`, [this.settle(law.fine)]);
    this.talk(g, `Here you are. ${words(w.what)[0]!.toUpperCase()}${words(w.what).slice(1)}. It comes to ${law.fine} credits. You may pay it, or you may tell me about it. Three questions. I go by the worst thing on the sheet, and I hear you once.`, [{ label: 'Argue it down', note: 'Good answers bring it down by up to three quarters. Bad ones put it up', pick: () => this.question(0, 0, 0, key, this.worst(w.what)) }, this.settle(law.fine)]);
  }
  private settle(n: number) { const c = this.c; return { label: `Pay ${n} credits`, note: 'The warrant is torn up', off: c.deals.p.credits < n ? 'You cannot afford it' : undefined, pick: () => { this.shut(); c.deals.earn(-n); c.law.clear(); c.audio.coin(); c.say('The warrant is torn up', `Paid ${n} credits. Nobody is looking for you in ${this.of.town}.`); this.say(this.clerk, 'There. I do enjoy that noise.'); } }; }
  private question(i: number, good: number, bad: number, key: string, worst: Crime) {
    const Q = PLEAS[i]; if (!Q) return this.ruling(good, bad, key); const g = this.clerk;
    this.talk(g, i ? `${['', bad ? 'I am writing that down exactly as you said it. It will not help you.' : good ? 'That is a thing people say when it is true. Go on.' : 'Hm.', 'Last one.'][i]} ${Q.ask}` : `The worst of it is ${CHARGE[worst]}. ${Q.ask}`, Q.say.map((p) => ({ label: p.label, pick: () => { const k = pleaded(p, worst); if (!i) this.done(key); this.c.audio.blip(); this.question(i + 1, good + (k > 0 ? 1 : 0), bad + (k < 0 ? 1 : 0), key, worst); } })), 'Say nothing');
  }
  private ruling(good: number, bad: number, key: string) {
    const c = this.c, was = c.law.fine, n = Math.max(5, Math.round((was * lessened(good, bad)) / 5) * 5), g = this.clerk; this.done(key); c.audio.rap('wood', 0.8, 0.5);
    this.talk(g, n < was ? `${good === 3 ? 'I have not heard three straight answers in a row since I got this chair.' : 'Some of that I believed.'} I make it ${n} credits, not ${was}. That is for now, at this counter. If you walk out it is ${was} again.` : n > was ? `I have been insulted by professionals, and you are not one. ${n} credits, for my time.` : `None of that moved me either way. ${was} credits.`, [this.settle(n)], 'Not now');
  }
  private advice() { const w = this.c.law.warrant, worst = w ? this.worst(w.what) : null; this.talk(this.friend, 'I am between cases. I have been between cases since spring. I will tell you what I tell everybody, and it is free, because nobody has ever come back to pay.', [
    { label: 'How does one talk to the clerk?', pick: () => this.talk(this.friend, 'Say you did it. She knows you did it. Never tell her it was somebody else, unless there is somebody else and they are standing next to you. If there is a body, do not talk about money. If it is a tram ticket, do not talk about remorse.') },
    worst ? { label: 'And in my case?', pick: () => this.talk(this.friend, `${CHARGE[worst]![0]!.toUpperCase()}${CHARGE[worst]!.slice(1)}. ${worst === 'murder' || worst === 'assault' ? 'If they came at you first, say so. If you have been to see the people it happened to, say that too.' : worst === 'officer' ? 'Do not say they started it. They wrote the report. Say you have been to see them.' : worst === 'fare' ? 'You did not know the rule, and you have a ticket now. Show it. Be brief.' : worst === 'theft' || worst === 'wreckage' || worst === 'vehicle' ? 'Offer to pay for it before she asks. Her pen slows down when people offer.' : 'You did not know. Hardly anybody does. I am not sure that she does.'}`) } : null]); }
  protected override stop() { this.sit = null; this.set.lift(0); }
  protected offers(): Act[] { const A = this.sit, S = this.set; return A && A.said >= 6 && !A.voted ? [{ key: 'yes', pos: at(S.yes), reach: 1.5, label: 'Vote for', do: () => this.vote(1) }, { key: 'no', pos: at(S.no), reach: 1.5, label: 'Vote against', do: () => this.vote(-1) }] : []; }
  override sights(feet: THREE.Vector3): Sight[] {
    if (this.upset) return []; const A = this.sit, S = this.set; if (A && A.said >= 6 && !A.voted) { const s = `${Math.max(0, Math.ceil(36 + DECIDE - A.t))} seconds`; return [{ key: 'yes', pos: at(S.yes, 1.9), label: 'For', sub: s, css: '#7fe08c', job: true, edge: true }, { key: 'no', pos: at(S.no, 1.9), label: 'Against', sub: s, css: '#ff8a5c', job: true, edge: true }]; }
    return this.c.law.warrant && Math.abs(feet.x) < S.R ? [{ key: 'drawer', pos: at(S.clerk, 2.8), label: 'Clerk of warrants', sub: 'You have one here' }] : [];
  }
}
