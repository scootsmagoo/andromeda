import { WARDS, WARD_IDS } from '../../../universe/capital';
import { DOMINION } from '../../../universe/civ';
import { FIRM, FIRMS, type FirmId } from '../../../universe/capital/exchange/firms';
import { PAYDAY, called, dividends, grown, index, leaning, pulled, price, shake, tip, trade, worth, type Book, type Lot, type Pull, type Shock } from '../../../universe/capital/exchange/market';
import { mendPurse, type ExchangeSave, freshSave } from '../../../universe/capital/exchange/save';
import { cr } from '../../dealings';
import type { Ctx } from '../../field';
import { reignOf } from '../reign';

type Hand = Pick<Ctx, 'bag' | 'keep' | 'say' | 'deals' | 'war' | 'audio'>;
const sound = new WeakSet<object>();
/** Who will stand behind a loan. They are people, and the Ministry has a use for people. */
export const GUARANTORS = [
  { id: 'tamsin', name: 'Tamsin Reed', trade: 'mends umbrellas', line: 'So you are my loan. I am your guarantor. They said it was a formality, and then they measured me.', late: 'They have told me to bring my own chair. I have packed twice. I keep putting the umbrellas in and taking the clothes out.', back: 'I got as far as the ship. It had blinds on the inside and no windows behind them. I do not want to talk about it. Thank you. I do not want to talk to you either, for a bit.' },
  { id: 'osk', name: 'Osk Hallam', trade: 'tunes pianos', line: 'I only came in to change a note. They asked if I knew you, and I said I know everybody, in a general way.', late: 'They have been very polite. They asked what I could lift.', back: 'They had a piano on board. Nobody had tuned it. I was there nine hours, and that was the best of it.' },
  { id: 'merrin', name: 'Merrin Vay', trade: 'teaches sums to clerks', line: 'Ten in the hundred, in forty minutes. I teach this, you know. I teach it as a warning.', late: 'You are late. I have worked out by how much. I have also worked out where I am going.', back: 'There are four hundred bunks on that ship and the list says eleven hundred. I can do that sum. So can they.' },
  { id: 'dov', name: 'Dov Ansel', trade: 'sells pies outside', line: 'I said yes because you looked hungry. I say yes to everybody who looks hungry. It is how I come to have no money.', late: 'I have given the pies away. All of them. I thought, well, if I am going.', back: 'They let me out at the gate and the first thing I saw was somebody eating a pie. It was not one of mine. It was not as good. I cried anyway.' },
] as const;
export const TERM = 2400, GRACE = 1200;
export const LOANS = [1500, 5000, 12000] as const;

const SINCE = 172_800;
/** The player, as the Exchange knows them: what they hold, what they owe, what they have been told. Plain sums over the save; nothing is drawn here. */
export class Account {
  constructor(private c: Hand) {}
  get s(): ExchangeSave { const b = this.c.bag<ExchangeSave>('prime-exchange', freshSave); if (!sound.has(b)) { mendPurse(b); sound.add(b); } return b; }
  /** The save's clock, two days on: the market was there before the player was. */ get now() { return this.c.deals.p.clock + SINCE; } get purse() { return this.c.deals.p.credits; } get R() { return reignOf(this.c); }
  get open() { return this.s.a === 1; }
  price(f: number, t = this.now) { return price(f, t, this.s.p); } of(id: FirmId) { return this.price(index(id)); }
  /** What it stood at so long ago, as a share of what it is. */ change(f: number, secs = 1800) { const was = this.price(f, Math.max(0, this.now - secs)); return this.price(f) / was - 1; }
  lot(id: FirmId): Lot | null { return this.s.b[id] ?? null; }
  /** Everything held, let go of now. */ get holdings() { let n = 0; for (const F of FIRMS) { const l = this.s.b[F.id]; if (l) n += worth(index(F.id), l, this.of(F.id)); } return Math.round(n); }

  /** Brings everything up to now: what has happened in the city and the war, dividends, interest, borrowed shares that have run away, the loan. Cheap, and may be asked at any time. */
  settle() {
    const s = this.s, now = this.now, R = this.R; let dirty = false; const st = { grip: (w: (typeof WARD_IDS)[number]) => R.grip(w), start: (w: (typeof WARD_IDS)[number]) => WARDS[w].grip, moons: ([0, 1, 2] as const).filter((i) => R.moon(i) > 0).length, end: R.end };
    FIRMS.forEach((F, f) => { const to = Math.round(leaning(F, st) * 1000) / 1000, by = to - (s.l[f] ?? 0); if (Math.abs(by) >= 0.002) { shake(s.p, now, f, by); s.l[f] = to; dirty = true; } });
    const fell = this.c.war.w?.fell; if (fell !== undefined && !s.k.includes('fell')) { s.k.push('fell'); if (!R.end) { shake(s.p, now, index('fans'), -0.5); shake(s.p, now, index('slat'), -0.2); } dirty = true; }
    const news = this.c.war.w?.news ?? []; for (const q of news.filter((n) => n.at > s.w).slice(0, 5)) { const k = q.side === DOMINION ? 1 : /Dominion/.test(q.text) ? -1 : 0; if (k) FIRMS.forEach((F, f) => shake(s.p, now, f, F.war * k)); } if (news[0] && news[0].at > s.w) { s.w = news[0].at; dirty = true; }
    if (s.a) {
      const due = dividends(s.b, now, (f) => this.price(f)); if (due) { this.c.deals.earn(due >= 0 ? due : -Math.min(this.purse, -due)); this.c.say(due > 0 ? 'Dividends' : 'Dividends owed', due > 0 ? `${cr(due)} from your shares` : `${cr(-due)} on shares you have borrowed`, due < 0); dirty = true; }
      const g = grown(s.c, s.t, now); if (g.since !== s.t) { s.t = g.since; s.c += g.add; dirty = true; }
      for (const F of FIRMS) { const f = index(F.id), l = s.b[F.id]; if (l && called(f, l, this.price(f))) { const back = Math.max(0, Math.floor(worth(f, l, this.price(f)))); delete s.b[F.id]; this.c.deals.earn(back); this.c.say(`Your borrowed ${F.name} has been bought back`, `The price rose until what was held no longer covered it. ${cr(back)} is left`, true); dirty = true; } }
      const L = s.o; if (L) { const who = GUARANTORS[L.who]!.name;
        if (L.st < 2 && now > L.due && s.c >= L.n) { s.c -= L.n; s.paid++; s.o = null; this.c.say('Your loan is paid', `The Ruler’s Bank has taken ${cr(L.n)} from your account there. ${who} has gone home`); dirty = true; }
        else if (!L.st && now > L.due) { L.st = 1; this.c.say('Your loan is due', `${who} has been told to pack. Pay ${cr(L.n)} at the Ruler’s Bank within ${Math.round(GRACE / 60)} minutes`, true); dirty = true; }
        else if (L.st === 1 && now > L.due + GRACE) { L.st = 2; this.c.say(`${who} has been taken`, 'You did not pay the Ruler’s Bank. Their place on a settler ship is booked. The bank can still send for them', true); dirty = true; }
        if (L.st === 2 && !R.his) { s.o = null; if (!s.k.includes(`back${L.who}`)) s.k.push(`back${L.who}`); dirty = true; } }
    }
    if (dirty) this.c.keep(); return this;
  }
  order(id: FirmId, n: number): { ok: boolean; text: string } {
    const f = index(id), F = FIRM[id], r = trade(this.s.b, f, n, this.now, this.price(f), this.purse); if ('why' in r) return { ok: false, text: r.why };
    this.c.deals.earn(r.cash); this.s.n++; this.c.keep(); const q = Math.abs(n); return { ok: true, text: `${n > 0 ? 'Bought' : 'Sold'} ${q} ${F.name} ${r.cash < 0 ? `for ${cr(-r.cash)}` : `and had ${cr(r.cash)}`}` };
  }
  enrol() { const s = this.s; if (s.a) return; s.a = 1; s.t = this.now; this.c.keep(); }
  deposit(n: number) { const s = this.s; n = Math.trunc(Math.min(n, this.purse)); if (n <= 0) return 0; this.c.deals.earn(-n); s.c += n; if (s.c === n) s.t = this.now; this.c.keep(); return n; }
  withdraw(n: number) { const s = this.s; n = Math.trunc(Math.min(n, s.c)); if (n <= 0) return 0; s.c -= n; this.c.deals.earn(n); this.c.keep(); return n; }
  borrow(n: number): number { const s = this.s; if (s.o) return -1; const taken = GUARANTORS.map((_, i) => i).filter((i) => !s.k.includes(`back${i}`)), who = (taken.length ? taken : [0, 1, 2, 3])[s.ln % (taken.length || 4)]!; s.ln++; s.o = { n: Math.round(n * 1.1), due: Math.round(this.now + TERM), who, st: 0 }; this.c.deals.earn(n); this.c.keep(); return who; }
  get owing() { const o = this.s.o; return o ? Math.ceil(o.st === 2 ? o.n * 1.5 : o.n) : 0; }
  repay(): boolean { const s = this.s, n = this.owing; if (!s.o || this.purse < n) return false; this.c.deals.earn(-n); if (s.o.st === 2) s.k.push(`back${s.o.who}`); else s.paid++; s.o = null; this.c.keep(); return true; }

  /** A word from somebody, if they have one: seconds until they have, or what it was. Each has one at a time. */
  wait(who: string, every: number) { const t = this.s.tt[who]; return t === undefined ? 0 : Math.max(0, t + every - this.now); }
  hear(who: string, name: string, right: number): { firm: FirmId; dir: 1 | -1; by: number } { const s = this.s, t = tip(this.now, right, name.length * 31 + name.charCodeAt(0)); s.tt[who] = Math.round(this.now); s.h = [{ f: index(t.firm), d: t.dir, by: Math.round(t.by), at: Math.round(this.now), who: name }, ...s.h].slice(0, 8); this.c.keep(); return t; }
}
const all = new WeakMap<object, Account>();
export const accountOf = (c: Hand): Account => { let a = all.get(c); if (!a) all.set(c, (a = new Account(c))); return a; };
export { PAYDAY, pulled, type Book, type Lot, type Pull, type Shock };
