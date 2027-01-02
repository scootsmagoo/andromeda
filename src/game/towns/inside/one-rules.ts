import { Rng, hash32 } from '../../../core/rng';
import type { Suit, SuitId } from '../../../universe/bench';
import { SUIT } from '../../../universe/bench';
import { ITEM } from '../../../universe/items';

/** The sums behind what there is to do inside public buildings, with nobody in them: so that they can be tried out without a building. */

// ---- Forge
/** Seconds from an empty mould to one running over, and between which fractions of that it is full and not too full. */
export const POUR = { secs: 3.2, lo: 0.84, hi: 0.95 } as const;
/** Heat left in a casting so many seconds after it was poured, 1 to 0; and between which it wants quenching: cherry red. */
export const heatAt = (t: number) => Math.exp(-t / 9);
export const QUENCH = { lo: 0.36, hi: 0.52 } as const;
export type Grade = 'fine' | 'sound' | 'poor';
export function gradeOf(fill: number, heat: number): Grade { const a = fill >= POUR.lo && fill <= POUR.hi, b = heat >= QUENCH.lo && heat <= QUENCH.hi; return a && b ? 'fine' : (a || b) && fill > 0.6 && fill < 1 ? 'sound' : 'poor'; }
/** Parts of the suit that can still be bettered here, at most four, in an order that is the building's own. */
export function castable(s: Suit, seed: number): SuitId[] { const r = new Rng(hash32(seed, 0xca57)), l = SUIT.filter((p) => p.id !== 'depth' && (s[p.id] ?? 0) < p.levels.length).map((p) => p.id); for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j]!, l[i]!]; } return l.slice(0, 4); }
/** The drop hammer: when each blow lands, seconds after the start. It gets quicker. */
export const BLOWS: readonly number[] = Array.from({ length: 12 }, (_, i) => 2.4 + i * 1.5 - i * i * 0.032);
export const BLOW_SLACK = 0.24;
/** Which blow a turn of the bar at `t` was in time for, or -1. The bar wants turning just after the hammer has left it. */
export const blowFor = (t: number) => BLOWS.findIndex((b) => t > b - 0.02 && t < b + BLOW_SLACK * 2);
export const shiftPay = (good: number, before: number) => Math.round((good * 11 + (good === BLOWS.length ? 60 : 0)) * [1, 0.8, 0.6, 0.4][Math.min(3, before)]!);

// ---- Bazaar
/** Somebody else at the sale: how far they will go for a lot, in shares of what it is worth, and how soon they put a hand up. */
export interface Rival { name: string; keen: number; quick: number }
export interface Sale { price: number; by: number; /** Seconds since the last bid. */ wait: number; calls: number; over: boolean }
export const STEP = (price: number) => (price < 100 ? 10 : price < 300 ? 25 : price < 800 ? 50 : 100);
export const freshSale = (worth: number, r: Rng): Sale => ({ price: Math.max(20, Math.round((worth * r.range(0.3, 0.42)) / 10) * 10), by: -1, wait: 0, calls: 0, over: false });
/** Seconds of quiet before each call: once, twice, sold. */
export const CALL = 2.3;
/** One step of a sale. Returns who has just bid (a rival's number), 'call' when the hammer comes a step nearer, 'sold' when it falls. `me` is -2. */
export function sell(s: Sale, dt: number, worth: number, rivals: readonly Rival[], r: Rng): number | 'call' | 'sold' | null {
  if (s.over) return null; s.wait += dt;
  // Whoever still thinks it cheap, the keenest first, and not against themselves.
  const next = s.by === -1 ? s.price : s.price + STEP(s.price), up = rivals.map((q, i) => [q, i] as const).filter(([q, i]) => i !== s.by && next <= worth * q.keen && s.wait > q.quick);
  if (up.length && r.next() < dt * 1.6) { const [, i] = up[r.int(0, up.length - 1)]!; s.price = next; s.by = i; s.wait = 0; s.calls = 0; return i; }
  if (s.wait > CALL * (s.calls + 1)) { s.calls++; if (s.calls >= 3) { s.over = true; return 'sold'; } return 'call'; }
  return null;
}
export function bid(s: Sale): boolean { if (s.over || s.by === -2) return false; if (s.by !== -1) s.price += STEP(s.price); s.by = -2; s.wait = 0; s.calls = 0; return true; }
export interface Lot { name: string; patter: string; items: { id: string; n: number }[]; /** What it would fetch over a counter; what the auctioneer thinks; and the two ends of the estimate. */ worth: number; guess: number; lo: number; hi: number }
const TRUNKS: readonly [string, string, readonly (readonly [string, number])[]][] = [
  ['A surveyor’s field chest', 'The surveyor will not be needing it, being indoors now.', [['chart', 2], ['log', 3], ['patch', 2], ['shard', 2]]], ['Contents of a workshop', 'Sold as found. It was found under a lathe.', [['coil', 2], ['circuit', 3], ['wiring', 4], ['powercell', 2]]],
  ['A collector’s cabinet', 'The collector’s family have asked me not to say how relieved they are.', [['idol', 1], ['shard', 3], ['pearl', 2], ['egg', 2]]], ['One crate, unopened', 'Nobody has opened it. That is either lazy or wise.', [['titanium', 6], ['scrapmetal', 5], ['cobalt', 3], ['voidglass', 1]]],
  ['A diver’s bag', 'Still slightly damp. The diver is well and has taken up gardening.', [['pearl', 4], ['sponge', 4], ['seagrape', 5], ['lumen', 1]]], ['Stores from a lost expedition', 'The expedition has since been found. It does not want them back.', [['charge', 3], ['patch', 3], ['fuelcan', 3], ['bomb', 2]]],
  ['A box of stones', 'I said stones. I did not say what kind.', [['gold', 2], ['silicate', 8], ['copper', 5], ['uranium', 3]]], ['A herder’s tack room', 'The animal is not included. We looked everywhere.', [['saddle', 1], ['panniers', 1], ['beastlamp', 1], ['blanket', 2]]],
  ['Something from a temple sale', 'They were rebuilding. One is always rebuilding.', [['mask', 1], ['resin', 3], ['berry', 3], ['shard', 2]]], ['An engineer’s spare parts', 'Every one of them was going to come in useful.', [['powercell', 4], ['titanium', 5], ['coil', 1], ['wiring', 5]]],
];
/** The lots of one sale. What the auctioneer makes of them is an honest guess, and some of the guesses are a long way out. */
export function catalogue(seed: number, n: number): Lot[] {
  const r = new Rng(hash32(seed, 0xca7)), l = [...TRUNKS], out: Lot[] = []; for (let i = 0; i < n; i++) {
    const [name, patter, what] = l.splice(r.int(0, l.length - 1), 1)![0]!, all = [...what]; while (all.length > 2 && r.chance(0.55)) all.splice(r.int(0, all.length - 1), 1);
    const items = all.map(([id, k]) => ({ id, n: r.int(1, k) })), worth = items.reduce((a, q) => a + ITEM[q.id]!.worth * q.n, 0), guess = worth * r.range(0.6, 1.55), t = (v: number) => Math.max(10, Math.round(v / 10) * 10); out.push({ name, patter, items, worth, guess, lo: t(guess * 0.75), hi: t(guess * 1.3) });
  } return out;
}
/** Three things on a cloth. The old one is right in all three ways, the others in one or two of them, and there is no telling without looking at each. */
export interface Curio { text: string; short: string; tells: readonly [boolean, boolean, boolean]; seen: boolean }
export function curios(seed: number): { list: Curio[]; real: number } {
  const r = new Rng(hash32(seed, 0xc0c)), real = r.int(0, 2), W = [['It is worn smooth at the waist, where a hand would go round it, and nowhere else.', 'One shoulder is polished by some thumb or other. The rest is still rough.'], ['It is worn all over, very evenly, right into the corners.', 'The whole surface has the same soft shine, underneath as well.']], M = [['The marks round the foot are cut, some deep and some hardly there.', 'There is a line of signs down the back. The cutter was getting tired by the last one.'], ['The marks round the foot are crisp and all exactly as deep as each other.', 'There is a line of signs down the back, neat as print.']], F = [['An old crack has been closed with a different metal.', 'One foot has been broken off and put back, a long time ago, by somebody careful.'], ['There is not a chip or a mend on it anywhere.', 'It is quite whole. It has never been dropped.']];
  const fakes: [boolean, boolean, boolean][] = [[true, false, false], [false, true, false], [false, false, true], [true, true, false], [true, false, true], [false, true, true]]; const list = Array.from({ length: 3 }, (_, i): Curio => { const t: [boolean, boolean, boolean] = i === real ? [true, true, true] : fakes.splice(r.int(0, fakes.length - 1), 1)[0]!, say = (l: string[][], ok: boolean) => r.pick(l[ok ? 0 : 1]!); return { tells: t, seen: false, text: `${say(W, t[0])} ${say(M, t[1])} ${say(F, t[2])}`, short: [t[0] ? 'Worn in one place' : 'Worn all over', t[1] ? 'cut marks' : 'even marks', t[2] ? 'mended' : 'never mended'].join(', ') }; }); return { list, real };
}

// ---- Harbour
export interface Runner { name: string; /** What a credit on it brings. */ pays: number; /** Metres a second on the board, more or less. */ pace: number; luck: number }
/** Four ships on their way in. What they pay is what the clerk thinks of them, which is not always so. */
export function field(seed: number): Runner[] { const r = new Rng(hash32(seed, 0x5a11)), A = ['Patient', 'Second', 'Honest', 'Lucky', 'Northern', 'Quiet', 'Copper', 'Late', 'Morning', 'Salt'], B = ['Heron', 'Lantern', 'Argument', 'Daughter', 'Kettle', 'Promise', 'Widow', 'Cousin', 'Anchor', 'Magpie'], used = new Set<string>(); return Array.from({ length: 4 }, (_, i) => { let n = ''; do n = `${r.pick(A)} ${r.pick(B)}`; while (used.has(n)); used.add(n); const pace = 1 - i * 0.035 + r.range(-0.012, 0.012); return { name: n, pace, pays: [1.6, 3.5, 6.5, 11][i]!, luck: 0.05 + i * 0.012 }; }).sort((a, b) => hash32(seed, a.name.length) - hash32(seed, b.name.length)); }
/** How far along each is after `t` of the `secs` it takes the quickest, 0 to 1 and a bit. Goes in fits, and always forward. */
export const RACE = 22;
export function place(q: Runner, i: number, seed: number, t: number): number { let x = 0; const n = 8, u = Math.max(0, t / RACE) * n; for (let k = 0; k < Math.min(n + 3, Math.ceil(u)); k++) { const w = q.pace + (new Rng(hash32(seed, i, k, 0x7ace)).next() - 0.5) * q.luck * 9; x += Math.max(0.25, w) * Math.min(1, u - k); } return x / n; }
/** Who is over the line first. */
export function winner(f: readonly Runner[], seed: number): number { for (let t = RACE * 0.6; t < RACE * 2; t += 0.05) { let best = -1, bx = 1; f.forEach((q, i) => { const x = place(q, i, seed, t); if (x >= bx) { bx = x; best = i; } }); if (best >= 0) return best; } return 0; }

// ---- Breakers
export interface Seam { /** Seconds to cut. */ secs: number; item: string; n: number; /** Gas behind it. */ gas: boolean }
export const HULKS = [
  { id: 'lighter', name: 'A harbour lighter', note: 'Six seams, a minute and a quarter, and nothing in the pipes', secs: 75, seams: 6, gas: 0, rich: 0 },
  { id: 'courier', name: 'A mail courier', note: 'Eight seams, seventy seconds, one line still full of gas', secs: 70, seams: 8, gas: 1, rich: 1 },
  { id: 'gunship', name: 'A gunship', note: 'Nine seams, a minute, and two lines full of gas. Good parts', secs: 62, seams: 9, gas: 2, rich: 2 },
] as const;
export function seams(hulk: (typeof HULKS)[number], seed: number): Seam[] {
  const r = new Rng(hash32(seed, 0x5ea)), T = [[['scrapmetal', 3], ['wiring', 2], ['circuit', 1]], [['wiring', 3], ['circuit', 2], ['powercell', 1], ['titanium', 1]], [['circuit', 3], ['powercell', 2], ['titanium', 3], ['coil', 1]]][hulk.rich]! as [string, number][];
  const bad = new Set<number>(); while (bad.size < hulk.gas) bad.add(r.int(1, hulk.seams - 1)); return Array.from({ length: hulk.seams }, (_, i) => { const [item, n] = r.pick(T); return { secs: r.range(1.5, 2.6), item, n: r.int(1, n), gas: bad.has(i) }; });
}
/** What comes down the belt: so many lumps, so many of them worth having, never three good ones running. */
export const BELTRUN = { n: 18, good: 7 } as const;
export function beltList(seed: number): boolean[] { const r = new Rng(hash32(seed, 0xbe17)); for (;;) { const l = Array.from({ length: BELTRUN.n }, (_, i) => i < BELTRUN.good); for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j]!, l[i]!]; } if (!l.some((q, i) => q && l[i + 1] && l[i + 2])) return l; } }
export const beltPay = (good: number, bad: number, before: number) => Math.max(0, Math.round((good * 16 - bad * 12) * [1, 0.8, 0.6, 0.4][Math.min(3, before)]!));

// ---- Court
/** What can be said for oneself. `good` are crimes it suits, `bad` crimes it is an insult to; for anything else it does nothing. */
export interface Plea { label: string; good: readonly string[]; bad: readonly string[] }
const PETTY = ['fare', 'trespass', 'reckless'], GRAVE = ['murder', 'officer'];
/** Three questions, in the order the clerk asks them, and three things to say to each. */
export const PLEAS: readonly { ask: string; say: readonly Plea[] }[] = [
  { ask: 'What do you say to it?', say: [{ label: 'I did it', good: [...PETTY, 'insult', 'weapon', 'theft', 'vehicle', 'assault', 'wreckage', 'murder', 'officer'], bad: [] }, { label: 'It was somebody who looks like me', good: [], bad: ['theft', 'vehicle', 'assault', 'wreckage', ...GRAVE] }, { label: 'There was an emergency', good: ['reckless', 'trespass', 'vehicle', 'weapon'], bad: ['theft', 'murder'] }] },
  { ask: 'Why?', say: [{ label: 'I did not know the rule', good: ['fare', 'trespass', 'weapon'], bad: ['theft', 'assault', ...GRAVE] }, { label: 'I will pay for what was broken or taken', good: ['theft', 'vehicle', 'wreckage', 'reckless'], bad: ['murder'] }, { label: 'They came at me first', good: ['assault', 'murder'], bad: ['officer', 'fare', 'theft'] }] },
  { ask: 'And what will be different tomorrow?', say: [{ label: 'I have apologised to the people it happened to', good: ['insult', 'assault', 'wreckage', 'vehicle', 'weapon', ...GRAVE], bad: ['fare'] }, { label: 'I have bought a ticket', good: ['fare'], bad: ['assault', 'theft', ...GRAVE] }, { label: 'I am an android. I am not sure this applies to me', good: [], bad: [...PETTY, 'weapon', 'theft', 'vehicle', 'assault', 'wreckage', ...GRAVE] }] },
];
/** What the thing said does for the worst of what somebody is charged with: 1, 0 or -1. Only the worst counts, because it is the one the clerk is looking at. */
export const pleaded = (p: Plea, worst: string) => (p.bad.includes(worst) ? -1 : p.good.includes(worst) ? 1 : 0);
/** Share of a fine that is left after so many good and bad arguments, out of three. */
export const lessened = (good: number, bad: number) => Math.min(1.1, Math.max(0.25, 1 - 0.25 * good + 0.1 * bad));
/** What the House is asked to decide: a title, two speeches each way, and what the usher says afterwards of how it has turned out. */
export interface Bill { name: string; pro: readonly [string, string]; con: readonly [string, string]; passed: string; fell: string }
export const BILLS: readonly Bill[] = [
  { name: 'The Fences Act', pro: ['A fence belongs to whoever painted it last. It is simple, it is fair, and it can be checked with a thumb.', 'My constituents have painted eleven kilometres of fence. They deserve to know what they have bought.'], con: ['Then whoever owns the most paint owns the town. I have met him. He is not ready.', 'A neighbour is a person one shares a fence with. Take away the sharing and one has only got a fence.'], passed: 'The shops have run out of paint.', fell: 'Nobody has painted a fence since. They are waiting to see.' },
  { name: 'The Bell Bill', pro: ['The bells should ring once an hour, and not whenever the ringer feels it is called for.', 'I was woken four times last night. The fourth was, I am told, for beauty.'], con: ['That ringer has rung for every birth in this town for forty years. I will not hand them a timetable.', 'If one wants to know the hour there are clocks. A bell is for knowing that somebody is awake.'], passed: 'The bells ring on the hour now. People keep looking up, a bit disappointed.', fell: 'The ringer rang for an hour when they heard. Nobody complained. One could not have been heard.' },
  { name: 'The Lost Property Act', pro: ['What nobody has asked for in ten years should be sold, and the money spent on the roof.', 'There are nine thousand umbrellas down there. They have begun to settle.'], con: ['Somebody came in last week for a coat they left in the year of the flood. It still fitted. I ask you to think about that.', 'The day we sell the umbrellas it will rain. I offer that as a legal argument.'], passed: 'They sold the umbrellas. The roof is dry. The people are not.', fell: 'The umbrellas are staying. The roof has been given one.' },
  { name: 'The Quiet Hour', pro: ['One hour in the day with no engines over the town. The children sleep, the glass stops humming, and we can hear ourselves think.', 'We tried it by accident last winter when the beacon failed. Four people wrote to thank us.'], con: ['A ship that waits an hour burns fuel for an hour, and we pay for that in bread.', 'And if it is a doctor on the ship? Do we ask them to be ill quietly?'], passed: 'It is very quiet at noon now. One hears a lot of people shouting that it is quiet.', fell: 'The engines are still going over. One of the pilots has started to wave.' },
  { name: 'The Statue Question', pro: ['The founder has stood in the square for two hundred years facing the wrong way. It is time to turn the old thing round.', 'Every visitor takes a picture of the back. We are becoming known for it.'], con: ['The founder was facing away on purpose. It is the only speech of theirs we have.', 'It weighs ninety tonnes. I ask the House to consider who will be holding the other end.'], passed: 'It has been turned round. It turns out the back was the better side.', fell: 'The founder is still looking away. People have started doing the same. It is a nice view.' },
  { name: 'The Open Doors Act', pro: ['Any house with a light on must let in anybody who knocks in a storm. That is not a new law. It is an old one we stopped writing down.', 'My grandfather came to this town in the rain. A door opened. I should like it to be more than luck.'], con: ['Kindness that is ordered is only obedience in a nice coat.', 'I would open my door. I will not have a constable stand in it and check.'], passed: 'There has not been a storm yet. People have been leaving a light on anyway.', fell: 'It did not pass, and there was a storm, and every door in my street was open. I do not know what that proves.' },
  { name: 'The Machine Vote', pro: ['Those who were built should vote as those who were born do. Half of them have been here longer than this building.', 'They clean this chamber every night. They have read every word we ever dropped on the floor.'], con: ['I do not say no. I say, ask them first. Nobody has asked them.', 'A thing should not be given in a hurry that ought to have been given long ago. Let us do it properly or be ashamed of it.'], passed: 'The first of them voted this week. It took eleven minutes, because it wanted to read everything.', fell: 'They have been asked now. It is a long answer. It is very polite. It is coming back next session.' },
  { name: 'The Bread Bill', pro: ['A loaf should cost the same at both ends of the town. The wind blows the smell to all of us alike.', 'I have walked it with a loaf under my arm. By the time I got home I could have paid for it twice.'], con: ['Then the baker at the far end shuts, and the price will be the same because there will not be any.', 'We tried this with fish. I do not wish to describe the summer that followed.'], passed: 'Bread is one price now. It is a slightly smaller loaf. Nobody has said so out loud.', fell: 'The price is as it was. The bakers are being very nice to everybody.' },
];
/** How the House votes without the player: always so near that one more would do it. */
export function division(seed: number, n: number): { yes: number; no: number } { const r = new Rng(hash32(seed, 0xd1f)), half = Math.floor(n / 2), t = r.int(-1, 1); return { yes: half + (t > 0 ? 1 : 0), no: half + (t < 0 ? 1 : 0) }; }

// ---- Observatory
/** A sky of `n` specks on a plate, and which one has moved on the second. Units: -1 to 1 both ways. */
export function plates(seed: number, n = 46): { stars: { x: number; y: number; r: number }[]; marks: number[]; moved: number; dx: number; dy: number } {
  const r = new Rng(hash32(seed, 0x91a7)), stars: { x: number; y: number; r: number }[] = []; for (let k = 0; stars.length < n && k < 4000; k++) { const x = r.range(-0.9, 0.9), y = r.range(-0.85, 0.85); if (x * x + y * y < 0.78 && stars.every((s) => (s.x - x) ** 2 + (s.y - y) ** 2 > 0.02)) stars.push({ x, y, r: r.range(0.5, 1) ** 2 }); }
  // Six of them have a number, well apart, so that there is something to answer.
  const marks: number[] = []; for (let i = 0; i < stars.length && marks.length < 6; i++) if (marks.every((m) => (stars[m]!.x - stars[i]!.x) ** 2 + (stars[m]!.y - stars[i]!.y) ** 2 > 0.16)) marks.push(i); const a = r.range(0, 6.28); return { stars, marks, moved: r.int(0, marks.length - 1), dx: Math.cos(a) * 0.045, dy: Math.sin(a) * 0.045 };
}
/** Where a telescope has to point: round (0 to 1) and up (0 to 1), and how near is near enough. */
export const SKYSLACK = 0.035;
export const bearingFor = (seed: number, n: number) => { const r = new Rng(hash32(seed, n, 0x7e1e)); return { a: r.range(0.12, 0.88), e: r.range(0.2, 0.85) }; };
