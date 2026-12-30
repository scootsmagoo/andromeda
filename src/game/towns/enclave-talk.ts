import type * as THREE from 'three';
import type { CityLayout } from '../../universe/citylayout';
import { suitPart } from '../../universe/bench';
import { asksOf, type Ask } from '../../universe/enclave-asks';
import { AMENDED, BOOSTS, LIFE, REGARD_LABEL, amends, askFor, called, goodwill, kinSave, minded, regardOf, type KinWare, type Resident } from '../../universe/enclave-life';
import { ITEM } from '../../universe/items';
import type { PeopleDef } from '../../universe/peoples';
import { FRAME, SMALL_ARM } from '../../universe/smallarms';
import { GOOD } from '../../universe/trade';
import type { TalkOption } from '../../ui/talk';
import { cr } from '../dealings';
import type { Ctx } from '../field';
import { boonAsk, boonOption } from './enclave-boons';
import type { KinErrands, Live } from './enclave-errands';

export interface Host { P: PeopleDef; /** quarterKey. */ key: string; seed: number; names: Record<string, string>; L: CityLayout; town: { name: string; key: string }; heart: THREE.Vector3 }
/** At or over this they give something, once. */
const GIFT = 35;

/** Everything said and sold over the counters of a quarter. */
export class KinTalk {
  private chats = new Map<string, number>();
  constructor(private c: Ctx, private E: KinErrands) {}
  private get k() { return kinSave(this.c.deals.p); }
  private mind(H: Host) { return this.k.mind[H.P.id] ?? 0; }
  private said(H: Host) { return (this.k.said[H.P.id] ??= []); }

  meet(H: Host, id: string) {
    const L = LIFE[H.P.id], q = L.residents.find((r) => r.id === id)!, n = this.chats.get(H.key + id) ?? 0, how = regardOf(this.mind(H));
    this.chats.set(H.key + id, n + 1);
    if (how === 'shut') return this.shut(H, q);
    if (q.elder && this.mind(H) >= GIFT && !this.said(H).includes('gift')) return this.gift(H, q);
    // New at the counter, because of the player.
    if ((this.k.lost[`${H.key}/${id}`] ?? 0) > 0 && n === 0) return this.view(H, q, L.newly, this.mind(H) >= 12 ? [{ label: 'Go on', pick: () => this.counter(H, q, this.hello(H, q, 0)) }] : []);
    const what = Object.keys(q.after ?? {}).find((f) => this.said(H).includes(f) && !this.said(H).includes(`${id}>${f}`));
    if (what) { this.said(H).push(`${id}>${what}`); return this.counter(H, q, q.after![what]!); }
    this.counter(H, q, n === 0 && (how === 'friend' || how === 'kin') ? L.greet[how] : this.hello(H, q, n));
  }
  private hello(H: Host, q: Resident, n: number) { return q.lines[(n + H.seed) % q.lines.length]!; }
  private view(H: Host, q: Resident, line: string, options: TalkOption[], bye = 'Goodbye') {
    const css = `#${H.P.light[0]!.map((v) => Math.round(Math.sqrt(Math.min(1, 0.25 + v * 0.75)) * 255).toString(16).padStart(2, '0')).join('')}`;
    this.c.talk.open({ name: H.names[q.id]!, title: `${q.shop ?? q.job}. ${REGARD_LABEL[regardOf(this.mind(H))]}`, css, line: called(line, H.names), options: [...options.slice(0, 8), { label: bye, pick: () => { this.c.talk.close(); this.c.audio.blip(); } }] });
  }
  private shut(H: Host, q: Resident) {
    const L = LIFE[H.P.id], owed = amends(this.mind(H)), elder = L.residents.find((r) => r.elder)!;
    if (!q.elder) return this.view(H, q, `${L.refuse} If you mean to put it right, that is for {${elder.id}} to hear.`, []);
    this.view(H, q, L.refuse, [{ label: 'I want to make amends', note: `${cr(owed)} to the quarter`, off: this.c.deals.p.credits < owed ? 'Not enough credits' : undefined, pick: () => { this.c.deals.earn(-owed); this.k.mind[H.P.id] = AMENDED; this.c.audio.coin(); this.save(); this.view(H, q, L.pardon, []); } }]);
  }
  private gift(H: Host, q: Resident) {
    const g = LIFE[H.P.id].gift; this.said(H).push('gift');
    for (const [id, n] of Object.entries(g.items)) this.c.pack.add(id, n);
    if (g.credits) this.c.deals.earn(g.credits);
    this.c.say('A gift', [...Object.entries(g.items).map(([id, n]) => (n > 1 ? `${ITEM[id]!.name} x${n}` : ITEM[id]!.name)), ...(g.credits ? [cr(g.credits)] : [])].join(', ')); this.c.audio.confirm(); this.save();
    this.view(H, q, g.line, [{ label: 'Thank you', pick: () => this.counter(H, q, this.hello(H, q, 0)) }]);
  }
  private save() { this.c.deals.earn(0); }

  /** What this one could ask of the player just now. */
  asking(H: Host, id: string): Ask | null {
    const T = this.c.deals.p.town, m = this.mind(H); if (regardOf(m) === 'shut') return null;
    return asksOf(H.P.id).find((f) => f.from === id && m >= (f.need ?? -30) && !T.done.includes(f.id) && !T.open.some((e) => e.id === f.id)) ?? null;
  }
  private counter(H: Host, q: Resident, line: string) {
    const o: TalkOption[] = [], back = () => this.counter(H, q, 'Anything else?'), W = q.wares ?? [];
    for (const l of this.E.live) {
      const s = l.f.steps[l.step]!; if (l.e.at !== H.key || (s.do !== 'talk' && s.do !== 'bring') || (s.to === 'giver' ? l.f.from : s.to) !== q.id) continue;
      if (s.do === 'bring') { const n = this.c.pack.count(s.item); o.push({ label: `Hand over ${s.n} ${ITEM[s.item]!.name.toLowerCase()}`, note: l.f.title, off: n < s.n ? `You have ${n} of ${s.n}` : undefined, pick: () => { if (this.c.pack.take(s.item, s.n)) this.on(H, q, l, s.say, back); } }); }
      else o.push({ label: `I am here about “${l.f.title}”`, note: 'Favour', pick: () => this.step(H, q, l, back) });
    }
    const f = this.asking(H, q.id);
    if (f) o.push({ label: 'Is there anything I can do for you?', note: 'Favour', pick: () => this.view(H, q, f.ask, [{ label: 'I will do it', note: cr(f.pay), pick: () => { this.E.accept(H.L, f, H.key, H.seed, H.town); this.view(H, q, f.yes, [], 'On my way'); } }], 'Not today') });
    const boon = boonOption(this.c, H, q.id, (l, opts, bye) => this.view(H, q, l, opts, bye)); if (boon) o.push(boon);
    if (W.length > 2) o.push({ label: 'Show me what you have', pick: () => this.shop(H, q, 'Take your time.') });
    else for (const w of W) o.push(this.ware(H, w, (l) => this.counter(H, q, l)));
    if (q.wants) o.push(...this.wants(H, q));
    for (const [a, b] of q.asks) o.push({ label: a, pick: () => this.counter(H, q, b) });
    if (q.elder) { const [a, b] = boonAsk(H, this.mind(H)); o.push({ label: a, pick: () => this.counter(H, q, b) }); const u = LIFE[H.P.id].custom; o.push({ label: `Tell me about ${u.name[0]!.toLowerCase()}${u.name.slice(1)}`, pick: () => this.counter(H, q, `${u.line}. It is just over there. Anybody may, and nobody minds how it comes out.`) }); }
    this.view(H, q, line, o);
  }
  private step(H: Host, q: Resident, l: Live, back: () => void) {
    const s = l.f.steps[l.step]!; if (s.do !== 'talk') return;
    const P = this.c.deals.p;
    this.view(H, q, s.say, s.pick ? s.pick.map((p) => ({ label: p.label, note: p.pay ? (p.pay < 0 ? `You pay ${cr(-p.pay)}` : cr(p.pay)) : undefined, off: P.credits < -(p.pay ?? 0) ? 'Not enough credits' : undefined, pick: () => {
      // Paid and settled the moment it is said, so that walking off in the middle changes nothing.
      l.e.flags.push(p.flag); if (p.pay) this.c.deals.earn(p.pay); if (p.mind) minded(this.k, H.P.id, p.mind);
      const end = this.E.next(H.L, l); this.view(H, q, p.answer, [{ label: 'Go on', pick: () => (end ? this.view(H, q, end, [], 'Thank you') : back()) }]);
    } })) : [{ label: 'Go on', pick: () => { const end = this.E.next(H.L, l); if (end) this.view(H, q, end, [], 'Thank you'); else back(); } }], 'Not now');
  }
  private on(H: Host, q: Resident, l: Live, say: string, back: () => void) { this.c.audio.pocket(); const end = this.E.next(H.L, l); this.view(H, q, say, [{ label: 'Go on', pick: () => (end ? this.view(H, q, end, [], 'Thank you') : back()) }]); }
  private shop(H: Host, q: Resident, line: string) { this.view(H, q, line, [...q.wares!.map((w) => this.ware(H, w, (l) => this.shop(H, q, l))), { label: 'Something else', pick: () => this.counter(H, q, 'Yes?') }]); }

  // ---- Buying and selling

  private ware(H: Host, w: KinWare, again: (line: string) => void): TalkOption {
    const c = this.c, D = c.deals, P = D.p, m = this.mind(H), port = D.port ?? D.local[0] ?? null, good = w.cargo && GOOD[w.cargo[0]]!, lvl = w.suit ? P.suit[w.suit] ?? 0 : 0, top = w.suit ? suitPart(w.suit).levels.length : 0;
    const base = good ? (port ? D.price(port, good, w.cargo![1], true) : 0) : w.cost * (1 + 0.8 * lvl), cost = Math.max(1, Math.round(base * askFor(m))), k = c.armed.kit;
    const off = w.need && m < w.need ? 'Only for friends of the quarter' : w.suit && lvl >= top ? 'Yours is as good as it gets' : w.arm && k.has(w.arm) ? 'You own one already' : w.heal && k.hull >= FRAME.hull && k.shield >= k.room ? 'You are not damaged' : w.rounds && k.owned.every((id) => k.rounds(id) >= SMALL_ARM[id].mag * 2) ? 'All your weapons are fully loaded'
      : good && !port ? 'Nothing in stock today' : good && D.freeFor(good) < w.cargo![1] ? 'No room in your hold' : P.credits < cost ? 'Not enough credits' : undefined;
    return { label: w.name, note: `${cr(cost)}. ${w.suit ? suitPart(w.suit).gives(Math.min(top, lvl + 1)) : w.note}`, off, pick: () => {
      D.earn(-cost);
      if (w.heal) { k.heal(); c.audio.munch(); }
      if (w.fuel && c.walker) c.walker.fuel = 1;
      if (w.boost) { this.k.boosts[w.boost] = P.clock + BOOSTS[w.boost].secs; c.audio.munch(); c.say(w.name, BOOSTS[w.boost].does); }
      if (w.item) c.pack.add(...w.item);
      if (good) { D.stow(...w.cargo!); P.cargo[w.cargo![0]]!.paid += cost; }
      if (w.scarf) P.town.scarf = w.scarf;
      if (w.coat) P.town.coat = w.coat;
      if (w.scarf || w.coat) c.armed.dress(P.town.scarf, P.town.coat);
      if (w.arm) c.armed.take(w.arm);
      if (w.suit) P.suit[w.suit] = lvl + 1;
      if (w.rounds) for (const id of k.owned) k.mags[id] = SMALL_ARM[id].mag * 2;
      minded(this.k, H.P.id, goodwill(m, cost)); c.audio.coin(); this.save(); again(w.line);
    } };
  }
  private wants(H: Host, q: Resident): TalkOption[] {
    return Object.entries(q.wants!).map(([id, each]) => ({ id, each, n: this.c.pack.count(id) })).filter((x) => x.n > 0).sort((a, b) => b.each * b.n - a.each * a.n).slice(0, 3).map(({ id, each, n }) => {
      const it = ITEM[id]!, pay = each * n; return { label: `Sell ${n} ${it.name.toLowerCase()}`, note: `${cr(pay)}, ${cr(each)} each`, pick: () => { if (!this.c.pack.take(id, n)) return; this.c.deals.earn(pay); minded(this.k, H.P.id, goodwill(this.mind(H), pay * 0.5)); this.c.audio.coin(); this.save(); this.counter(H, q, 'Good. That will go to somebody who knows what to do with it.'); } };
    });
  }
}
