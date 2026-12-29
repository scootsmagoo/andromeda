import { clamp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { properName } from './names';
import { GOOD } from './trade';
import type { PlanetDef } from './types';

/** Land the player has claimed, and what people make of it. Pure rules: no drawing, no player, no clock of its own. */

export type BuildKind = 'post' | 'pad' | 'home' | 'solar' | 'reactor' | 'farm' | 'mine' | 'works' | 'lab' | 'store' | 'market' | 'canteen' | 'garden' | 'lamp' | 'turret' | 'statue';
/** What only cities have, beside everything colonies can build. */
export type HouseKind = BuildKind | 'shop' | 'club' | 'den' | 'tree';
export interface BuildDef {
  id: BuildKind; name: string; cost: number; /** Seconds to put up. */ time: number; note: string;
  /** Above zero it makes power, below zero it needs it. */
  power: number; beds: number; jobs: number; /** People it feeds. */ food: number; store: number; joy: number; guard: number;
  /** People who have to live here first. */
  need: number;
}
const b = (id: BuildKind, name: string, cost: number, time: number, note: string, o: Partial<BuildDef> = {}): BuildDef => ({ id, name, cost, time, note, power: 0, beds: 0, jobs: 0, food: 0, store: 0, joy: 0, guard: 0, need: 0, ...o });
export const BUILDS: readonly BuildDef[] = [
  b('post', 'Charter house', 0, 0, 'Where it started. Three bunks, a kettle and a flag.', { power: 6, beds: 3, food: 4, store: 40, joy: 2 }),
  b('pad', 'Landing pad', 900, 14, 'Settlers and freighters need somewhere to come down. So do you.', { power: -1 }),
  b('home', 'Habitat', 700, 12, 'Six beds and a window each.', { power: -2, beds: 6 }),
  b('solar', 'Solar field', 450, 8, 'Free power, as much as this sun allows.', { power: 8 }),
  b('farm', 'Greenhouse', 800, 14, 'Feeds a dozen. What nobody eats is sold as grain.', { power: -3, jobs: 2, food: 12 }),
  b('mine', 'Mine', 1200, 18, 'Digs up whatever this world is made of.', { power: -5, jobs: 3 }),
  b('store', 'Warehouse', 500, 10, 'Room for 80 units. The freighter only buys what is in it.', { store: 80 }),
  b('canteen', 'Canteen', 1200, 14, 'One soup, many opinions about it.', { power: -2, jobs: 1, joy: 14, need: 4 }),
  b('market', 'Market stall', 1500, 12, 'A trader sets up here, for the settlers and for you.', { power: -1, jobs: 1, joy: 8, need: 5 }),
  b('garden', 'Garden', 400, 8, 'Trees, a bench, and somebody who tells you about the trees.', { joy: 7 }),
  b('lamp', 'Street lamp', 60, 3, 'People like to see where they are going.', { joy: 1 }),
  b('turret', 'Turret', 1800, 14, 'For visitors who do not knock.', { power: -2, guard: 1 }),
  b('works', 'Workshop', 2600, 20, 'Makes machine parts out of whatever the mine sends up.', { power: -6, jobs: 3, need: 8 }),
  b('reactor', 'Reactor', 3200, 22, 'Thirty units of power, day and night. It hums in B flat.', { power: 30, jobs: 1, need: 12 }),
  b('lab', 'Laboratory', 4200, 24, 'Turns what is strange about this world into something with a label.', { power: -5, jobs: 3, need: 16 }),
  b('statue', 'Statue of you', 2000, 16, 'Nobody asked for it. Everybody meets there.', { joy: 5, need: 20 }),
];
export const BUILD = Object.fromEntries(BUILDS.map((d) => [d.id, d])) as Record<BuildKind, BuildDef>;
/** What there is to choose from: the charter house comes with the land. */
export const PALETTE = BUILDS.filter((d) => d.id !== 'post');
export const CLAIM = 1500, REACH = 170, MOST = 90;

export interface Built {
  k: BuildKind;
  /** Metres from the charter house, and which way the door faces. */
  x: number; z: number; r: number;
  /** Clock time it is finished. */
  done: number;
  /** Shot up, and no use to anybody until somebody pays for it. */
  hurt?: boolean;
  /** In cities: what sort of shop, and what it says over the door. */
  v?: string; sign?: string;
}
export interface Note { t: number; text: string }
export interface Colony {
  id: string; name: string;
  star: string; system: string; planet: number; world: string;
  /** Unit direction of the charter house, planet axes, and the turn of the grid about it. */
  dir: [number, number, number]; h: number; turn: number;
  /** What this ground gives, and how much sun it gets. */
  yields: { mine: string; lab: string; sun: number };
  founded: number; clock: number; seed: number;
  built: Built[];
  /** Everybody who lives here, in the order they came. */
  folk: number[];
  mood: number; food: number;
  stock: Record<string, number>;
  /** Fractions of goods still being made. */
  part: Record<string, number>;
  till: number;
  /** Whether the freighter may buy what is in the warehouse. */
  sell: boolean;
  arrive: number; freight: number;
  /** Next time somebody unpleasant takes an interest. */
  raid: number;
  /** Something people have asked for. */
  wish: { k: BuildKind; who: number; since: number; n: number } | null;
  log: Note[]; best: number;
}
export type Happening = { kind: 'arrive' | 'leave' | 'freight' | 'grew' | 'wish' | 'granted' | 'hungry'; n: number; text: string; c: Colony };

export const TIERS = [[0, 'Claim'], [1, 'Camp'], [6, 'Outpost'], [14, 'Village'], [28, 'Town'], [50, 'Settled world']] as const;
export const tierOf = (n: number) => { let i = 0; while (i + 1 < TIERS.length && n >= TIERS[i + 1]![0]) i++; return i; };
export const tierName = (n: number) => TIERS[tierOf(n)]![1];

/** What lies under a kind of world, what a laboratory makes of it, and how bright its days are. `lum` is the star's light against the Sun's. */
export function yieldsOf(p: PlanetDef, lum: number): Colony['yields'] {
  const cold = p.type === 'ice' || p.tempK < 210, mine = p.type === 'ice' ? 'ice' : p.type === 'barren' && cold ? 'he3' : p.type === 'exotic' ? 'glass' : p.type === 'ocean' ? 'ice' : 'ore';
  const lab = p.type === 'exotic' ? 'glass' : p.flora ? 'meds' : 'optics';
  return { mine, lab, sun: clamp(Math.sqrt(lum) / Math.max(0.2, p.orbitAu), 0.35, 1.6) };
}
/** Why nobody could live on this sort of world, or null. */
export function unfit(p: PlanetDef): string | null {
  if (p.type === 'gas' || p.type === 'icegiant') return 'This planet has no solid ground to build on';
  if (p.type === 'city') return 'All the land on this planet is already owned';
  if (p.type === 'molten') return 'The ground here is molten. Nothing can be built on it';
  return null;
}
export const nameFor = (seed: number) => {
  const r = new Rng(hash32(seed, 0xc01)), n = properName(r);
  return r.pick([`Port ${n}`, `${n} Landing`, `New ${n}`, `${n}’s Rest`, `${n} Hollow`, `Far ${n}`]);
};

export function found(o: { id: string; star: string; system: string; planet: PlanetDef; lum: number; dir: [number, number, number]; h: number; turn: number; clock: number; seed: number }): Colony {
  return {
    id: o.id, name: nameFor(o.seed), star: o.star, system: o.system, planet: o.planet.id, world: o.planet.name, dir: o.dir, h: o.h, turn: o.turn, yields: yieldsOf(o.planet, o.lum),
    founded: o.clock, clock: o.clock, seed: o.seed, built: [{ k: 'post', x: 0, z: 0, r: 0, done: o.clock }], folk: [], mood: 55, food: 24, stock: {}, part: {}, till: 0, sell: true,
    arrive: o.clock + 60, freight: o.clock + 480, raid: o.clock + 1500, wish: null, log: [{ t: o.clock, text: 'You put a flag in the ground. It fell over. You put it in again.' }], best: 0,
  };
}

/** Everything about a colony that follows from what stands in it and who lives there. */
export interface Tally {
  beds: number; jobs: number; store: number; stocked: number; guard: number;
  made: number; used: number; /** 0 to 1: how much of what is needed there is. */ power: number;
  feeds: number; joy: number; pads: number;
  /** Share of the jobs at each kind of place that somebody is doing. */
  staff: Partial<Record<BuildKind, number>>;
}
const WORK: readonly BuildKind[] = ['farm', 'reactor', 'mine', 'canteen', 'market', 'works', 'lab'];
const works = (q: Built, clock: number) => !q.hurt && q.done <= clock;

export function tally(c: Colony, clock = c.clock): Tally {
  const t: Tally = { beds: 0, jobs: 0, store: 0, stocked: 0, guard: 0, made: 0, used: 0, power: 1, feeds: 0, joy: 0, pads: 0, staff: {} }, count = {} as Partial<Record<BuildKind, number>>;
  for (const q of c.built) if (works(q, clock)) count[q.k] = (count[q.k] ?? 0) + 1;
  let hands = c.folk.length;
  for (const k of WORK) {
    const jobs = (count[k] ?? 0) * BUILD[k].jobs, n = Math.min(jobs, hands);
    hands -= n;
    t.jobs += jobs;
    if (jobs) t.staff[k] = n / jobs;
  }
  for (const k in count) {
    const d = BUILD[k as BuildKind], n = count[d.id]!, on = d.jobs ? t.staff[d.id]! : 1;
    t.beds += d.beds * n;
    t.store += d.store * n;
    t.guard += d.guard * n;
    if (d.power > 0) t.made += d.power * n * (d.id === 'solar' ? c.yields.sun : on);
    else t.used -= d.power * n;
    // A second canteen is nice. A ninth is not news.
    if (d.id === 'lamp') t.joy += Math.min(n, 8);
    else t.joy += d.joy * on * (1 - Math.pow(0.45, n)) / 0.55;
  }
  t.pads = count.pad ?? 0;
  t.power = t.used > 0 ? Math.min(1, t.made / t.used) : 1;
  t.feeds = BUILD.post.food * (count.post ?? 0) + BUILD.farm.food * (count.farm ?? 0) * (t.staff.farm ?? 0) * t.power;
  for (const g in c.stock) t.stocked += c.stock[g]!;
  return t;
}

export interface Need { k: BuildKind; text: string; /** 0 to 1. */ much: number }
/** What is missing, worst first. */
export function needs(c: Colony, t = tally(c)): Need[] {
  const n = c.folk.length, out: Need[] = [];
  const say = (k: BuildKind, much: number, text: string) => { if (much > 0) out.push({ k, much: Math.min(1, much), text }); };
  if (!t.pads) say('pad', 1, 'Settlers cannot land. Build a landing pad');
  if (t.power < 0.995) say('solar', 0.5 + (1 - t.power), `Not enough power: ${Math.round(t.made)} made, ${t.used} needed`);
  if (n && t.feeds < n) say('farm', c.food < 6 ? 0.95 : 0.55, `Not enough food: grown for ${Math.floor(t.feeds)}, needed for ${n}`);
  if (t.beds <= n) say('home', n > t.beds ? 0.8 : 0.5, n > t.beds ? `Not enough beds: ${n - t.beds} more needed` : 'All beds are taken, so nobody new can move in');
  if (n >= 8 && t.guard < Math.floor(n / 12) + 1) say('turret', 0.4, 'Raiders may attack. Build more turrets');
  if (n >= 4 && t.joy < 8 + n * 0.5) say(c.built.some((q) => q.k === 'canteen') ? 'garden' : 'canteen', 0.35, 'People are bored and want somewhere to go');
  if (n > t.jobs + 2) say('mine', 0.3, `${n - t.jobs} settlers have no job`);
  if (t.stocked >= t.store) say('store', 0.32, 'The warehouse is full, so work has stopped');
  return out.sort((p, q) => q.much - p.much);
}
/** Where the mood is heading. */
export function outlook(c: Colony, t = tally(c)): number {
  const n = c.folk.length;
  return clamp(48 + Math.min(42, t.joy) - (c.food <= 0 ? 45 : 0) - (1 - t.power) * 30 - (n > t.beds ? 8 + 25 * (n / Math.max(1, t.beds) - 1) : 0) - (n >= 8 && !t.guard ? 6 : 0) - Math.min(20, n * 0.35), 0, 100);
}
export const moodName = (m: number) => (m < 22 ? 'Ready to leave' : m < 38 ? 'Unhappy' : m < 55 ? 'Getting by' : m < 72 ? 'Content' : m < 88 ? 'Happy' : 'Very happy');

export function note(c: Colony, text: string) { c.log = [{ t: c.clock, text }, ...c.log].slice(0, 14); }
const TICK = 15;
/** Lets time pass, whether or not anybody is there to watch. */
export function advance(c: Colony, clock: number, tell: (h: Happening) => void = () => {}) {
  while (c.clock + TICK <= clock) {
    c.clock += TICK;
    tick(c, new Rng(hash32(c.seed, Math.round((c.clock - c.founded) / TICK))), tell);
  }
}
function tick(c: Colony, rng: Rng, tell: (h: Happening) => void) {
  const t = tally(c), n = c.folk.length, min = TICK / 60, say = (kind: Happening['kind'], k: number, text: string) => { note(c, text); tell({ kind, n: k, text, c }); };
  let room = t.store - t.stocked;
  const make = (good: string, much: number) => {
    const have = (c.part[good] ?? 0) + much, whole = Math.min(Math.floor(have), Math.max(0, room));
    c.part[good] = Math.min(have - whole, 1);
    if (!whole) return;
    c.stock[good] = (c.stock[good] ?? 0) + whole;
    room -= whole;
  };
  // Dinner first.
  const had = c.food, larder = 24 + t.feeds * 3;
  c.food += (t.feeds - n) * min;
  if (c.food > larder) { make('grain', (c.food - larder) / 5); c.food = larder; }
  if (c.food <= 0) { c.food = 0; if (had > 0) say('hungry', n, 'The colony has run out of food'); }
  const at = (k: BuildKind) => c.built.reduce((s, q) => s + (q.k === k && works(q, c.clock) ? 1 : 0), 0) * BUILD[k].jobs * (t.staff[k] ?? 0) * t.power * (0.6 + c.mood / 150) * min;
  make(c.yields.mine, at('mine') * 0.5);
  // The workshop melts down whatever the mine has.
  const want = at('works') * 0.5, fed = Math.min(want, c.stock[c.yields.mine] ?? 0);
  if (fed > 0) {
    c.part.melt = (c.part.melt ?? 0) + fed;
    const eaten = Math.floor(c.part.melt);
    c.part.melt -= eaten;
    c.stock[c.yields.mine]! -= eaten;
    room += eaten;
    make('parts', fed * 0.5);
  }
  make(c.yields.lab, at('lab') * 0.13);
  c.till += n * (1.2 + c.mood * 0.035 + (t.staff.market ? 1.8 : 0)) * min;
  c.mood += (outlook(c, t) - c.mood) * (1 - Math.exp(-TICK / 200));

  // Who comes, who goes.
  if (c.clock >= c.arrive) {
    const free = t.beds - n, keen = c.mood >= 40 && (c.food > 0 || t.feeds > n);
    c.arrive = c.clock + 95 * (1.7 - c.mood / 100) * rng.range(0.8, 1.25);
    if (t.pads && free > 0 && keen) {
      const k = Math.min(free, rng.int(1, 2 + Math.floor(c.mood / 34) + Math.floor(n / 14)));
      const tier = tierOf(c.best);
      for (let i = 0; i < k; i++) c.folk.push(rng.seed());
      say('arrive', k, k === 1 ? `${who(c.folk.at(-1)!).name} has moved in` : `${who(c.folk.at(-1)!).name} and ${k - 1} more have moved in`);
      c.best = Math.max(c.best, c.folk.length);
      if (tierOf(c.best) > tier) say('grew', c.best, `${c.name} is ${/^[AEIOU]/.test(tierName(c.best)) ? 'an' : 'a'} ${tierName(c.best).toLowerCase()} now`);
    } else if (n && c.mood < 27) {
      const gone = c.folk.splice(rng.int(0, n - 1), 1)[0]!;
      if (c.wish?.who === gone) c.wish = null;
      say('leave', 1, `${who(gone).name} has packed up and gone`);
    }
  }
  if (c.clock >= c.freight) {
    c.freight = c.clock + 480;
    if (t.pads && c.sell) {
      let sold = 0, paid = 0;
      for (const g in c.stock) { const k = Math.min(c.stock[g]!, 40); if (k <= 0) continue; c.stock[g]! -= k; sold += k; paid += k * GOOD[g]!.base * 0.7; }
      c.till += paid;
      if (sold) say('freight', sold, `A freighter bought ${sold} units for ${Math.round(paid).toLocaleString('en-US')} cr`);
    }
  }
  if (!c.wish && n >= 3 && rng.chance(0.02)) {
    const has = (k: BuildKind) => c.built.filter((q) => q.k === k).length, idea = needs(c, t).find((q) => q.k !== 'pad')?.k ?? rng.pick((['garden', 'lamp', 'canteen', 'home', 'market', 'statue'] as const).filter((k) => BUILD[k].need <= n));
    c.wish = { k: idea, who: rng.pick(c.folk), since: c.clock, n: has(idea) };
    say('wish', 1, `${who(c.wish.who).name} would like ${aThe(idea)}`);
  }
  if (c.wish) {
    const w = c.wish;
    if (c.built.filter((q) => q.k === w.k && works(q, c.clock)).length > w.n) {
      c.wish = null;
      c.mood = Math.min(100, c.mood + 12);
      const gift = Math.round(BUILD[w.k].cost * 0.25 / 10) * 10;
      c.till += gift;
      say('granted', gift, `${who(w.who).name} got ${aThe(w.k)} and passed a hat round: ${gift} cr`);
    } else if (c.clock - w.since > 1500) c.wish = null;
  }
}
export const aThe = (k: BuildKind) => { const n = BUILD[k].name.toLowerCase(); return k === 'statue' ? 'a statue of you' : `${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`; };

// ---- People

export interface Settler { seed: number; name: string; child: boolean; was: string }
const WAS = ['a lighthouse keeper', 'a tax inspector', 'a cellist', 'a freighter cook', 'a plumber on a wheel station', 'a professor of moss', 'somebody’s understudy', 'a lift engineer', 'a judge of cakes', 'a customs officer', 'a cartographer', 'an usher', 'a beekeeper', 'a diver', 'a piano tuner', 'a bailiff'];
export function who(seed: number): Settler {
  const r = new Rng(hash32(seed, 0x5e77));
  return { seed, name: `${properName(r)} ${properName(r)}`, child: r.chance(0.14), was: r.pick(WAS) };
}
const JOB: Partial<Record<BuildKind, string>> = { farm: 'grower', reactor: 'reactor minder', mine: 'miner', canteen: 'cook', market: 'porter', works: 'machinist', lab: 'researcher' };
/** What somebody does all day. Jobs go in the order people came, children excepted from the title but not the count. */
export function jobOf(c: Colony, seed: number): { title: string; at: BuildKind | null } {
  let i = c.folk.indexOf(seed);
  if (i < 0) return { title: 'visitor', at: null };
  if (who(seed).child) return { title: 'child', at: null };
  for (const k of WORK) {
    const n = c.built.reduce((s, q) => s + (q.k === k && works(q, c.clock) ? 1 : 0), 0) * BUILD[k].jobs;
    if (i < n) return { title: JOB[k]!, at: k };
    i -= n;
  }
  return { title: 'settler', at: null };
}
const DAY: Partial<Record<BuildKind, readonly string[]>> = {
  farm: ['The beans are up. I told them about you.', 'Nobody warns you how loud a greenhouse is at night. It is the marrows.'], mine: ['We found a very good rock today. It is in the canteen. Ask to see it.', 'Down is easy. It is the up that wants paying for.'],
  works: ['If it moves and should not, tape. If it should and does not, me.', 'Every part has a number. I also give them names.'], lab: ['I cannot tell you what it does yet. I can tell you it is sticky.', 'We have published. Nobody has read it. It is out there, though.'],
  canteen: ['It is soup. It has always been soup. People ask as if it might change.', 'You do not eat, do you? You could sit, though. People like it when you sit.'], reactor: ['The needle is in the green. The needle has a favourite spot in the green.'],
  market: ['Someone bought a kettle yesterday. We are practically a capital.'],
};
const IDLE = ['I could see the stars at home as well. There were fewer of them, and more people in front.', 'We picked this place off a chart. It looked like a nice name.', 'First night here I could not sleep for the quiet. Now I snore, they tell me.', 'My sister said it would never last. I send her a picture of the lamp every week.', 'You built this? With those hands? They are very clean hands.'];
const CHILD = ['I found a bone. It might be a stick.', 'Are you a robot or are you just shiny?', 'I am going to be mayor. Do not tell the mayor. There is no mayor.', 'When I am big I am going to live on THAT one.'];
/** What a settler has to say, which is mostly about whatever is wrong. */
export function speak(c: Colony, seed: number, times: number): { name: string; line: string } {
  const s = who(seed), j = jobOf(c, seed), r = new Rng(hash32(seed, times, 9)), name = `${s.name}, ${j.title}`, need = needs(c)[0];
  if (c.wish?.who === seed) return { name, line: `I put a note under your door. It would be good to have ${aThe(c.wish.k)} here. No rush. A little rush.` };
  if (s.child) return { name, line: r.pick(CHILD) };
  if (c.food <= 0) return { name, line: 'I had a biscuit on Tuesday. I am not blaming anybody. I am looking at somebody, though.' };
  if (need && need.much > 0.45 && times % 2 === 0) return { name, line: ({ solar: 'The lights went again last night. We told stories. We are out of stories.', farm: 'There are more of us than there are dinners. Another greenhouse would settle it.', home: 'I share a room with four people and one of them is a cellist. Another habitat, please.', pad: 'Nobody can land. My mother is in orbit. She has been in orbit for a week.' } as Partial<Record<BuildKind, string>>)[need.k] ?? `${need.text}. Just so you know.` };
  if (c.mood < 35) return { name, line: r.pick(['I have not unpacked. I am just saying.', 'There is a ship on Thursday. I have looked it up.']) };
  if (r.chance(0.3)) return { name, line: `Before this I was ${s.was}. I do not miss it as much as I tell people.` };
  return { name, line: r.pick([...(DAY[j.at ?? 'post'] ?? IDLE), ...IDLE, ...(c.mood > 75 ? ['I wrote home and told them all to come. I hope you have beds.', 'Somebody was singing on the way to work. It was me. I am as surprised as you are.'] : [])]) };
}

// ---- Trouble

/** How many ships come, from how much there is to take. */
export const raidSize = (c: Colony) => clamp(1 + Math.floor(c.folk.length / 12), 1, 4);
export const raidReady = (c: Colony) => c.folk.length >= 8;
/** How it goes when nobody comes to help. True if the guns were enough. */
export const heldAlone = (c: Colony, t = tally(c)) => t.guard * t.power >= raidSize(c) * 0.75;
export function afterRaid(c: Colony, held: boolean, wrecked: number, clock: number): string {
  const rng = new Rng(hash32(c.seed, Math.round(clock), 0x4a1d));
  c.raid = clock + rng.range(1500, 2700);
  if (held) { c.mood = Math.min(100, c.mood + 6); note(c, 'Raiders came. They will not be recommending it'); return 'Your turrets drove them off.'; }
  let took = 0;
  for (const g in c.stock) { const n = Math.ceil(c.stock[g]! * 0.4); c.stock[g]! -= n; took += n; }
  const cash = Math.round(c.till * 0.3);
  c.till -= cash;
  const fair = c.built.filter((q) => q.k !== 'post' && q.k !== 'lamp' && !q.hurt);
  for (let i = 0; i < wrecked && fair.length; i++) fair.splice(rng.int(0, fair.length - 1), 1)[0]!.hurt = true;
  c.mood = Math.max(0, c.mood - 18);
  const text = `Raiders took ${took ? `${took} units and ` : ''}${cash.toLocaleString('en-US')} cr`;
  note(c, text);
  return `${text}.`;
}
export const repairCost = (q: Built) => Math.max(20, Math.round(BUILD[q.k].cost * 0.2 / 10) * 10);
