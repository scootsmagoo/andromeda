import { HANDS } from '../universe/hands';
import { FITS, MODELS, WEAPONS, type ModelId } from '../universe/arms';
import { SMALL_ARMS, type ArmId } from '../universe/smallarms';
import { RANKS, atWar } from '../universe/war';
import { STRANGE, STRANGE_BY, type StrangeId } from '../universe/strange';
import { WILD, WILD_BY, type WildId } from '../universe/wilds';
import { POWER } from './strange/powers';
import { whichWild } from './wilds/word';
import { whichOdd } from './strange/word';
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
  /** Whether the player is aboard the command ship already. */
  aboard(): boolean;
  /** Everything the death star has done, undone. How many worlds and stations that was. */
  rebuild(): { planets: number; stations: number };
  /** Everything mended and full. */
  mend(): void;
  /** Whoever is hostile stops being anything. How many that was. */
  smite(): number;
  /** Starts a battle for a town in this system. Its name, or null if there is none that could change hands. */
  battle(): string | null;
  /** Calls off whoever is angry. */
  calm(): void;
  /** Puts one of the nine lost places right and hands over its power, or takes that back. */
  /** Straight to the Paramount, as if for the first time if `fresh`. False if there is no going from here. */ parade(fresh: boolean): boolean;
  strange(id: StrangeId, on: boolean): void; done(id: StrangeId): boolean;
  /** The same with something in wild space, and the gear it gives. */ wild(id: WildId, on: boolean): void; tamed(id: WildId): boolean;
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
      { name: 'god', also: ['godmode', 'iddqd'], args: '[on|off]', note: 'You, your ship and your command ship take no damage', run: (a) => this.flip('god', a, 'God mode on. You and your ships take no damage.', 'God mode off. You and your ships can be damaged again.') },
      { name: 'ammo', also: ['infiniteammo', 'infammo'], args: '[on|off]', note: 'Unlimited rounds, missiles, gun power and jetpack fuel', run: (a) => this.flip('ammo', a, 'Unlimited ammo on.', 'Unlimited ammo off.') },
      { name: 'money', also: ['credits', 'motherlode', 'rosebud', 'cash'], args: '[on|off|amount]', note: 'Unlimited credits, or a set amount: money 50k', run: (a) => this.money(a) },
      { name: 'weapons', also: ['guns', 'arms'], note: 'Gives you every hand weapon, and every gun for the ship you are flying', run: () => this.weapons() },
      { name: 'ship', also: ['bestship'], args: '[name]', note: 'Gives you the best ship, fully upgraded, and a command ship', run: (a) => this.ship(a) },
      { name: 'deathstar', also: ['moon', 'thatsnomoon', 'battlestation', 'lastword'], args: '[bridge]', note: 'A free death star with its escort, right where you are. Add bridge to start at the helm', run: (a) => this.deathstar(a) },
      { name: 'restore', also: ['rebuild', 'undo', 'genesis'], note: 'Puts back every planet and station you have destroyed', run: () => this.restore() },
      { name: 'fit', also: ['upgrade', 'maxship'], note: 'Fits every upgrade to the ship you are flying', run: () => this.fit() },
      { name: 'crew', also: ['hire'], note: 'Hires the best crew, all working', run: () => this.crew() },
      { name: 'friends', also: ['rep', 'standing'], note: 'Every faction likes you, and nobody nearby is hostile', run: () => this.friends() },
      { name: 'heal', also: ['repair', 'mend'], note: 'Repairs and reloads you and your ships', run: () => { this.on.mend(); return 'You and your ships are repaired and reloaded.'; } },
      { name: 'kill', also: ['killall', 'smite'], note: 'Kills every enemy nearby', run: () => this.kill() },
      { name: 'war', also: ['battle', 'siege'], note: 'Starts a battle for a city in the system you are in', run: () => { const n = this.on.battle(); return n ? `${n} is under attack. Land there, or press N to find it.` : 'No city here can change hands. Try a system with a city that is not a capital.'; } },
      { name: 'strange', also: ['powers', 'gifts'], args: '[name]', note: 'Gives you all nine powers from the lost places. With a name, marks that place done or not done: strange kitchen', run: (a) => this.strange(a) },
      { name: 'wild', also: ['gear', 'wilds', 'space'], args: '[name]', note: 'Gives you all the ship gear from wild space. With a name, marks that one done or not done: wild belt', run: (a) => this.wild(a) },
      { name: 'parade', also: ['strutt', 'paramount', 'dominion'], args: '[again]', note: 'Opens a door to the Grand Parade right where you are. Add again to undo whatever you did there', run: (a) => (this.on.parade(/^(again|new|reset)/.test(a)) ? 'The Paramount will see you now.' : 'You cannot go to the Grand Parade from here. Go back to your ship or stand on the ground first.') },
      { name: 'rank', args: '[name]', note: 'Gives you a rank with whoever you have enlisted with: rank marshal', run: (a) => this.rank(a) },
      { name: 'all', also: ['everything'], note: 'Runs god, ammo, money, ship, weapons, crew and friends', run: () => this.all() },
      { name: 'off', also: ['nocheat', 'honest'], note: 'Turns off god, ammo and money. You keep what you were given', run: () => this.off() },
      { name: 'status', note: 'Shows which cheats are on', run: () => this.status() },
      { name: 'help', also: ['?', 'commands'], note: 'Shows this list', run: () => this.help() },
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
    return `There is no command "${w.slice(0, 24)}".${near ? ` Did you mean ${near.name}?` : ' Type help for the list.'}`;
  }
  /** What a half typed word could become. */
  complete(start: string): string[] {
    const s = start.trimStart().toLowerCase();
    if (/^ship\s/.test(s)) return MODELS.map((m) => `ship ${m.id}`).filter((n) => n.startsWith(s));
    if (/^strange\s/.test(s)) return STRANGE.map((d) => `strange ${d.id}`).filter((n) => n.startsWith(s));
    if (/^wild\s/.test(s)) return WILD.map((d) => `wild ${d.id}`).filter((n) => n.startsWith(s));
    return s ? this.commands.map((c) => c.name).filter((n) => n.startsWith(s)) : [];
  }
  /** Called every frame: keeps the purse full. */
  tick() {
    if (this.lit.money) this.deals.p.credits = FORTUNE;
  }

  private flip(k: 'god' | 'ammo', arg: string, yes: string, no: string): Say {
    const C = this.lit, want = wants(arg);
    if (want === undefined) return `Type ${k} on, ${k} off, or just ${k} to switch it.`;
    C[k] = want ?? !C[k];
    if (C[k]) this.on.mend();
    return C[k] ? yes : no;
  }
  private money(arg: string): Say {
    const C = this.lit, P = this.deals.p, n = amount(arg), want = /^(inf|infinite|endless)$/.test(arg) ? true : wants(arg);
    if (n > 0) {
      if (C.money) return 'You already have unlimited credits.';
      this.deals.earn(Math.min(n, FORTUNE - P.credits));
      return `Added ${cr(n)}. You have ${cr(P.credits)}.`;
    }
    if (want === undefined) return 'Type money on, money off, or an amount. For example: money 50k';
    const on = want ?? !C.money;
    if (on === C.money) return on ? 'Unlimited credits are already on.' : 'Unlimited credits are already off.';
    if (on) C.was = P.credits;
    else P.credits = C.was;
    C.money = on;
    this.tick();
    return on ? 'Unlimited credits on.' : `Unlimited credits off. You have ${cr(P.credits)}.`;
  }
  private weapons(): Say {
    for (const a of SMALL_ARMS) this.on.arm(a.id);
    const f = this.deals.fitout, m = this.deals.model;
    f.weapons = WEAPONS.map((w) => w.id);
    this.deals.onShip(false);
    return [`${SMALL_ARMS.length} hand weapons added. Press Q to draw.`, `${WEAPONS.length} guns on the ${m.name}. Numbers or the wheel change between them.`];
  }
  private fit(): Say {
    const P = this.deals.p, gun = this.deals.fitout.weapon;
    P.ships[P.ship] = { ...fullFit(), weapon: gun };
    this.deals.onShip(false);
    return `The ${this.deals.model.name} now has every upgrade.`;
  }
  private ship(arg: string): Say {
    const m = arg ? MODELS.find((q) => q.id === arg || q.name.toLowerCase() === arg || (arg.length > 2 && q.id.startsWith(arg))) : null;
    if (arg && !m) return [`There is no ship by that name. Choose from: ${MODELS.map((q) => q.id).join(', ')}.`];
    const out: string[] = [];
    if (!m || m.id !== 'sovereign') out.push(this.bestow(m?.id ?? BEST));
    if (!m || m.id === 'sovereign') out.push(this.command());
    return out;
  }
  private bestow(id: ModelId): string {
    const P = this.deals.p, name = MODELS.find((m) => m.id === id)!.name;
    P.ships[id] = fullFit();
    if (P.ship === id) { this.deals.onShip(false); return `The ${name} you are flying now has every upgrade.`; }
    const why = this.on.swap() ?? (this.deals.used > this.deals.roomOn(id) ? 'your cargo does not fit in it' : null);
    if (why) return `The ${name} is yours, fully upgraded. It is waiting at any port, because ${why}.`;
    P.ship = id;
    this.deals.onShip(true);
    return `You are flying the ${name}, fully upgraded. Your old ship waits at any port.`;
  }
  private command(): string {
    const P = this.deals.p;
    if (P.flag) { P.flag.hull = P.flag.shield = 1; this.on.flagged(); return `The ${P.flag.name} is repaired and waiting nearby.`; }
    P.flag = { name: MODELS.find((m) => m.id === 'sovereign')!.name, hull: 1, shield: 1, morale: null };
    this.on.flagged();
    return `The ${P.flag.name}, your new command ship, is waiting nearby. Press N and pick it to go aboard.`;
  }
  private deathstar(arg: string): Say {
    if (arg && arg !== 'bridge') return 'Type deathstar, or deathstar bridge to start at the helm.';
    const P = this.deals.p, had = !!P.flag?.moon, name = () => P.flag!.name;
    if (had) P.flag!.hull = P.flag!.shield = 1; else this.deals.giveMoon();
    this.on.flagged();
    const helm = arg === 'bridge' && this.on.bridge(), in0 = this.on.aboard();
    return [
      had ? `Your death star, the ${name()}, is repaired and ${in0 ? 'you are aboard it' : 'has come to you'}.` : `Your death star, the ${name()}, is ${in0 ? 'ready and you are aboard it' : 'here, in front of you'}.`,
      helm ? 'You are at the helm. Tab lists targets, X fires the main gun, C gives orders, E leaves the chair.'
        : in0 ? 'Take the lift to the bridge and press E at the captain’s chair to fly it.'
          : `${arg ? 'You have to be in your ship to start at the helm. ' : ''}To go aboard: press N, pick the ${name()}, then Appear there. The lift goes to the bridge.`,
    ];
  }
  private restore(): Say {
    const n = this.on.rebuild(), say = (k: number, one: string) => (k ? `${k} ${one}${k === 1 ? '' : 's'}` : '');
    return n.planets + n.stations ? `${[say(n.planets, 'planet'), say(n.stations, 'station')].filter(Boolean).join(' and ')} restored.` : 'Nothing to restore: you have not destroyed any planets or stations.';
  }
  private crew(): Say {
    const P = this.deals.p, had = P.hands.length, order = new Map(BEST_CREW.map((h, i) => [h.id, i]));
    for (const h of BEST_CREW) if (!P.hands.some((q) => q.id === h.id)) P.hands.push({ id: h.id, since: P.clock, past: 0, spoke: -1e4, party: false });
    P.hands.sort((x, y) => (order.get(x.id) ?? 99) - (order.get(y.id) ?? 99));
    this.lit.crew = true;
    this.on.crewed();
    const n = P.hands.length - had;
    return [n ? `${n} joined. You have ${P.hands.length} crew.` : 'You already have the best crew.', 'They all work, even without a bunk. Press O to ask them to come with you on foot.'];
  }
  private friends(): Say {
    this.deals.p.standing = this.deals.p.standing.map(() => 100);
    this.on.calm();
    return 'Every faction likes you now.';
  }
  private kill(): Say {
    const n = this.on.smite();
    return n ? `Killed ${n} ${n === 1 ? 'enemy' : 'enemies'}.` : 'No enemies nearby.';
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
    return any ? 'God mode, unlimited ammo and unlimited credits are off.' : 'No cheats were on.';
  }
  private strange(a: string): Say {
    const keys = 'Enter uses the one you hold. Backspace shows them all.';
    if (!a) { for (const d of STRANGE) this.on.strange(d.id, true); return ['You have all nine powers.', keys]; }
    const id = whichOdd(a, Object.fromEntries(STRANGE.map((d) => [d.id, POWER[d.id].name])) as Record<StrangeId, string>);
    if (!id) return `There is no lost place by that name. Choose from: ${STRANGE.map((d) => d.id).join(', ')}.`;
    const on = !this.on.done(id), p = POWER[id].name; this.on.strange(id, on);
    return on ? [`${STRANGE_BY[id].name} is marked as done. You have ${p.toLowerCase()}.`, keys] : `${STRANGE_BY[id].name} is marked as not done. ${p} is gone until you put it right.`;
  }
  private wild(a: string): Say {
    const keys = 'It works in your ship. Backspace picks it, Enter uses it.';
    if (!a) { for (const d of WILD) this.on.wild(d.id, true); return ['You have all the gear from wild space.', keys]; }
    const id = whichWild(a); if (!id) return `There is nothing by that name in wild space. Choose from: ${WILD.map((d) => d.id).join(', ')}.`;
    const on = !this.on.tamed(id), { name, gear } = WILD_BY[id]; this.on.wild(id, on);
    return on ? [`${name} is marked as done. You have ${gear.name.toLowerCase()}.`, keys] : `${name} is marked as not done. ${gear.name} is gone until you win it again.`;
  }
  private rank(a: string): Say {
    const w = atWar(); if (!w || w.side === null) return 'You have not enlisted with anybody. Press B and choose War.';
    const r = a ? RANKS.find((q) => q.name.toLowerCase().startsWith(a.trim().toLowerCase())) : RANKS[RANKS.length - 1]; if (!r) return `Ranks are ${RANKS.map((q) => q.name).join(', ')}.`;
    w.merit[w.side] = r.at; this.on.save(); return `You are a ${r.name}.`;
  }
  private status(): Say {
    const C = this.lit, on = [C.god && 'god', C.ammo && 'ammo', C.money && 'money'].filter(Boolean);
    return on.length ? `On: ${on.join(', ')}.` : 'No cheats are on.';
  }
  private help(): Say { return this.commands.map((c) => `${`${c.name}${c.args ? ` ${c.args}` : ''}`}\t${c.note}`); }
}

/** On, off, or null for the other one. Undefined for nonsense. */
const wants = (s: string): boolean | null | undefined => (s === '' ? null : /^(on|1|true|yes)$/.test(s) ? true : /^(off|0|false|no)$/.test(s) ? false : undefined);

const EGGS: Record<string, string> = {
  hello: 'Type help for the list of cheats.', please: 'Type help for the list of cheats.',
  sorry: 'Type off to turn the cheats off.', exit: 'Press ~ or Esc to close this.', quit: 'Press ~ or Esc to close this.', noclip: 'There is no cheat for walking through walls.', idclip: 'There is no cheat for walking through walls.', idkfa: 'Type all to turn everything on.',
};
