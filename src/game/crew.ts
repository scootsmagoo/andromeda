// The people of the flagship: who they are, where they are at any hour, and what they have to say. Pure logic, the same every time for a seed.
import { Rng, hash32 } from '../core/rng';
import { KNOWN } from '../universe/faces';
import { properName } from '../universe/names';

export type Place = 'bridge' | 'engine' | 'hangar' | 'promenade' | 'street' | 'mess' | 'school' | 'quarters' | 'garden' | 'batteries' | 'medbay' | 'stores';
/** The rest are behind doors the captain cannot open. */
export const OPEN_PLACES: readonly Place[] = ['bridge', 'engine', 'hangar', 'promenade', 'street', 'mess', 'school', 'quarters', 'garden'];
export type Department = 'bridge' | 'engineering' | 'gunnery' | 'flight' | 'medical' | 'galley' | 'hydroponics' | 'school' | 'security' | 'stores' | 'hull';
export type Rank = 'Commander' | 'Lieutenant Commander' | 'Lieutenant' | 'Ensign' | 'Chief' | 'Petty Officer' | 'Crewmate';
export type Pronoun = 'she' | 'he' | 'they';
export type Role = 'crew' | 'partner' | 'child' | 'elder';

export const DEPARTMENTS: Record<Department, { label: string; count: number; at: Place; jobs: readonly string[]; /** Linear rgb. */ uniform: readonly [number, number, number] }> = {
  bridge: { label: 'Bridge', count: 48, at: 'bridge', jobs: ['helm', 'navigation', 'signals', 'sensors', 'damage control'], uniform: [0.03, 0.055, 0.14] },
  engineering: { label: 'Engineering', count: 240, at: 'engine', jobs: ['reactor watch', 'plasma lines', 'drive coils', 'coolant', 'the machine shop'], uniform: [0.42, 0.15, 0.025] },
  gunnery: { label: 'Gunnery', count: 210, at: 'batteries', jobs: ['the port battery', 'the starboard battery', 'fire control', 'the dorsal turrets', 'point defence'], uniform: [0.24, 0.03, 0.03] },
  flight: { label: 'Flight deck', count: 190, at: 'hangar', jobs: ['launch crew', 'fighter maintenance', 'fuelling', 'deck traffic', 'the fighter wing'], uniform: [0.4, 0.3, 0.05] },
  medical: { label: 'Medical', count: 60, at: 'medbay', jobs: ['the ward', 'surgery', 'the pharmacy', 'dental'], uniform: [0.42, 0.5, 0.52] },
  galley: { label: 'Galley', count: 90, at: 'mess', jobs: ['the bakery', 'the hot line', 'the soup station', 'washing up'], uniform: [0.5, 0.46, 0.38] },
  hydroponics: { label: 'Hydroponics', count: 56, at: 'garden', jobs: ['the orchard', 'the pond', 'the seedling racks', 'the beehives'], uniform: [0.06, 0.2, 0.05] },
  school: { label: 'School', count: 36, at: 'school', jobs: ['the little ones', 'the middle class', 'the seniors', 'music'], uniform: [0.2, 0.1, 0.28] },
  security: { label: 'Security', count: 90, at: 'promenade', jobs: ['promenade patrol', 'the lock office', 'the hangar gate'], uniform: [0.06, 0.07, 0.085] },
  stores: { label: 'Stores', count: 70, at: 'stores', jobs: ['cargo', 'the parts cage', 'provisions'], uniform: [0.2, 0.14, 0.08] },
  hull: { label: 'Hull and lamps', count: 50, at: 'street', jobs: ['lamps', 'pipes and drains', 'hull patching', 'air ducts'], uniform: [0.1, 0.17, 0.2] },
};
const BRIGHT = [[0.5, 0.06, 0.04], [0.55, 0.36, 0.03], [0.05, 0.3, 0.36], [0.12, 0.34, 0.08], [0.4, 0.1, 0.3], [0.08, 0.12, 0.45]] as const;
/** Those who work in overalls; the rest wear a long tunic. */
const HANDS: readonly Department[] = ['engineering', 'flight', 'hydroponics', 'stores', 'hull'];
export const CREW = Object.values(DEPARTMENTS).reduce((n, d) => n + d.count, 0);

export interface Person {
  id: number; seed: number; name: string; first: string; pronoun: Pronoun; age: number; role: Role;
  /** Crew only. */ rank?: Rank; dept?: Department;
  /** What they work at; for a partner, the job they found aboard. */ job?: string;
  /** Where that is. */ at?: Place;
  /** 0 day 06-14, 1 evening 14-22, 2 night 22-06. */ shift: 0 | 1 | 2;
  /** Index into `homes`. */ home: number;
  trait: Trait; hobby: string;
}
export interface Pet { name: string; kind: string }
export interface Home { cabin: string; people: number[]; pets: Pet[]; /** Bunkmates rather than kin. */ shared: boolean }

const TRAITS = ['cheerful', 'dry', 'anxious', 'proud', 'gossip', 'dreamer', 'gruff', 'gentle'] as const;
type Trait = (typeof TRAITS)[number];
const HOBBIES = ['chess', 'the choir', 'knitting', 'corridor football', 'model ships', 'baking', 'painting', 'the brass band', 'astronomy', 'amateur dramatics', 'tomato growing', 'cards', 'poetry', 'boxing', 'radio repair', 'dancing'] as const;
const PETS = ['cat', 'cat', 'cat', 'small dog', 'dog', 'rabbit', 'parrot', 'tortoise', 'gecko', 'hamster'] as const;
const PET_NAMES = ['Gasket', 'Biscuit', 'Admiral Socks', 'Rivet', 'Pudding', 'Fuse', 'Dumpling', 'Sprocket', 'Captain Whiskers', 'Beans', 'Toast', 'Comet', 'Professor', 'Mildew', 'Turnip', 'Ballast', 'Noodle', 'Hatch', 'Button', 'Lord Fluff'] as const;
const TRADES: readonly (readonly [string, Place])[] = [['the noodle counter', 'promenade'], ['the tailor shop', 'promenade'], ['the barber shop', 'promenade'], ['the bookstall', 'promenade'], ['the school kitchen', 'school'], ['the nursery', 'school'], ['the flower stall', 'street'], ['the ship newspaper', 'street'], ['the repair café', 'street'], ['the pottery room', 'street'], ['the beehives, part time', 'garden'], ['the bread counter', 'mess']];

export class Roster {
  readonly people: Person[] = [];
  readonly homes: Home[] = [];
  readonly crew: number;

  constructor(readonly seed: number) {
    const r = new Rng(hash32(seed, 0xc4e3)), taken = new Set<string>();
    const name = (family = '') => { for (;;) { const first = properName(r), n = `${first} ${family || properName(r)}`; if (first.length < 11 && !taken.has(n)) { taken.add(n); return { first, name: n }; } } };
    const add = (p: Pick<Person, 'role' | 'age' | 'home'> & Partial<Person>, family = '') => {
      const q: Person = { id: this.people.length, seed: r.seed(), ...name(family), pronoun: r.weighted([['she', 4], ['he', 4], ['they', 2]] as const), shift: 0, trait: r.pick(TRAITS), hobby: r.pick(HOBBIES), ...p };
      this.people.push(q);
      KNOWN.set(q.seed, { sex: q.pronoun === 'she' ? 'female' : q.pronoun === 'he' ? 'male' : undefined, old: q.role === 'elder' });
      this.homes[p.home]?.people.push(q.id);
      return q;
    };
    const open = (shared: boolean) => this.homes.push({ cabin: `${'ABCDEFG'[Math.floor(this.homes.length / 160)]}-${100 + (this.homes.length % 160)}`, people: [], pets: [], shared }) - 1;
    for (const [dept, d] of Object.entries(DEPARTMENTS) as [Department, (typeof DEPARTMENTS)[Department]][]) for (let i = 0; i < d.count; i++) {
      const f = i / d.count, rank: Rank = i === 0 ? (dept === 'bridge' ? 'Commander' : 'Lieutenant Commander') : f < 0.06 ? 'Lieutenant' : f < 0.13 ? 'Ensign' : f < 0.2 ? 'Chief' : f < 0.45 ? 'Petty Officer' : 'Crewmate';
      const age = i === 0 ? r.int(42, 60) : rank === 'Chief' ? r.int(36, 61) : rank === 'Ensign' ? r.int(22, 28) : r.int(20, 55);
      add({ role: 'crew', age, home: -1, dept, rank, job: r.pick(d.jobs), at: d.at, shift: dept === 'school' || i === 0 ? 0 : r.weighted([[0, 5], [1, 3], [2, 2]] as const) });
    }
    this.crew = this.people.length;
    // All signed on; now they find a cabin, and who shares it.
    const left = this.people.map((p) => p.id);
    for (let i = left.length - 1; i > 0; i--) { const j = r.int(0, i), t = left[i]!; left[i] = left[j]!; left[j] = t; }
    while (left.length) {
      const a = this.people[left.pop()!]!, kin = r.chance(0.52), home = open(!kin), H = this.homes[home]!, move = (p: Person) => { p.home = home; H.people.push(p.id); };
      move(a);
      if (!kin) { if (left.length) move(this.people[left.pop()!]!); continue; }
      const family = a.name.slice(a.first.length + 1), near = left.findLastIndex((q) => Math.abs(this.people[q]!.age - a.age) < 9);
      if (r.chance(0.28) && near >= 0) move(this.people[left.splice(near, 1)[0]!]!);
      else if (r.chance(0.86)) { const [job, at] = r.pick(TRADES), idle = r.chance(0.2); add({ role: 'partner', age: Math.max(20, a.age + r.int(-6, 6)), home, ...(idle ? {} : { job, at }) }, r.chance(0.5) ? family : ''); }
      const kids = a.age < 24 ? 0 : r.weighted([[0, 3], [1, 4], [2, 4], [3, 1.4]] as const);
      for (let k = 0; k < kids; k++) add({ role: 'child', age: r.int(Math.max(0, a.age - 45), Math.min(16, a.age - 20)), home }, family);
      if (a.age < 48 && r.chance(0.16)) add({ role: 'elder', age: a.age + r.int(24, 34), home }, family);
      if (r.chance(0.34)) H.pets.push({ name: r.pick(PET_NAMES), kind: r.pick(PETS) });
    }
  }

  private kin(p: Person, want: (q: Person) => boolean) { const h = this.homes[p.home]!; return h.shared ? [] : h.people.map((i) => this.people[i]!).filter((q) => q !== p && want(q)); }
  partnerOf(p: Person): Person | undefined { return p.role === 'crew' || p.role === 'partner' ? this.kin(p, (q) => q.role === 'crew' || q.role === 'partner')[0] : undefined; }
  childrenOf(p: Person): Person[] { return p.role === 'crew' || p.role === 'partner' ? this.kin(p, (q) => q.role === 'child') : []; }
  parentsOf(p: Person): Person[] { return p.role === 'child' ? this.kin(p, (q) => q.role === 'crew' || q.role === 'partner') : []; }
  onDuty(p: Person, clock: number): boolean { return p.role === 'crew' && Math.floor(((((clock - 6) % 24) + 24) % 24) / 8) === p.shift; }

  /** Where somebody is. `clock` is in hours and may run on past 24. At an alert the crew stand to and the families stay home. */
  placeOf(p: Person, clock: number, alert = false): Place {
    if (alert) return p.role === 'crew' ? p.at! : 'quarters';
    if (this.onDuty(p, clock)) return p.at!;
    const day = Math.floor(clock / 24), h = clock - day * 24, roll = (n: number, salt: number) => hash32(n, day, Math.floor(h / 1.5), salt) / 4294967296;
    const late = ((p.seed >>> 8) & 255) / 255, within = (a: number, b: number) => (a < b ? h >= a && h < b : h >= a || h < b);
    if (p.role === 'child') {
      if (within(8, 14) && p.age >= 4) return 'school';
      if (within(20 + p.age / 10, 7)) return 'quarters';
      // The very small go to the nursery when nobody is at home.
      if (p.age < 4 && within(8, 14)) return this.parentsOf(p).some((q) => !this.onDuty(q, clock) && !q.job) ? 'quarters' : 'school';
    } else if (p.role === 'crew' ? within([21 + late, 23 + late / 2, 7.5 + late][p.shift]!, [5, 7, 15][p.shift]!) : within(21.5 + late, 6.5)) return 'quarters';
    if (p.role === 'partner' && p.at && within(8.5, 14)) return p.at;
    // Kin go about together, so one roll serves the household. Children always go along; others now and then please themselves.
    const kin = !this.homes[p.home]!.shared, together = kin && (p.role === 'child' || roll(p.seed, 1) < 0.75), v = together ? roll(p.home + 7, 2) : roll(p.seed, 3);
    const meal = within(6, 7.5) || within(12, 13.5) || within(18, 19.5), evening = within(16.5, 21);
    const odds: readonly (readonly [Place, number])[] = p.role === 'elder' && !evening ? [['garden', 4], ['street', 3], ['promenade', 2], ['mess', meal ? 6 : 1], ['quarters', 3]]
      : kin && evening ? [['garden', 6], ['promenade', 2], ['street', 2], ['mess', meal ? 3 : 0.5], ['quarters', 3]]
        : [['garden', 1.5], ['promenade', 3], ['street', 3], ['mess', meal ? 6 : 1.5], ['quarters', 4]];
    let left = v * odds.reduce((s, [, w]) => s + w, 0);
    for (const [at, w] of odds) if ((left -= w) <= 0) return at;
    return 'quarters';
  }
  /** Everybody in a place at that hour. Pets are with their people. */
  whoIsHere(place: Place, clock: number, alert = false): Person[] { return this.people.filter((p) => this.placeOf(p, clock, alert) === place); }

  /** How to draw them, ready for the crowd's optional arrays. A uniform is worn on duty only; children wear what can be seen from far off. */
  look(p: Person, clock: number, alert = false): { seed: number; scale: number; cast: number; uniform: readonly [number, number, number] } {
    const crew = p.role === 'crew' && (alert || this.onDuty(p, clock));
    return { seed: p.seed, scale: p.role === 'child' ? 0.42 + Math.min(p.age, 16) * 0.034 : p.role === 'elder' ? 0.95 : 1, cast: crew && HANDS.includes(p.dept!) ? 1 : crew || p.role === 'child' ? 0 : 255, uniform: crew ? DEPARTMENTS[p.dept!].uniform : p.role === 'child' ? BRIGHT[p.seed % BRIGHT.length]! : [-1, 0, 0] };
  }
}

const rosters = new Map<number, Roster>();
export function rosterAt(seed: number): Roster {
  let r = rosters.get(seed);
  if (!r) { if (rosters.size > 3) rosters.clear(); rosters.set(seed, (r = new Roster(seed))); }
  return r;
}

// ---------------------------------------------------------------------------------------------
// Morale.

const EVENTS = {
  victory: 9, battle: -5, damage: -9, loss: -16, delivery: 5, payday: 7, shoreLeave: 12, lateWages: -13, shortRations: -10, feast: 8, wedding: 6, birth: 5, jump: 1, crime: -7, rescue: 10, repaired: 5,
} as const;
export type CrewEvent = keyof typeof EVENTS;
/** `detail` is a name or cargo to be spoken of, such as "medicine" for a delivery. */
export interface Happening { kind: CrewEvent; at: number; detail?: string }
export interface MoraleSave { value: number; at: number; log: Happening[] }
const REST = 60;

export class Morale {
  value: number;
  log: Happening[];
  private at: number;
  constructor(save?: MoraleSave) { this.value = save?.value ?? 68; this.at = save?.at ?? 0; this.log = save?.log.slice() ?? []; }
  /** `size` scales the blow: 0.5 for a scuffle, 2 for a disaster. The same thing again within a day moves people less. */
  happen(kind: CrewEvent, clock: number, size = 1, detail?: string): number {
    this.tick(clock);
    const again = this.log.filter((e) => e.kind === kind && clock - e.at < 24).length;
    this.value = Math.min(100, Math.max(0, this.value + (EVENTS[kind] * size) / (1 + again * 0.6)));
    this.log.push({ kind, at: clock, ...(detail ? { detail } : {}) });
    if (this.log.length > 12) this.log.shift();
    return this.value;
  }
  /** People settle back to their usual selves, half the way in two days. */
  tick(clock: number) { if (clock > this.at) { this.value = REST + (this.value - REST) * 0.5 ** ((clock - this.at) / 48); this.at = clock; } }
  get label(): string { const v = this.value; return v < 15 ? 'Near mutiny' : v < 32 ? 'Bitter' : v < 48 ? 'Weary' : v < 66 ? 'Steady' : v < 84 ? 'In good heart' : 'Proud as anything'; }
  /** How well they work: repairs, reloads, launches. */
  get effort(): number { return 0.8 + this.value * 0.003; }
  save(): MoraleSave { return { value: this.value, at: this.at, log: this.log.slice() }; }
}

// ---------------------------------------------------------------------------------------------
// Talk. {braces} are filled from the speaker's own life; a line that needs something they lack is never offered.
// {they} {them} {their} and {s} follow the partner's pronoun, {kthey} {kthem} {ktheir} {ks} the child's.

export interface TalkContext {
  clock: number; place?: Place; morale?: number; events?: readonly Happening[]; alert?: boolean;
  /** How often this person has been spoken to; nobody repeats themselves until they run out. */ visits?: number;
  shipName?: string;
}
type Lines = readonly string[];

const EVENT_LINES: Record<CrewEvent, Lines> = {
  victory: ['We won. I keep saying it out loud to check. We won.', 'They ran, Captain. Did you see them run?', 'Somebody in {job} has painted a tally mark on the bulkhead. I did not see who, and it was me.', 'The mess ran out of cake in nine minutes. Best victory yet.', '{partner} hugged me so hard after the all clear that my badge bent.', '{kid} wants to know if we beat the bad ones "properly". I said yes, very properly.'],
  battle: ['My ears are still ringing from the guns. Is it quiet in here, or is it me?', 'I counted every hit through the deck plates. You do not mean to count.', 'You kept your voice level on the speakers. That helped, Captain. More than you know.', '{kid} slept through the whole battle. The whole battle! I envy that child.', '{partner} and I have a rule: whoever gets off shift first finds the other. Took eleven minutes. Long ones.', 'I made tea during the shooting. Nobody drank it. It was for something to hold.', '{pet} hid in my boot locker for the entire fight and will not discuss it.'],
  damage: ['There is a hole where my locker was. Good view, mind you.', 'Repair parties have been at it all night. Take them something hot, if you can.', 'She is hurt, but she is a tough old ship. Listen, you can hear her holding.', 'The lamps flicker every time the pumps start. We are on it, Captain.', 'We had to carry {kid} past the scorched section. {kthey} asked if the ship needed a plaster.', 'I have patched that same duct three times. We are on first name terms.'],
  loss: ['There is an empty chair at our table. Nobody has moved it. Nobody will.', 'I keep starting to tell them something. Then I remember.', 'Thank you for reading the names yourself, Captain.', 'We are lighting lamps along the street tonight. You would be welcome.', '{partner} has not said much. We just sit. It is enough.', 'Hold on to the ones you have. That is all I know today.'],
  delivery: ['Heard we got the {detail} through. That will matter to somebody.', 'I helped lash down the {detail}. My back wants you to know that.', 'All that {detail}, and not one crate dropped. Well. One. It bounced.', 'Honest cargo, honest pay. My mother would weep with joy.', '{partner} worked a double loading that {detail}. {They} fell asleep in {their} soup.'],
  payday: ['Payday! I am rich until about Thursday.', 'Wages in on time. You would be amazed how far that goes, Captain.', '{kid} has already explained to me what my wages are for. It is a kite. In a spaceship.', 'I owe half of this to the card table and the other half to the noodle counter.', 'We are saving for a little place with a real sky. {partner} keeps the tin.'],
  shoreLeave: ['I stood in actual rain. I just stood there like a fool, grinning.', 'Back aboard with sand in everything I own. Worth it.', '{kid} met a cow. We will be hearing about the cow for some time.', '{partner} and I walked until there was no more path. No bulkheads! Imagine.', 'I bought a hat ashore. I am told it was a mistake. I stand by the hat.', 'Lovely down there. Quiet, though. I missed the hum by the second night.'],
  lateWages: ['About the wages, Captain. People are being polite about it. They will not be polite for ever.', 'I had to tell the noodle counter to put it on the slate. Again.', '{partner} says we can manage another week. {They} said that last week.', 'I did not sign on for the money, but I did sign on for some money.', 'The card table is playing for buttons. That is how bad it is.'],
  shortRations: ['Bean stew. Then beans. Tomorrow, I hear, a stew of beans.', 'I gave {kid} my pudding. I told {kthem} I was full.', 'The cooks are doing miracles, but you can only thin a soup so far.', 'I dreamed about toast. Just toast. I woke up sad.', 'Somebody has been eyeing the garden pond. Leave the fish alone, I said.'],
  feast: ['I have had three helpings and I regret only that there was no fourth.', 'The whole street smelled of cinnamon. Thank you for that, Captain.', '{partner} danced. In public! Twenty years I have waited for that.', '{kid} ate {ktheir} own weight in dumplings and is now lying on the floor, happy.', 'The bakery wept when the tray came back empty. Good weeping.'],
  wedding: ['Were you at the wedding? The brass band only knew two marches, so they played both.', 'I cried at the wedding. I barely know them. I cried anyway.', '{partner} looked at me during the vows, and I looked back, and well. You know.', 'They had the wedding in the garden, under the glass. A comet went by. You cannot buy that.', '{kid} carried the rings and only dropped one of them.'],
  birth: ['A baby on C deck! That makes us one heavier. I have told navigation.', 'New baby aboard. The whole corridor has gone quiet as mice.', 'I knitted something for the baby. It is either a hat or a sock.', '{kid} has asked if we may have a baby too. {partner} choked on {their} tea.', 'Born between two stars. What do you put on the form?'],
  jump: ['Did you feel that last jump? My teeth hummed.', 'New sky this morning. I never get tired of that.', 'My soup jumped a full second after I did.', '{kid} keeps a list of every star we visit. {kthey} say{ks} this one is "a good one".', 'You can always tell the new hands. They hold the rail when we jump.'],
  crime: ['They say we were smuggling. I say I saw nothing, and I say it very clearly.', 'I have told {kid} we are the good ones. Help me out here, Captain.', 'People are talking, Captain. Quietly, and that is worse.', '{partner} asked me whether we are pirates now. I did not have an answer ready.', 'I have worked for villains. The food was worse, but I knew where I stood.'],
  rescue: ['Those people we pulled out are in the mess, wrapped in our blankets. Go and see. It will do you good.', 'I gave one of the rescued ones my spare boots. They fit. Funny, that.', '{kid} has given a toy to a rescued child and has not asked for it back. I am bursting.', 'We went back for them. Not every ship would have. I will not forget it.', '{partner} came home from the ward and just said, "All of them." All of them, Captain.'],
  repaired: ['Listen to that. No rattle. I had got used to the rattle.', 'Fresh plating on the port side. She looks years younger.', 'The lift works! I had calves like a mountain goat.', 'All patched up. I signed my name on the inside of a panel. So did everybody.', '{kid} is disappointed that the hole has gone. {kthey} had named it.'],
};

const DEPT_LINES: Record<Department, Lines> = {
  bridge: ['{ship} answers the helm like a cathedral on ice. You plan your turns on Tuesday.', 'Quiet board, Captain. I like a quiet board.', 'I have the best window aboard and I am paid to look at the dials beneath it.', 'If you hear a small bell, that is only the coffee. If you hear a large bell, it is not the coffee.', 'Navigation says left. Sensors say right. We are going to have a meeting.', 'You left your cup on the arm of the chair, Captain. We have all been guarding it.'],
  engineering: ['Hear that note? A flat, just under middle C. The day it goes sharp, run.', 'She drinks coolant like a sailor on leave. All normal.', 'Do not touch the blue rail. Do not touch the red rail. The yellow rail is lovely.', 'You asked for full ahead and we gave you full ahead. My eyebrows will grow back.', 'We hang our socks by the number three exchanger. Dry in a minute. That was a secret.', 'There are five great engines on this ship and I love four of them.'],
  gunnery: ['Every gun has a name, Captain. Ours is Auntie. Do not make Auntie cross.', 'We drill the reload to a song. It is not a song I can sing to you.', 'Point me at something. Or better, do not. A clean barrel is a happy barrel.', 'I can put a round through a dinner plate at forty kilometres. I have not been asked to do the dishes since.', 'A quiet week in gunnery is a week of polishing. My reflection is sick of me.', 'It is a strange trade, hoping nobody ever needs you.'],
  flight: ['Mind the yellow line, Captain. It is there because of the last captain.', 'Bay four sticks. You kick it here, and then you apologise to it.', 'Fighters go out dirty and come back dirtier. I have stopped taking it personally.', 'I count them out and I count them in. That is the job, all the rest is hoses.', 'You brought her in a touch hot last time. Lovely flying. My heart stopped.', 'Whoever keeps drawing moustaches on the drones, they are getting very good.'],
  medical: ['You have not had your check-up, Captain. I know where you sit.', 'Three sprained ankles this week, all from corridor football. I am drafting a rule.', 'Drink water. Sleep. Lift with your knees. There, I have cured half the ship.', 'The ward is almost empty. I touch wood, and then I disinfect the wood.', 'I can mend most things. Bring them to me early, that is all I ask.', 'Dental sees everybody twice a year. Everybody, Captain.'],
  galley: ['Four thousand dumplings before breakfast. My hands dream in dumplings.', 'You look thin. Sit. That is not a suggestion, Captain.', 'The secret of the soup is that yesterday it was a different soup.', 'I had one complaint this week. We have since become engaged.', 'Bread out at five. If you come by the back door, I never saw you.', 'You can run a ship without guns. Try running one without onions.'],
  hydroponics: ['The bees do not know that they are in space. Please do not tell them.', 'First apples in a month. I will put one by for you.', 'That frog in the pond was not on any manifest. We have given him a rank.', 'I talk to the tomatoes. They are better listeners than the officers.', 'Every breath you take aboard went past my beans first. You are welcome.', 'Stand here a minute. No, just stand. There. That is what this place is for.'],
  school: ['Today we did fractions. A cake was harmed.', 'I asked them to draw the captain. You have six arms in most of these, and a very kind face.', 'They asked me how far home is. I said: about forty metres, second lift on the left.', 'One child has asked me "why" eighty times since breakfast. We have reached the birth of the universe.', 'Come and read to them, Captain. They would never get over it. Nor would I.', 'The school play has eleven pirates and one tree. The tree is excellent.'],
  security: ['All quiet. A lost shoe, a found shoe. Different shoes.', 'Someone reported a prowler on E deck. It was a cat. The cat has been warned.', 'I walk eleven kilometres a shift and end up exactly where I began.', 'I broke up an argument about chess. You would not think they would use the board.', 'I carry the baton to look serious. Mostly I give directions to the lavatory.', 'Everybody tells me everything. It is the hat.'],
  stores: ['I have four thousand left-handed gloves. Do not ask. I ask, every day.', 'Sign here. And here. And that one is only for my collection.', 'If it is aboard, I can find it. If I cannot find it, it was never aboard. That is the system.', 'Somebody has borrowed a crane. Borrowed. A crane.', 'We are down to the last crate of coffee. I have told nobody but you. Act natural.', 'I know what everybody asks for at three in the morning, Captain. I take it to my grave.'],
  hull: ['Forty thousand lamps on this ship, and I am personally acquainted with the bad ones.', 'If a pipe knocks twice it is air. If it knocks three times, it is somebody stuck.', 'I found a birthday card in a duct from before I was born. I put it back.', 'Been outside with a patch gun all morning. Big out there. Very big.', 'You will not notice my work, Captain. That is how you know that it is good.', 'Drains. People never thank you for the drains. Go on, then.'],
};

const PARTNER_LINES: Lines = ['{partner} works {partnerjob}. We wave when our shifts cross. It is a good wave.', 'I met {partner} in a stuck lift. Best four hours of my life.', '{partner} snores like a cooling pump. I cannot sleep without it now.', 'It is our anniversary next week. {partner} thinks that I have forgotten. I have a plan. It involves a boat on the pond.', 'If you see {partner}, tell {them} I have the keys. {They} always think{s} I have lost the keys.', '{partner} cooks and I wash up. It is less a marriage than a treaty.', '{partner} said this ship would be for two years. That was a while ago now. Neither of us has brought it up.', 'I put a note in {their} lunch every shift. {partner} has never mentioned it, but {they} keep{s} them all. I found the box.'];
const PARENT_LINES: Lines = ['{kid} is {kage} now. I blinked, Captain, that is all I did.', '{kid} wants to be a captain. I said, eat your greens. {kthey} said, does the captain? So. Do you?', 'If a child asks to see the reactor, that will be {kid}. The answer is no.', '{kid} has learned to whistle. The corridor has asked me to have a word.', '{kid} lost a tooth in the garden. We have forty people looking.', 'Everything I do on this ship, I do for a person who will not wear shoes. {kid}, I mean.', '{kid} drew on the cabin wall. It was so good that I framed the wall.', 'I sang {kid} the shift bells as a lullaby. Now {kthey} fall{ks} asleep at every watch change.'];
const PET_LINES: Lines = ['{pet} the {petkind} has eaten my duty roster. That is what I am telling my chief.', 'Have you seen a {petkind}? Answers to {pet}. Well. Does not answer to {pet}.', '{pet} floated during the gravity test and has demanded it daily since.', '{pet} has more friends on this deck than I have. For a {petkind}, that is good going.'];
const BUNK_LINES: Lines = ['I share {cabin} with {mate}. We have drawn a line down the middle. In chalk, and in spirit.', '{mate} talks in {mtheir} sleep. Mostly numbers. I have started playing them in the lottery.', 'Cabin {cabin}, if you ever want a card game. Bring your own chair.', '{mate} borrowed my good jacket and came back with a medal on it. I have questions.', 'No family aboard, unless you count {mate}. I suppose that I do count {mate}.'];

const TRAIT_LINES: Record<Trait, Lines> = {
  cheerful: ['Morning, Captain! Or evening. It is always a lovely one or the other.', 'I woke up on a starship. Again! Every day it is the same marvellous thing.', 'I counted my blessings and had to borrow somebody else’s fingers.', 'Look at that. Air! Everywhere you go on this ship, there is air.'],
  dry: ['I am having a wonderful time. This is the face that goes with it.', 'Nothing is on fire. I thought you might enjoy hearing that for once.', 'I am told there is a morale committee. I am told I am on it.', 'The brochure said "see the galaxy". I have seen duct nineteen.'],
  anxious: ['That hum is normal, isn’t it? It is normal. It is. Isn’t it?', 'I know where all the escape pods are. All of them. Ask me one.', 'Not worried, Captain. I just like to stand near the door.', 'I checked the seal twice. I am going back to check it once more, for luck.'],
  proud: ['My grandmother built hulls. She would have liked this one. She would have found fault, but she would have liked it.', 'There is not a finer ship out here. I will fight anyone who says so. Says otherwise, I mean.', 'I polished the plaque by the lift. Nobody asked me to. It is our name on it.', 'I tell them back home that I serve on {ship}. Then I wait for them to be impressed.'],
  gossip: ['You did not hear it from me, but the choir has split. Over a descant.', 'Two people from gunnery have been seen sharing one umbrella in the garden sprinklers. I name no names.', 'They say the first officer writes poetry. They say that some of it rhymes.', 'I know who has been taking the good spoons. I am waiting for the right moment.'],
  dreamer: ['Do you ever pick one star and wonder who is looking back?', 'I am writing a book about all this. You are in it. You are taller.', 'Some nights I sit under the garden glass and forget which way is up. It is very restful.', 'If you listen at the hull, you can nearly hear it. The nothing. It is not lonely at all.'],
  gruff: ['Captain.', 'Deck is clean. Keep it that way.', 'I do not do small talk. Weather is nice. There is none. We are done.', 'Boots, Captain. Wipe them. Rank does not come into it.'],
  gentle: ['You look tired, Captain. Has anybody asked you today how you are? How are you?', 'Take your time. The ship will keep for a minute.', 'I leave the hall lamp on for the night shift. It is nice to come home to a lamp.', 'You remembered my name. That is a small thing, and it is not a small thing.'],
};

const PLACE_LINES: Partial<Record<Place, Lines>> = {
  bridge: ['I still go quiet when I walk in here. It is that window.', 'Best seat in the galaxy, that chair of yours. We take turns when you are out. No, we do not.'],
  engine: ['Put your hand on the rail. Feel it? That is her heartbeat.', 'It is warm in here. In winter I would call it cosy. There is no winter. It is just warm.'],
  hangar: ['Stand still a moment and somebody will paint a number on you.', 'I like it when the doors are open and there is just nothing, held back by a blue line.'],
  promenade: ['Try the noodles. Then tell me I was right.', 'I come up here to look out. All that dark, and here is us with awnings.', 'That tree is older than my marriage, and it gets more attention.'],
  street: ['When I was new I got lost on this street. It is one street.', 'Somebody on the second floor plays the accordion at this hour. Give it a minute.', 'Washing lines on a warship. I would not trade it for an admiral’s yacht.'],
  mess: ['Do not have the fish. There is no fish. So whatever it is, do not have it.', 'Sit with us, Captain. Move up, all of you. Move up!', 'The left-hand urn is tea. The right-hand urn is an experiment.'],
  school: ['Watch where you step. That is not a mess, it is the solar system.', 'It smells of paint and jam in here. Best smell aboard.'],
  quarters: ['Mind the boots. There are always boots.', 'We keep our voices down on this corridor. The night shift is asleep, bless them.', 'Every door has a story here. Mine has a dent. That is also a story.'],
  garden: ['Shoes off, if you like. Everyone does. It is real grass.', 'I had my first kiss under that tree, and there are forty people who will tell you the same.', 'Look up. Go on. All that glass, and nothing over it but stars.'],
};
const HOUR_LINES = {
  night: ['Can’t sleep either, Captain? The kettle is on.', 'I like the night shift. The ship talks to you when the people stop.', 'Past midnight. This is the hour when the good conversations happen.'],
  morning: ['First coffee. Give me one minute, and then I am all yours.', 'Morning bells. My feet get up before I do.', 'The bread is just out. You can follow it with your eyes shut.'],
  evening: ['Lamps are going amber. That is my favourite part of the day.', 'End of the day shift. Listen to the lifts, they are all laughing.', 'Good evening for the garden, Captain. Every family aboard has had the same idea.'],
} as const;
const HOBBY_LINES: Lines = ['Come along to {hobby} some evening. We are terrible, and it is wonderful.', 'I took up {hobby} to calm my nerves. My nerves have taken up {hobby} too.', 'If I had not gone to space, it would have been {hobby}. I would have starved, happily.', 'Twelve of us do {hobby} on sixth-days. Thirteen, if you were to come.'];
const LOW: Lines = ['People are tired, Captain. Not cross. Tired. Cross comes next.', 'I have started counting the days. I did not use to count the days.', 'There is a petition going round. I have not signed it. I have read it, though.', 'Nobody is singing on the reload. You will have noticed.', 'A kind word would go a long way just now. A hot dinner would go further.', '{partner} asked if we should get off at the next port. I said, give it a week.'];
const HIGH: Lines = ['I would follow you into a black hole, Captain. I would complain, but I would follow.', 'There is a waiting list to join this ship. My cousin is on it. Is there any chance?', 'I have served on four ships. This is the first that I have called home by accident.', 'They were singing in the lift this morning. All of them. In parts.'];
const ALERT_CREW: Lines = ['At my post, Captain. Go, go!', 'Stations are manned. We have you covered.', 'Hatches sealed, helmets on. Give them trouble, Captain.', 'No time, Captain. Tell me a joke after. Promise me there is an after.', '{partner} is with the others below. I am where I should be. Let us get this done.'];
const ALERT_HOME: Lines = ['We have the door shut and the lamp on. We are all right. Go.', 'We are playing cards until the bells stop. I am letting everyone win.', 'You bring us through it, Captain. You always do.', 'I have packed the bag. I pack the bag every time, and then I unpack it.'];
const ALERT_KID: Lines = ['I am not scared. I am holding {pet} because {pet} is scared.', 'Are you going to go and win now?', 'We are allowed biscuits when the bells ring. Two!', 'I can feel the guns in my tummy.'];

const TODDLER: Lines = ['Ship!', 'Up! Up up up.', 'No.', 'I have a sock.', 'Are you a robot?', 'Boop.', 'Mine. This is mine. That is also mine.', 'You are big.'];
const KID: Lines = [
  'Are you the REAL captain? Say something in captain.', 'Did you know that space is just nothing, but a lot of it?', 'I can hold my breath for the whole lift. Watch. Oh, there is no lift here.', 'My {parentword} works {parentjob}. That is the most important one.', 'Miss a turn if you step on a dark tile. You just missed a turn.',
  'When I grow up I am going to be a captain, or a baker, or a frog.', 'I am {age}. How many are you?', 'We are playing pirates. You can be the ship.', 'There is a frog in the garden and he is a lieutenant.', 'I had four pancakes. Then I had to have a lie down.',
  'Is it true that you sleep in the chair?', 'I drew you. You have six arms, so you can press more buttons.', 'My {parentword} says you are braver than you look.', 'If the ship is moving, why aren’t we falling over?', 'I found a screw. If the ship breaks, it is because of this one. I am looking after it.',
  'I know a secret way through the ducts, but I am not allowed to know it.', 'I am allowed as far as that lamp. Not that lamp. THAT lamp.', '{pet} can do a trick. The trick is sitting.', 'When {pet} sneezes, that means there is a comet. It is science.', 'Can you turn the ship upside down? Just once? For my birthday?',
];
const TEEN: Lines = ['Hey. Captain. Sir. Whatever it is. Hey.', 'I have simulator time at four. I crashed your ship eleven times yesterday. Sorry. It is getting better.', 'My {parentword} works {parentjob}, so of course everybody thinks that I will. I want to do music.', 'There is literally nothing to do on this ship. It is only a mile long.', 'Did you always know that you wanted this? Everyone keeps asking me what I want.', 'I have never lived on a planet. People say that as if I were missing a leg.', 'We are starting a band. We have three drummers. It is a problem.', 'I have done the maths for the last jump. I got the same answer as navigation. Well, nearly. We would have been inside a moon.', 'Please do not tell my {parentword} that you saw me here.', 'I got top marks in orbital mechanics, and nobody in this family will stop telling the noodle counter.'];
const KID_SCHOOL: Lines = ['We are doing volcanoes. Mine worked too well.', 'Shh. It is quiet reading. I am quiet reading. I am reading QUIETLY.', 'Can you tell the teacher that you need me on the bridge?', 'I got a star for spelling. I spelled "gravity". It has a V.'];
const KID_GARDEN: Lines = ['The grass is real! You can eat it. You are not supposed to.', 'I am waiting for the frog. You have to be very boring, then he comes.', 'If you lie on your back and spin, the stars go round you. You are the middle.', 'We are having a picnic. That is your bit. It is mostly crust.'];
const PARTNER_OWN: Lines = ['I did not join the crew, I married it. {partner} works {partnerjob}.', 'You get used to it. You hang a curtain, you grow a tomato, and one day it is home.', 'I run {job}, and I know what this ship is really thinking. Ask me before you ask your officers.', 'I kept my own work. {job}, mornings only. It is good to be somebody’s something else.', 'When {partner} is on shift during a scare, I bake. If you ever see forty loaves, be gentle with us.', 'People ask if it is lonely. There are nearly two thousand of us, Captain. I would pay for lonely.', 'Our cabin is {cabin}. Knock any time. Bring nothing, and leave full.', 'We came aboard with two bags. Now we have a piano. Do not ask me how. There was a crane.'];
const ELDER: Lines = ['I am {age}, and I have outlived three ships. I like this one. Do not break it.', 'In my day the ships were half this size, and we were twice as cold.', 'Sit down, you make me tired. There. Now, tell me who is feeding you.', 'I came aboard for a visit. That was six years ago. The tea is good.', 'I have a bench in the garden. Everybody knows it is mine. The frog knows it is mine.', 'I knit for the gunners. Their hands get cold, the poor lambs, with all that death about.', 'I have seen forty captains. The good ones all looked worried. You look worried. Good.', 'My knees say that we are going to jump. My knees are never wrong.', 'You remind me of somebody. They were no good at chess either.', 'I sleep four hours and nap for nine. It is a full life.', 'They wanted to leave me on a nice quiet planet. Quiet! I would have been dead in a week.', 'I was a pilot once. Ask me about the Verge run. No, do ask. Nobody asks.'];

const FORMS: Record<Pronoun, readonly [string, string, string, string]> = { she: ['she', 'her', 'her', 's'], he: ['he', 'him', 'his', 's'], they: ['they', 'them', 'their', ''] };
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Every line this person might say now, filled in, with how likely each is to come first. */
function offer(p: Person, ctx: TalkContext, roster: Roster): [string, number][] {
  const h = ((ctx.clock % 24) + 24) % 24, home = roster.homes[p.home]!, partner = roster.partnerOf(p), kids = roster.childrenOf(p), day = Math.floor(ctx.clock / 24);
  const kid = kids[(p.seed + day) % Math.max(1, kids.length)], pet = home.pets[0], parent = roster.parentsOf(p).find((q) => q.job), mate = home.shared ? roster.people[home.people.find((i) => i !== p.id) ?? -1] : undefined;
  const fill: Record<string, string | undefined> = { ship: ctx.shipName ?? 'this ship', job: p.job, cabin: home.cabin, hobby: p.hobby, age: String(p.age), partner: partner?.first, partnerjob: at(partner?.job), kid: kid?.first, kage: kid && (kid.age ? String(kid.age) : 'nearly one'), pet: pet?.name, petkind: pet?.kind, mate: mate?.first, mtheir: mate && FORMS[mate.pronoun][2], parentword: parent && (parent.pronoun === 'she' ? 'mum' : parent.pronoun === 'he' ? 'dad' : 'parent'), parentjob: at(parent?.job) };
  if (partner) { const [a, b, c, s] = FORMS[partner.pronoun]; Object.assign(fill, { they: a, them: b, their: c, s, They: upper(a) }); }
  if (kid) { const [a, b, c, s] = FORMS[kid.pronoun]; Object.assign(fill, { kthey: a, kthem: b, ktheir: c, ks: s }); }
  const out: [string, number][] = [];
  const say = (lines: Lines | undefined, weight: number, extra?: Record<string, string>) => {
    for (const line of lines ?? []) {
      let whole = true;
      const text = line.replace(/\{(\w+)\}/g, (_, k: string) => { const v = extra?.[k] ?? fill[k]; if (v === undefined) whole = false; return v ?? ''; });
      // Sentences may begin with a name or job that is not capitalised.
      if (whole) out.push([text.replace(/(^|[.!?] )([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()), weight / Math.sqrt(lines!.length)]);
    }
  };
  if (ctx.alert) { say(p.role === 'crew' ? ALERT_CREW : p.role === 'child' ? (p.age < 4 ? TODDLER : ALERT_KID) : ALERT_HOME, 1); return out; }
  if (p.role === 'child') {
    if (p.age < 4) { say(TODDLER, 1); return out; }
    say(p.age > 12 ? TEEN : KID, 3);
    if (p.age <= 12) { if (ctx.place === 'school') say(KID_SCHOOL, 5); if (ctx.place === 'garden') say(KID_GARDEN, 5); }
    return out;
  }
  // The latest news comes first and is stale after two days.
  for (const e of ctx.events ?? []) { const age = ctx.clock - e.at; if (age >= 0 && age < 48) say(EVENT_LINES[e.kind], 14 * (1 - age / 48), { detail: e.detail ?? 'cargo' }); }
  if (ctx.morale !== undefined) { if (ctx.morale < 40) say(LOW, 12); else if (ctx.morale > 78) say(HIGH, 4); }
  if (p.role === 'crew') say(DEPT_LINES[p.dept!], roster.onDuty(p, ctx.clock) ? 6 : 2);
  if (p.role === 'partner') say(PARTNER_OWN, 5);
  if (p.role === 'elder') say(ELDER, 8);
  say(PARTNER_LINES, 3.5); say(PARENT_LINES, 4); say(PET_LINES, 2); say(HOBBY_LINES, 1.5);
  if (mate) say(BUNK_LINES, 3);
  say(TRAIT_LINES[p.trait], 3.5);
  if (ctx.place) say(PLACE_LINES[ctx.place], 1.6);
  say(h < 5 || h >= 22.5 ? HOUR_LINES.night : h < 9 ? HOUR_LINES.morning : h >= 17 ? HOUR_LINES.evening : undefined, 1.1);
  return out;
}
/** "in the bakery", "on the reactor watch": jobs are stored bare. */
function at(job?: string): string | undefined { return job && (/office|gate|stall|station|bookstall|counter/.test(job) ? 'at ' : /shop|bakery|ward|surgery|kitchen|nursery|room|pharmacy|orchard|cage|café/.test(job) ? 'in ' : /little ones|class|seniors|beehives/.test(job) ? 'with ' : 'on ') + job; }

/** Name and title as they would give it. */
export function titleOf(p: Person): string {
  return p.role === 'crew' ? `${p.rank} ${p.name}, ${DEPARTMENTS[p.dept!].label}` : p.role === 'child' ? `${p.name}, ${p.age || 'not yet one'}` : p.job ? `${p.name}, ${p.job}` : p.name;
}

/** One line of talk. The same person, day and `visits` always give the same line. */
export function talkTo(p: Person, ctx: TalkContext, roster: Roster): { name: string; line: string } {
  const lines = offer(p, ctx, roster), day = Math.floor(ctx.clock / 24);
  // A weighted shuffle, so that likely things are said first and nothing twice.
  const order = lines.map(([line, w], i) => ({ line, key: -Math.log((hash32(p.seed, day, i, 5) + 1) / 4294967297) / w })).sort((a, b) => a.key - b.key);
  return { name: titleOf(p), line: order[(ctx.visits ?? 0) % order.length]!.line };
}
