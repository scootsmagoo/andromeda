import type { Contact, Traffic } from '../render/traffic';
import { Rng, hash32 } from '../core/rng';
import type { Talk, TalkOption, TalkView } from '../ui/talk';
import { FACTIONS } from '../universe/civ';
import { PIRATE_SIDE } from '../universe/trouble';
import { cr, type Dealings, type Stats } from './dealings';

/** How a crew sees the odds: above 1 they would rather not find out. */
export function menace(mine: Pick<Stats, 'hull' | 'shield' | 'guns' | 'punch'>, c: Pick<Contact, 'hull' | 'hullMax' | 'shield' | 'cls' | 'side' | 'id'>): number {
  const us = (mine.hull + mine.shield) * (0.7 + 0.18 * mine.guns * mine.punch), them = c.hull + c.shield + c.hullMax * 0.25;
  let h = 0;
  for (let i = 0; i < c.id.length; i++) h = hash32(h, c.id.charCodeAt(i));
  const spine = new Rng(h).range(0.8, 1.7) * (c.side === PIRATE_SIDE ? 1.5 : 1) * (c.cls === 'capital' ? 3 : c.cls === 'gunship' ? 1.4 : 1);
  return us / Math.max(1, them) / spine;
}
/** Whether a ship would have the player over for tea. */
export function welcomes(c: Pick<Contact, 'side' | 'role' | 'cls' | 'hostile'>, standing: number): boolean {
  if (c.hostile || c.side === PIRATE_SIDE || c.side < -1) return false;
  return standing >= (c.role === 'capital' ? 40 : c.role === 'patrol' || c.cls === 'gunship' ? 12 : -15);
}

const YES = ['Come across. Wipe your feet.', 'A visitor! Quick, everybody look busy.', 'Permission granted. We have biscuits. We had biscuits.', 'Of course. Mind the step, it is a large one.'];
const NO = ['We would rather you did not.', 'No visitors. It is nothing personal. It is a bit personal.', 'Our captain says no, and she is standing right here pointing at the word no.', 'We are washing our hull.'];
const FOLD = ['All right! All right. Stopping. Please do not scratch the paint.', 'We surrender. Is there a form?', 'Engines off. Guns off. Kettle off. Come aboard.', 'You win. Nobody here is paid enough for this.'];
const SCORN = ['You and whose ship?', 'That is adorable. Goodbye.', 'We took a vote. It was unanimous. It was also rude.', 'I have had toothaches more frightening than you.'];
const DARE = ['You would not.', 'The door is locked. It is a very good door.', 'Is that a grapple? Why have you got a grapple?', 'We are going to stand behind the door and be extremely disappointed in you.'];
const WORK = ['Same run, eleven years. I know every rock by name. Gerald is my favourite.', 'We are carrying something. We are not sure what. It hums.', 'Three weeks out, two to go, one book on board. It has no last page.', 'The money is bad, but the windows are excellent.'];
const PIRATE = ['We are listening. We are also aiming.', 'Is this about the ship? We found the ship.', 'Make it quick, we are robbing you.'];

export interface HailHooks {
  traffic(): Traffic | null;
  /** The ordinary thing they would say. */
  line(c: Contact): string;
  /** They have said yes, or given up. */
  stopped(c: Contact, guest: boolean): void;
  /** Has the ship fly itself over to them. */
  approach(c: Contact): void;
  /** What they say to somebody who means to come in without being asked. */
  dared(c: Contact, line: string): void;
  /** Lets the ship go on its way. */
  release(c: Contact): void;
  end(): void;
}

/** A conversation with another ship. */
export class Hail {
  contact: Contact | null = null;
  private said = 0;
  constructor(private deals: Dealings, private talk: Talk, private on: HailHooks) {}

  get isOpen() { return !!this.contact; }

  open(c: Contact) {
    this.contact = c;
    this.said = Math.floor(this.deals.p.clock);
    const pirate = c.side === PIRATE_SIDE;
    this.view(c.adrift ? 'There is static, and somebody a long way from the microphone saying a word you will not repeat.' : c.hove ? 'We have stopped. We are stopped. This is us, being stopped.' : pirate ? this.pick(PIRATE) : this.on.line(c));
  }
  private pick(list: readonly string[]) { return list[this.said++ % list.length]!; }

  private view(line: string, refused = false) {
    const c = this.contact!, d = this.deals, pirate = c.side === PIRATE_SIDE, options: TalkOption[] = [];
    if (c.adrift) options.push({ label: 'Stand by. We are coming across', note: 'The ship flies you there', off: c.boardable ? undefined : 'There is no way in', pick: () => this.go(c) });
    else if (c.hove) options.push({ label: 'Stay there. We are coming across', note: 'The ship flies you there', pick: () => this.go(c) }, { label: 'Carry on, then', pick: () => { this.on.release(c); this.bye(); } });
    else {
      if (!pirate) options.push({ label: 'Where are you headed?', pick: () => this.view(c.cargo ? `${c.cargo[0]!.toUpperCase()}${c.cargo.slice(1)}, mostly. ${this.pick(WORK)}` : this.pick(WORK)) });
      if (!pirate) options.push({ label: 'May I come aboard?', off: c.boardable ? undefined : 'They have no airlock that fits', pick: () => this.ask(c) });
      options.push({ label: 'Cut your engines. I am taking your ship', off: c.boardable ? undefined : 'Too small to board', pick: () => this.threaten(c) });
      if (pirate && c.hostile) {
        const toll = Math.max(150, Math.round(d.p.credits * 0.08));
        options.push({ label: `Would ${cr(toll)} change your mind?`, off: d.p.credits < toll ? 'You do not have it' : undefined, pick: () => { d.earn(-toll); this.on.traffic()?.calm(); this.view('It would! Pleasure robbing you. Same time next week?'); } });
      }
    }
    if (refused) options.unshift(this.barge(c));
    options.push({ label: 'Out', pick: () => this.bye() });
    const v: TalkView = { name: c.title || c.name, title: c.title ? `${c.name}, ${c.kind}` : c.kind, css: FACTIONS[c.faction]?.css ?? (pirate ? '#ff8a70' : undefined), radio: true, line, options };
    this.talk.open(v);
  }

  private ask(c: Contact) {
    if (!welcomes(c, this.deals.p.standing[c.side] ?? 0) || !this.on.traffic()?.heave(c.id, true)) return this.view(this.pick(NO), true);
    this.on.stopped(c, true);
    this.closing(c, this.pick(YES), true);
  }
  private threaten(c: Contact) {
    const t = this.on.traffic(), lawful = c.side !== PIRATE_SIDE;
    if (lawful) this.deals.regard(c.side, -3);
    if (menace(this.deals.stats, c) > 1 && t?.heave(c.id, true)) {
      this.on.stopped(c, false);
      return this.closing(c, this.pick(FOLD), true);
    }
    // Everyone with a receiver heard that.
    if (lawful && t?.heard(c.pos)) t.trespass(c.id);
    this.closing(c, this.pick(SCORN), false);
  }
  /** They have said no, and that is not the end of it. */
  private barge(c: Contact): TalkOption {
    return { label: 'Then I am coming in anyway', note: 'We fly up close. Then hold L', off: c.boardable ? undefined : 'There is no way in', pick: () => { const line = this.pick(DARE); this.go(c); this.on.dared(c, line); } };
  }
  private go(c: Contact) {
    this.bye();
    this.on.approach(c);
  }
  private closing(c: Contact, line: string, agreed: boolean) {
    this.talk.open({ name: c.title || c.name, title: c.kind, css: FACTIONS[c.faction]?.css, radio: true, line, options: [...(agreed ? [{ label: 'Take us alongside', note: 'The ship flies itself', pick: () => this.go(c) }] : [this.barge(c)]), { label: 'Out', note: agreed ? 'Fly up close yourself, then press L' : 'Or shoot out the engines, and ask again', pick: () => this.bye() }] });
  }
  bye() {
    if (!this.contact) return;
    this.contact = null;
    this.talk.close();
    this.on.end();
  }
}
