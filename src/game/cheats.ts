import { HANDS } from '../universe/hands';
import { FITS, MODELS, WEAPONS, type ModelId } from '../universe/arms';
import { SMALL_ARMS, type ArmId } from '../universe/smallarms';
import { cr, rackOf, type Dealings, type Fitout } from './dealings';

/**
 * What can be typed into the console. The ones that stay on live in the save, next to the money, and are read
 * wherever something would hurt, run out or cost anything. No drawing here: src/ui/console.ts does that.
 */

export interface CheatState {
  /** Nothing hurts: the ship, the command ship, or the android. */
  god: boolean;
  /** Magazines, missiles, gun power and the jetpack never run down. */
  ammo: boolean;
  /** The purse fills itself. `was` is what was in it before. */
  money: boolean; was: number;
  /** Every hired hand does their job, whether or not there is a bunk for them. */
  crew: boolean;
}
export const freshCheats = (): CheatState => ({ god: false, ammo: false, money: false, was: 0, crew: false });
/** What an endless purse shows. */
export const FORTUNE = 999_999_999;

/** What only the game can do. */
export interface CheatHooks {
  /** Hands over a hand weapon. */
  arm(id: ArmId): void;
  /** Whether the ship can be changed for another where it stands, and if not, why. */
  swap(): string | null;
  /** The crew, the ship or the command ship are not what they were. */
  crewed(): void; flagged(): void;
  /** Puts the player in the captain's chair, if they can be spared from where they are. */
  bridge(): boolean;
  /** Everything the death star has done, undone. How many worlds and stations that was. */
  rebuild(): { planets: number; stations: number };
  /** Everything mended and full. */
  mend(): void;
  /** Whoever is hostile stops being anything. How many that was. */
  smite(): number;
  /** Calls off whoever is angry. */
  calm(): void;
  save(): void;
}

type Say = string | string[];
interface Command { name: string; also?: string[]; args?: string; note: string; run(arg: string): Say }

/** The dearest thing a single pilot can fly. */
export const BEST = MODELS.filter((m) => m.id !== 'sovereign').reduce((x, y) => (y.cost > x.cost ? y : x)).id;
/** One of every trade first, so that whoever gets a bunk is somebody useful. */
export const BEST_CREW = [...HANDS].map((h, i) => ({ h, i, again: HANDS.findIndex((q) => q.trade === h.trade) < i })).sort((x, y) => Number(x.again) - Number(y.again) || x.i - y.i).map((x) => x.h);
/** A ship with everything there is bolted to it. */
export const fullFit = (): Fitout => ({ weapons: WEAPONS.map((w) => w.id), weapon: 'gatling', fits: Object.fromEntries(FITS.map((f) => [f.id, f.costs.length])) as Fitout['fits'], hull: 1, missiles: rackOf(MODELS.find((m) => m.id === BEST)!.guns, FITS.find((f) => f.id === 'rack')!.costs.length) });

/** "50k", "1.5m", "20,000". NaN if it is none of those. */
export function amount(s: string): number {
  const m = /^\+?([\d,_]*\.?\d+)\s*([kmb]?)$/i.exec(s.trim());
  return m ? Math.round(Number(m[1]!.replace(/[,_]/g, '')) * { '': 1, k: 1e3, m: 1e6, b: 1e9 }[m[2]!.toLowerCase()]!) : NaN;
}

export class Cheats {
  readonly commands: Command[];
  constructor(private deals: Dealings, private on: CheatHooks) {
    this.commands = [
      { name: 'god', also: ['godmode', 'iddqd'], args: '[on|off]', note: 'Nothing hurts you, your ship or your command ship. Buildings lose arguments with you', run: (a) => this.flip('god', a, 'You cannot be hurt. Try to be nice about it.', 'You can be hurt again. Mind the corners.') },
      { name: 'ammo', also: ['infiniteammo', 'infammo'], args: '[on|off]', note: 'Endless rounds, missiles, gun power and jetpack', run: (a) => this.flip('ammo', a, 'Nothing you carry will ever run dry.', 'Magazines have bottoms again.') },
      { name: 'money', also: ['credits', 'motherlode', 'rosebud', 'cash'], args: '[on|off|amount]', note: 'An endless purse, or just some: money 50k', run: (a) => this.money(a) },
      { name: 'weapons', also: ['guns', 'arms'], note: 'Every hand weapon, and every gun on the ship you are flying', run: () => this.weapons() },
      { name: 'ship', also: ['bestship'], args: '[name]', note: 'The best ship there is with everything fitted, and a command ship to park it in', run: (a) => this.ship(a) },
      { name: 'deathstar', also: ['moon', 'thatsnomoon', 'battlestation', 'lastword'], note: 'A death star, free, with its escort. Puts you on the bridge', run: () => this.deathstar() },
      { name: 'restore', also: ['rebuild', 'undo', 'genesis'], note: 'Puts back every planet and station you have destroyed', run: () => this.restore() },
      { name: 'fit', also: ['upgrade', 'maxship'], note: 'Every upgrade and gun on the ship you are flying', run: () => this.fit() },
      { name: 'crew', also: ['hire'], note: 'Everybody worth hiring, hired, and all of them working', run: () => this.crew() },
      { name: 'friends', also: ['rep', 'standing'], note: 'Everybody likes you, and whoever is chasing you goes home', run: () => this.friends() },
      { name: 'heal', also: ['repair', 'mend'], note: 'You and your ships, good as new and fully loaded', run: () => { this.on.mend(); return 'Everything that was broken is not.'; } },
      { name: 'kill', also: ['killall', 'smite'], note: 'Everybody hostile nearby has a very bad moment', run: () => this.kill() },
      { name: 'all', also: ['everything'], note: 'The lot', run: () => this.all() },
      { name: 'off', also: ['nocheat', 'honest'], note: 'Turns off god, ammo and money. You keep what you were given', run: () => this.off() },
      { name: 'status', note: 'What is on', run: () => this.status() },
      { name: 'help', also: ['?', 'commands'], note: 'This list', run: () => this.help() },
    ];
  }
  private get lit() { return this.deals.cheats; }

  /** One line, as typed. */
  run(line: string): string[] {
    // However it is put: "infinite ammo", "all weapons", "god mode", "/money 50k".
    const said = line.trim().toLowerCase().replace(/^[/~`]+/, '').replace(/^(?:infinite|unlimited|endless) (\w+)$/, '$1 on').replace(/^(?:all|best|max) (?=\w)/, '').replace(/^god mode/, 'god');
    const [word = '', ...rest] = said.split(/\s+/), c = this.find(word);
    if (!word) return [];
    if (!c) return [Object.hasOwn(EGGS, word) ? EGGS[word]! : this.guess(word)];
    const out = c.run(rest.join(' '));
    this.on.save();
    return typeof out === 'string' ? [out] : out;
  }
  private find(w: string) { return this.commands.find((c) => c.name === w || c.also?.includes(w)); }
  private guess(w: string) {
    const near = this.commands.find((c) => c.name.startsWith(w[0]!) && [...w].filter((ch) => c.name.includes(ch)).length >= w.length * 0.7);
    return `There is no "${w.slice(0, 24)}".${near ? ` Did you mean ${near.name}?` : ' Type help for what there is.'}`;
  }
  /** What a half typed word could become. */
  complete(start: string): string[] {
    const s = start.trimStart().toLowerCase();
    if (/^ship\s/.test(s)) return MODELS.map((m) => `ship ${m.id}`).filter((n) => n.startsWith(s));
    return s ? this.commands.map((c) => c.name).filter((n) => n.startsWith(s)) : [];
  }
  /** Called every frame: keeps the purse full. */
  tick() {
    if (this.lit.money) this.deals.p.credits = FORTUNE;
  }

  private flip(k: 'god' | 'ammo', arg: string, yes: string, no: string): Say {
    const C = this.lit, want = wants(arg);
    if (want === undefined) return `${k} takes on, off or nothing.`;
    C[k] = want ?? !C[k];
    if (C[k]) this.on.mend();
    return C[k] ? yes : no;
  }
  private money(arg: string): Say {
    const C = this.lit, P = this.deals.p, n = amount(arg), want = /^(inf|infinite|endless)$/.test(arg) ? true : wants(arg);
    if (n > 0) {
      if (C.money) return 'You already have all of it.';
      this.deals.earn(Math.min(n, FORTUNE - P.credits));
      return `${cr(n)}, found down the back of the pilot's chair. You have ${cr(P.credits)}.`;
    }
    if (want === undefined) return 'money takes an amount, on or off. For example: money 50k';
    const on = want ?? !C.money;
    if (on === C.money) return on ? 'It is already endless.' : 'It is already finite, sadly.';
    if (on) C.was = P.credits;
    else P.credits = C.was;
    C.money = on;
    this.tick();
    return on ? 'Your purse no longer has a bottom.' : `Your purse is itself again: ${cr(P.credits)}.`;
  }
  private weapons(): Say {
    for (const a of SMALL_ARMS) this.on.arm(a.id);
    const f = this.deals.fitout, m = this.deals.model;
    f.weapons = WEAPONS.map((w) => w.id);
    this.deals.onShip(false);
    return [`${SMALL_ARMS.length} hand weapons in your holster. It is a large holster.`, `${WEAPONS.length} guns on the ${m.name}. Numbers or the wheel change between them.`];
  }
  private fit(): Say {
    const P = this.deals.p, gun = this.deals.fitout.weapon;
    P.ships[P.ship] = { ...fullFit(), weapon: gun };
    this.deals.onShip(false);
    return `The ${this.deals.model.name} has everything a yard can sell, bolted on.`;
  }
  private ship(arg: string): Say {
    const m = arg ? MODELS.find((q) => q.id === arg || q.name.toLowerCase() === arg || (arg.length > 2 && q.id.startsWith(arg))) : null;
    if (arg && !m) return [`Nobody builds one of those. There are: ${MODELS.map((q) => q.id).join(', ')}.`];
    const out: string[] = [];
    if (!m || m.id !== 'sovereign') out.push(this.bestow(m?.id ?? BEST));
    if (!m || m.id === 'sovereign') out.push(this.command());
    return out;
  }
  private bestow(id: ModelId): string {
    const P = this.deals.p, name = MODELS.find((m) => m.id === id)!.name;
    P.ships[id] = fullFit();
    if (P.ship === id) { this.deals.onShip(false); return `The ${name} you are in has just got a great deal better.`; }
    const why = this.on.swap() ?? (this.deals.used > this.deals.roomOn(id) ? 'your cargo does not fit in it' : null);
    if (why) return `The ${name} is yours, with everything fitted. It is waiting at any port, because ${why}.`;
    P.ship = id;
    this.deals.onShip(true);
    return `You are flying the ${name}, with everything fitted. Your old ship waits at any port.`;
  }
  private command(): string {
    const P = this.deals.p;
    if (P.flag) { P.flag.hull = P.flag.shield = 1; this.on.flagged(); return `The ${P.flag.name} is mended, and has come to find you.`; }
    P.flag = { name: MODELS.find((m) => m.id === 'sovereign')!.name, hull: 1, shield: 1, morale: null };
    this.on.flagged();
    return `The ${P.flag.name}, a mile of command ship, is standing off nearby. She came with eleven hundred people. They have questions.`;
  }
  private deathstar(): Say {
    const P = this.deals.p, had = !!P.flag?.moon;
    if (had) P.flag!.hull = P.flag!.shield = 1; else this.deals.giveMoon();
    this.on.flagged();
    const aboard = this.on.bridge();
    return [
      had ? `The ${P.flag!.name} is mended.` : `The ${P.flag!.name} is yours. The dockyard has been told it was a clerical error.`,
      aboard ? 'You are on the bridge. T or Tab picks a target, X fires. J jumps to the target, M is the star map.' : 'She is standing off nearby. Land in her hangar, take the lift to the bridge and sit in the captain’s chair.',
      'Two warships, four gunships and eight fighters go wherever she goes.',
    ];
  }
  private restore(): Say {
    const n = this.on.rebuild(), say = (k: number, one: string) => (k ? `${k} ${one}${k === 1 ? '' : 's'}` : '');
    return n.planets + n.stations ? `${[say(n.planets, 'planet'), say(n.stations, 'station')].filter(Boolean).join(' and ')} put back, exactly as they were. Nobody there will hear a word about it.` : 'Nothing is missing. Not on your account, anyway.';
  }
  private crew(): Say {
    const P = this.deals.p, had = P.hands.length, order = new Map(BEST_CREW.map((h, i) => [h.id, i]));
    for (const h of BEST_CREW) if (!P.hands.some((q) => q.id === h.id)) P.hands.push({ id: h.id, since: P.clock, past: 0, spoke: -1e4, party: false });
    P.hands.sort((x, y) => (order.get(x.id) ?? 99) - (order.get(y.id) ?? 99));
    this.lit.crew = true;
    this.on.crewed();
    const n = P.hands.length - had;
    return [n ? `${n} joined, which makes ${P.hands.length}. Nobody asked what it pays.` : 'They are all here already.', 'Those without a bunk have hung hammocks somewhere, and still do their jobs. They stay with the ship unless you ask them along: press O.'];
  }
  private friends(): Say {
    this.deals.p.standing = this.deals.p.standing.map(() => 100);
    this.on.calm();
    return 'Everybody likes you now. Several of them could not say why.';
  }
  private kill(): Say {
    const n = this.on.smite();
    return n ? `${n} fewer ${n === 1 ? 'person has' : 'people have'} a problem with you.` : 'Nobody here means you any harm. Awkward.';
  }
  private all(): Say {
    const C = this.lit, out: string[] = [];
    if (!C.god) out.push(...this.run('god on'));
    if (!C.ammo) out.push(...this.run('ammo on'));
    if (!C.money) out.push(...this.run('money on'));
    for (const k of ['ship', 'weapons', 'crew', 'friends']) out.push(...this.run(k));
    return out;
  }
  private off(): Say {
    const C = this.lit, any = C.god || C.ammo || C.money;
    if (C.money) this.money('off');
    C.god = C.ammo = false;
    return any ? 'You are mortal, and on a budget.' : 'Nothing was on. You are doing this by yourself.';
  }
  private status(): Say {
    const C = this.lit, on = [C.god && 'god', C.ammo && 'ammo', C.money && 'money'].filter(Boolean);
    return on.length ? `On: ${on.join(', ')}.` : 'Nothing is on.';
  }
  private help(): Say { return this.commands.map((c) => `${`${c.name}${c.args ? ` ${c.args}` : ''}`}\t${c.note}`); }
}

/** On, off, or null for the other one. Undefined for nonsense. */
const wants = (s: string): boolean | null | undefined => (s === '' ? null : /^(on|1|true|yes)$/.test(s) ? true : /^(off|0|false|no)$/.test(s) ? false : undefined);

const EGGS: Record<string, string> = {
  xyzzy: 'Nothing happens.', sudo: 'You are already in charge here. It is only you.', hello: 'Hello. This is a console. It is flattered, though.', please: 'Lovely manners. Which one, though? Type help.',
  sorry: 'It is all right. Type off if you mean it.', exit: 'Press ~ or Esc.', quit: 'Press ~ or Esc.', noclip: 'The walls have asked us not to.', idclip: 'The walls have asked us not to.', idkfa: 'Old habits. Type all.', win: 'You are a robot with a spaceship. You have won.',
  cat: 'The one on the command ship. Nobody admits to owning it.', npm: 'added 1,140 crew, and found 0 vulnerabilities',
};
