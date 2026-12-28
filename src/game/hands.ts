import { Rng } from '../core/rng';
import type { Talk, TalkOption } from '../ui/talk';
import { FACTIONS } from '../universe/civ';
import { HAND, TRADE_NOTE, bunks, seekers, type HandDef, type Moment } from '../universe/hands';
import { modelOf } from '../universe/arms';
import { cr, type Dealings, type Hand } from './dealings';
import type { Guest } from './people';
import type { Mate } from './mates';

/** Seconds of play before somebody has more to say about themselves, how many follow on foot, and how often anybody pipes up. */
const OPEN_UP = 240, PARTY = 2, HUSH = 45;
export interface HandHooks {
  /** Said out loud, over whatever is going on. */
  bark(name: string, line: string): void;
  tell(title: string, sub: string): void;
  /** The crew, or who walks with the player, has changed. */
  changed(): void;
  /** How far the big story has got: before, during or after. */
  chapter(): 0 | 1 | 2;
  /** Aboard the ship, rather than out walking. */
  home(): boolean;
}

/** The people who work for the player: finding them, listening to them, and letting them go. */
export class Hands {
  private last = -HUSH;
  private said = new Map<string, number>();
  constructor(private deals: Dealings, private talk: Talk, private on: HandHooks) {}

  private get list() { return this.deals.p.hands; }
  private get clock() { return this.deals.p.clock; }
  /** With a bunk on this ship. */
  get aboard(): Hand[] { return this.deals.aboardship; }
  get party(): Hand[] { return this.aboard.filter((h) => h.party).slice(0, PARTY); }
  mates(list: readonly Hand[]): Mate[] { return list.map((h) => { const d = HAND[h.id]!; return { id: d.id, name: d.name, look: { ...d.look, cloth: [...d.look.cloth], trim: [...d.look.trim] } }; }); }

  /** Whoever is looking for a ship at the port the ship is standing in. */
  seekers(): Guest[] {
    const port = this.deals.port;
    return port ? seekers(port, this.clock, this.list.map((h) => h.id), this.deals.p.score.prizes > 0).map((d) => ({ id: d.id, name: d.name, note: `${cap(d.trade)}, looking for a ship`, look: d.look })) : [];
  }
  private pick(d: HandDef, what: string, lines: readonly string[]) {
    const k = `${d.id}${what}`, n = this.said.get(k) ?? new Rng(d.look.seed + Math.floor(this.clock)).int(0, 99);
    this.said.set(k, n + 1);
    return lines[n % lines.length]!;
  }

  /** Standing about on a concourse, hoping. */
  interview(id: string) { const d = HAND[id]; if (d) this.offer(d, d.fee, d.pitch, d.terms); }
  /** Somebody who owes the player their neck, and wants no money for coming along. */
  thanks(id: string, line: string) { const d = HAND[id]; if (d) this.offer(d, 0, line, line); }
  private offer(d: HandDef, fee: number, pitch: string, terms: string) {
    const room = bunks(this.deals.p.ship), full = this.list.length >= room, who = { name: d.name, title: `${cap(d.trade)}, looking for a ship`, css: css(d) };
    const hire = { label: 'Come aboard, then', note: `${fee ? `${cr(fee)} up front` : 'No fee, under the circumstances'}. ${TRADE_NOTE[d.trade]}`, off: full ? `Every bunk on ${ship(this.deals)} is taken` : this.deals.p.credits < fee ? `You need ${cr(fee)}` : undefined, pick: () => this.hire(d, fee) };
    const leave = { label: 'Good luck', pick: () => this.talk.close() };
    this.talk.open({ ...who, line: pitch, options: [{ label: d.ask, pick: () => this.talk.open({ ...who, line: terms, options: [hire, leave] }) }, hire, leave] });
  }
  private hire(d: HandDef, fee: number) {
    if (this.list.some((h) => h.id === d.id) || this.deals.p.credits < fee) return;
    this.list.push({ id: d.id, since: this.clock, past: 0, spoke: -OPEN_UP, party: false });
    this.deals.earn(-fee);
    this.talk.close();
    this.deals.onShip(false);
    this.on.tell(`${d.name} has joined the crew`, `${TRADE_NOTE[d.trade]}. Press K in the ship to go and see them, and ask if you want company on foot.`);
    this.on.changed();
  }
  private dismiss(d: HandDef) {
    this.deals.p.hands = this.list.filter((h) => h.id !== d.id);
    this.talk.close();
    this.deals.onShip(false);
    this.on.tell(`${d.name} has left the ship`, 'You may well meet again. It is a big galaxy, but there are not many good bars.');
    this.on.changed();
  }

  /** A word with one of the crew. */
  chat(id: string, line?: string) {
    const d = HAND[id], h = this.list.find((q) => q.id === id);
    if (!d || !h) return;
    const more = h.past < d.past.length, soon = this.clock - h.spoke < OPEN_UP, options: TalkOption[] = [];
    if (more) options.push({ label: h.past ? 'Go on with your story' : 'Tell me about yourself', off: soon ? 'Give them a little time' : undefined, pick: () => { h.spoke = this.clock; this.chat(id, d.past[h.past++]!); } });
    options.push({ label: 'What do you make of the Quiet Engines?', pick: () => this.chat(id, d.story[this.on.chapter()]) });
    options.push({ label: 'How are things?', pick: () => this.chat(id, this.pick(d, 'hello', d.hello)) });
    if (h.party) options.push({ label: 'Stay with the ship', note: 'They will keep the kettle on', pick: () => { h.party = false; this.talk.close(); this.on.changed(); } });
    else options.push({ label: 'Come with me', off: this.party.length >= PARTY ? 'Two at a time is a walk. Three is a parade' : undefined, note: 'On foot, wherever you go', pick: () => { h.party = true; this.talk.close(); this.on.changed(); } });
    if (this.deals.port && this.on.home()) options.push({ label: 'This is where we part', note: 'They get off here', pick: () => this.talk.open({ name: d.name, title: cap(d.trade), css: css(d), line: 'Here? All right. Are you sure?', options: [{ label: 'I am sure', pick: () => this.dismiss(d) }, { label: 'No. Stay', pick: () => this.chat(id) }] }) });
    options.push({ label: 'As you were', pick: () => this.talk.close() });
    this.talk.open({ name: d.name, title: `${cap(d.trade)}, your crew`, css: css(d), line: line ?? this.pick(d, 'hello', d.hello), options });
  }

  /** Something happened. Somebody may have a view. */
  bark(m: Moment, sure = false) {
    const able = this.aboard.map((h) => HAND[h.id]!).filter((d) => d.says[m]);
    if (!able.length || this.clock - this.last < (sure ? 6 : HUSH)) return;
    this.last = this.clock;
    const d = able[Math.floor(Math.random() * able.length)]!;
    this.on.bark(d.name, this.pick(d, m, d.says[m]!));
  }
}
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const css = (d: HandDef) => FACTIONS[d.faction]?.css ?? '#d8c7a3';
const ship = (D: Dealings) => `the ${modelOf(D.p.ship).name}`;
