import type { Talk, TalkOption } from '../ui/talk';
import type { Tab } from '../ui/desk';
import { FACTIONS } from '../universe/civ';
import { KEEPER_LABEL, type KeeperRole } from '../universe/keepers';
import type { Dealings } from './dealings';
import { SHUNNED, asks, speak, type About, type Keeper } from './keepers';

/** What business is called at each counter, and the page of the desk it is done on. */
const TRADE: Record<KeeperRole, { ask: string; tab: Tab }> = {
  market: { ask: 'Show me what you have', tab: 'market' },
  work: { ask: 'Anything that needs carrying?', tab: 'work' },
  hunt: { ask: 'Who is wanted?', tab: 'hunt' },
  yard: { ask: 'Let us talk about ships', tab: 'yard' },
  arms: { ask: 'I need something that shoots', tab: 'arms' },
  groups: { ask: 'Who is recruiting?', tab: 'groups' },
};
export interface CounterHooks {
  /** Opens a page of the desk for this trade alone. */
  trade(tab: Tab, role: KeeperRole): void;
  /** What a keeper would notice about the customer. */
  look(): Pick<About, 'hurt' | 'armed' | 'ship'>;
  done(): void;
}

/** Standing at a counter: somebody to talk to before there is anything to buy. */
export class Counter {
  keeper: Keeper | null = null;
  private asked = new Set<number>();
  private purse = 0;
  private chats = 0;

  constructor(private deals: Dealings, private talk: Talk, private on: CounterHooks) {}

  private get met() { const k = this.keeper!; return (this.deals.p.met[k.seed] ??= { n: 0, bought: 0 }); }
  private about(): About {
    return { visits: this.met.n, standing: this.keeper!.faction >= 0 ? this.deals.p.standing[this.keeper!.faction] ?? 0 : 50, bought: this.met.bought, ...this.on.look() };
  }

  greet(k: Keeper) {
    this.keeper = k;
    this.asked.clear();
    this.chats = 0;
    const a = this.about();
    this.view(speak(k, a, 'hello'), a.standing <= SHUNNED);
    this.met.n++;
    // Only so many faces fit in one memory.
    const all = Object.keys(this.deals.p.met);
    if (all.length > 80) delete this.deals.p.met[all[0]!];
  }

  private view(line: string, shut = false) {
    const k = this.keeper!, t = TRADE[k.role], list = asks(k);
    const options: TalkOption[] = shut ? [] : [
      { label: t.ask, note: KEEPER_LABEL[k.role].shop, pick: () => { this.purse = this.deals.p.credits; this.talk.close(); this.on.trade(t.tab, k.role); } },
      ...list.map((q, i) => ({ q, i })).filter(({ i }) => !this.asked.has(i)).map(({ q, i }) => ({ label: q.q, pick: () => { this.asked.add(i); this.view(q.a); } })),
      { label: 'How is business?', pick: () => this.view(speak(k, { ...this.about(), visits: this.met.n + this.chats++ }, 'chat')) },
    ];
    options.push({ label: shut ? 'I will come back when you like me' : 'Goodbye', pick: () => this.leave() });
    this.talk.open({ name: k.name, title: k.title, css: FACTIONS[k.faction]?.css, line, options });
  }

  /** Back from looking at the wares. */
  back() {
    if (!this.keeper) return;
    const spent = Math.abs(this.purse - this.deals.p.credits);
    if (spent > 0) this.met.bought = spent;
    this.view(speak(this.keeper, this.about(), spent > 0 ? 'deal' : 'chat'));
  }
  leave() {
    if (!this.keeper) return;
    this.keeper = null;
    this.talk.close();
    this.on.done();
  }
}
