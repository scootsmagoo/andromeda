/**
 * What is played on The Level Strip, with nothing to draw: rules, chances and what things pay, so that what is written on the wall is what is so
 * and a test can say so too. Everything that is thrown, turned or spun is asked of a `Luck`: a number from 0 up to 1.
 * What comes back for each 100 staked, played well: the Mean 97, the Plumb Line dice 98.6, the Ring 97.3 on a level floor, the machines 92 to 95,
 * the polishers 92, the Lean 97 (85 at most if one keeps it level, which is the joke of it). Cards among people depend on the people.
 */
export type Luck = () => number;
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);
export const pick = (w: readonly number[], u: number): number => { let t = u * sum(w); for (let i = 0; i < w.length; i++) if ((t -= w[i]!) < 0) return i; return w.length - 1; };
const cents = (n: number) => Math.floor(n * 100 + 1e-6) / 100;

// ---- The Mean: two posts, and where the next card falls
export const RANKS = 13; export type Call = 'between' | 'outside' | 'on'; export const CALLS: readonly Call[] = ['between', 'outside', 'on'];
export const HOUSE_CUT = 0.03;
export const ways = (a: number, b: number, call: Call): number => { const lo = Math.min(a, b), hi = Math.max(a, b), on = lo === hi ? 1 : 2, mid = Math.max(0, hi - lo - 1); return call === 'on' ? on : call === 'between' ? mid : RANKS - on - mid; };
/** What the pot is multiplied by. The house takes its three in a hundred on the first card and nothing after, so nobody is punished for staying. */
export const meanPays = (a: number, b: number, call: Call, first: boolean): number => { const n = ways(a, b, call); return n ? cents(((first ? 1 - HOUSE_CUT : 1) * RANKS) / n) : 0; };
export const meanHit = (a: number, b: number, c: number): Call => (c === a || c === b ? 'on' : c > Math.min(a, b) && c < Math.max(a, b) ? 'between' : 'outside');
export const turn = (u: number) => 1 + Math.floor(u * RANKS);
export const cardName = (n: number) => (n === 1 ? 'Ace' : n === 11 ? 'Clerk' : n === 12 ? 'Duchess' : n === 13 ? 'Bailiff' : `${n}`);

// ---- Dice: older than the building
export type DiceBet = 'with' | 'against' | 'seven';
/** What a throw does. `point` 0 is the first throw. Win, lose, or go on with a point. `push`: the stake comes back. */
export function plumb(bet: DiceBet, point: number, n: number): { end: 'win' | 'lose' | 'push' | null; point: number } {
  if (bet === 'seven') return { end: n === 7 ? 'win' : 'lose', point: 0 };
  const w = (yes: boolean) => ({ end: (yes === (bet === 'with') ? 'win' : 'lose') as 'win' | 'lose', point: 0 });
  if (!point) return n === 7 || n === 11 ? w(true) : n === 2 || n === 3 ? w(false) : n === 12 ? (bet === 'with' ? w(false) : { end: 'push', point: 0 }) : { end: null, point: n };
  return n === point ? w(true) : n === 7 ? w(false) : { end: null, point };
}
export const DICE_PAYS: Record<DiceBet, number> = { with: 2, against: 2, seven: 5 };
export const DICE_BACK: Record<DiceBet, number> = { with: 98.6, against: 98.6, seven: 83.3 };

// ---- The Ring: thirty-seven pockets in a row round a wheel, in order, because he likes them in order
export const POCKETS = 37; export type RingBet = 'odd' | 'even' | 'low' | 'high' | 'north' | 'east' | 'south' | 'west' | number;
/** Which way a pocket lies from the middle, radians, 0 at the nought. */ export const bearing = (p: number) => (p / POCKETS) * Math.PI * 2;
const QUARTER: Record<string, readonly [number, number]> = { east: [1, 9], south: [10, 18], west: [19, 27], north: [28, 36] };
export const ringHit = (b: RingBet, p: number): boolean => (typeof b === 'number' ? b === p : p === 0 ? false : b === 'odd' ? p % 2 === 1 : b === 'even' ? p % 2 === 0 : b === 'low' ? p <= 18 : b === 'high' ? p > 18 : p >= QUARTER[b]![0] && p <= QUARTER[b]![1]);
export const ringPays = (b: RingBet): number => (typeof b === 'number' ? 36 : b in QUARTER ? 4 : 2);
/** How likely each pocket is when the floor leans `t` towards bearing `dir`. Level, they are all alike. */
export const ringOdds = (t = 0, dir = 0): number[] => { const w = Array.from({ length: POCKETS }, (_, p) => 1 + t * Math.cos(bearing(p) - dir)), s = sum(w); return w.map((x) => x / s); };
export const ringBack = (b: RingBet, t = 0, dir = 0): number => sum(ringOdds(t, dir).map((q, p) => (ringHit(b, p) ? q * ringPays(b) : 0)));
/** Which way somebody downstairs would lean it against a bet: whichever of sixteen costs it most. */
export function against(b: RingBet, t: number): number { let best = 0, least = 9; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, e = ringBack(b, t, a); if (e < least - 1e-9) { least = e; best = a; } } return best; }
/** How far they dare. */ export const LEAN = 0.2;

// ---- The machines: three reels and one line, and him
export const SYMBOLS = ['blind', 'ruler', 'cup', 'chin', 'biscuit', 'crooked'] as const; export type Sym = (typeof SYMBOLS)[number];
export interface Machine { id: string; name: string; /** What one pull costs at least; five and twenty times that are the other two. */ coin: number; weights: readonly number[]; /** Three alike, by symbol; a biscuit stands in for anything but a crooked one. */ pays: readonly number[]; /** Two blinds and something else. */ pair: number; /** Free pulls he marches through when three crooked ones come up: everything crooked is a biscuit while he does. */ free: number; /** How often a pull with two alike is given the third reel again for nothing. */ hold: number; /** Said on its front. */ back: number }
export const MACHINES: readonly Machine[] = [
  { id: 'blinds', name: 'Falling Blinds', coin: 5, weights: [30, 24, 18, 11, 5, 12], pays: [4, 8, 10, 40, 200, 0], pair: 0, free: 6, hold: 0.25, back: 95 },
  { id: 'biscuit', name: 'Major Biscuit', coin: 10, weights: [34, 26, 14, 8, 4, 14], pays: [3, 6, 20, 75, 500, 0], pair: 0.5, free: 4, hold: 0.2, back: 94 },
  { id: 'march', name: 'The Inspection', coin: 2, weights: [28, 22, 20, 8, 3, 19], pays: [2, 5, 10, 50, 750, 0], pair: 0, free: 6, hold: 0.1, back: 92 },
];
const WILD = 4, CROOK = 5;
/** What a line of three pays, in stakes. `march` is while he is in there straightening. */
export function linePays(m: Machine, a: number, b: number, c: number, march = false): number {
  const L = [a, b, c].map((s) => (march && s === CROOK ? WILD : s)), rest = L.filter((s) => s !== WILD); if (!rest.length) return m.pays[WILD]!; if (rest.every((s) => s === rest[0]) && rest[0] !== CROOK) return m.pays[rest[0]!]!;
  return L.filter((s) => s === 0 || s === WILD).length === 2 && L.includes(0) ? m.pair : 0;
}
export const reel = (m: Machine, u: number) => pick(m.weights, u);
/** Two alike and nothing won: what the third reel might be given again for. Which reel, or -1. */
export const odd = (m: Machine, L: readonly number[]): number => { if (linePays(m, L[0]!, L[1]!, L[2]!) > 0) return -1; for (const [i, j, k] of [[0, 1, 2], [0, 2, 1], [1, 2, 0]] as const) if (L[i] === L[j]) return k; return -1; };
/** What a machine gives back for 1, worked out the long way: every line there is. */
export function machineBack(m: Machine): number {
  const s = sum(m.weights), P = m.weights.map((w) => w / s), n = P.length; let base = 0, free = 0, hold = 0; const crook = P[CROOK]! ** 3;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) { const p = P[a]! * P[b]! * P[c]!; base += p * linePays(m, a, b, c); free += p * linePays(m, a, b, c, true); }
  const bonus = m.free * free;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) { const L = [a, b, c], k = odd(m, L), p = P[a]! * P[b]! * P[c]!; if (k < 0) continue; let e = 0; for (let d = 0; d < n; d++) { const q = L.map((x, i) => (i === k ? d : x)); e += P[d]! * (linePays(m, q[0]!, q[1]!, q[2]!) + (q.every((x) => x === CROOK) ? bonus : 0)); } hold += p * m.hold * e; }
  return base + crook * bonus + hold;
}

// ---- The Lean: a plank on a point, ten weights, and the only building on the planet where it is allowed
export const PLANK = { /** Weights are 1 to this. */ most: 8, /** How far down it may go on one side. */ edge: 4, /** The first is a light one, to this, and always goes on. */ light: 4, /** What two on are worth, and what each one after that makes of it. */ two: 1.05, step: 1.2, /** As many as there are. */ all: 10 } as const;
/** Ways, out of eight, that the next weight cannot be put down anywhere. */
export const tips = (b: number): number => { let n = 0; for (let w = 1; w <= PLANK.most; w++) if (Math.abs(b - w) > PLANK.edge && Math.abs(b + w) > PLANK.edge) n++; return n; };
export const leanWorth = (n: number) => (n < 2 ? 0 : cents(PLANK.two * PLANK.step ** (n - 2)));
/** What a plank leaning `b` with `n` on it is worth to somebody who never goes wrong, in stakes. */
export function leanBest(b: number, n: number): { worth: number; stay: boolean } { const v = table()[n]![Math.abs(b)]!, take = n ? leanWorth(n) : 0; return { worth: v, stay: v > take + 1e-9 }; }
let T: number[][] | null = null;
function table(): number[][] { if (T) return T; T = []; for (let n: number = PLANK.all; n >= 0; n--) T[n] = Array.from({ length: PLANK.edge + 1 }, (_, b) => { const take = n ? leanWorth(n) : 0; if (n === PLANK.all) return take; const top = n ? PLANK.most : PLANK.light; let s = 0; for (let w = 1; w <= top; w++) s += Math.max(...[b - w, b + w].map((q) => (Math.abs(q) <= PLANK.edge ? T![n + 1]![Math.abs(q)]! : 0))); return Math.max(take, s / top); }); return T; }

// ---- Six machines for polishing floors, which are raced when the floor is clean
export interface Runner { name: string; what: string; /** Share of the races it wins. */ p: number }
export const RUNNERS: readonly Runner[] = [
  { name: 'Mrs Buff', what: 'Steady. Stops for stains.', p: 0.3 }, { name: 'Second Coat', what: 'Quick away, tires.', p: 0.22 }, { name: 'The Undersecretary', what: 'Goes round things rather than through them.', p: 0.18 },
  { name: 'Skirting Board', what: 'Hugs the wall.', p: 0.14 }, { name: 'Lemon Fresh', what: 'Good on corners. Smells it.', p: 0.1 }, { name: 'Spillage', what: 'Has won twice. Nobody knows how.', p: 0.06 },
];
export const RACE_BACK = 0.92;
/** What one credit on it comes back as. */ export const racePays = (i: number) => Math.floor((RACE_BACK / RUNNERS[i]!.p) * 10 + 1e-6) / 10;
/** Somebody has seen to one of them. */ export const fixed = (i: number, k = 1.7): number[] => { const p = RUNNERS.map((r) => r.p), q = Math.min(0.8, p[i]! * k), rest = (1 - q) / (1 - p[i]!); return p.map((x, j) => (j === i ? q : x * rest)); };
/**
 * A race already settled, run so that it looks as if it was not: metres along at a time, of `long`, for each. They pass and re-pass, and then it comes out as it was going to.
 */
export function race(win: number, seed: number, long: number): { secs: number; at(i: number, t: number): number } {
  let s = seed >>> 0 || 1; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296), secs = 21, q = RUNNERS.map((_, i) => ({ end: i === win ? 1 : 0.9 + 0.075 * r(), w: [0.045, 0.03, 0.018].map((a) => a * (0.5 + r())), p: [r() * 6.28, r() * 6.28, r() * 6.28], early: 0.85 + 0.3 * r() }));
  return { secs, at(i, t) { const u = Math.max(0, Math.min(1, t / secs)), o = q[i]!, pass = Math.sin(Math.PI * u); let v = Math.pow(u, o.early) * o.end; for (let j = 0; j < 3; j++) v += pass * o.w[j]! * Math.sin(u * (7 + j * 6) + o.p[j]!); const over = Math.max(0, t - secs); return long * Math.max(0, v) + over * (i === win ? 2.4 : 2) * Math.exp(-over * 0.6); } };
}

// ---- Straight Faces: three cards each, one look at everybody, and no help from the house
export type Hand3 = readonly [number, number, number]; /** A card is suit * 13 + rank, rank 0 to 12 and the ace high. */
const KIND = ['nothing much', 'a pair', 'a flush', 'a run', 'three of a kind'] as const;
/** Bigger is better. */
export function rate(h: Hand3): number { const r = h.map((c) => c % 13).sort((a, b) => b - a) as [number, number, number], flush = new Set(h.map((c) => Math.floor(c / 13))).size === 1, run = (r[0] - r[1] === 1 && r[1] - r[2] === 1) || (r[0] === 12 && r[1] === 1 && r[2] === 0), low = r[0] === 12 && r[1] === 1, pair = r[0] === r[1] || r[1] === r[2], three = r[0] === r[2]; const kind = three ? 4 : run ? 3 : flush ? 2 : pair ? 1 : 0, key = pair && !three ? [r[1], r[0] === r[1] ? r[2] : r[0], 0] : run && low ? [1, 0, 0] : r; return (((kind * 13 + key[0]!) * 13 + key[1]!) * 13 + key[2]!) / (5 * 2197); }
export const handName = (h: Hand3) => KIND[Math.floor(rate(h) * 5)]!;
const SUIT = ['♠', '♥', '♦', '♣'], FACE = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'C', 'D', 'B', 'A']; export const show3 = (h: Hand3) => h.map((c) => `${FACE[c % 13]}${SUIT[Math.floor(c / 13)]}`).join(' ');
/** Share of all hands a hand beats, near enough, by sampling once. */
let RANKED: number[] | null = null; export function strength(h: Hand3): number { if (!RANKED) { RANKED = []; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) RANKED.push(rate([a, b, c])); RANKED.sort((x, y) => x - y); } const v = rate(h); let lo = 0, hi = RANKED.length; while (lo < hi) { const m = (lo + hi) >> 1; if (RANKED[m]! < v) lo = m + 1; else hi = m; } return lo / RANKED.length; }
/** Somebody across the table: how good a hand has to be before they press it, how often they press one that is not, and how often their face says so. */
export interface Face { id: string; name: string; note: string; press: number; bluff: number; tell: number; /** Stays in against a raise with at least this. */ stay: number; /** What they do when they have it, when they have not, and what they do in either case to annoy. */ has: string; hasnt: string; idle: string }
export type Act3 = 'fold' | 'stay' | 'press';
export interface Said { act: Act3; /** What one sees them do. */ look: 'has' | 'hasnt' | 'idle' }
export function opens(f: Face, s: number, u: Luck): Said { const good = s >= f.press, act: Act3 = good ? 'press' : u() < f.bluff ? 'press' : s < 0.22 ? 'fold' : 'stay', look = act === 'press' && u() < f.tell ? (good ? 'has' : 'hasnt') : 'idle'; return { act, look }; }
export const stays = (f: Face, s: number, u: Luck) => s >= f.stay || u() < 0.06;
/** Antes: one to sit, two more to press, three more to raise over that. The house takes five in a hundred of what is won and no part in the rest. */
export const ANTE = { press: 2, raise: 3, rake: 0.05 } as const;
export const deal3 = (n: number, u: Luck): Hand3[] => { const d = Array.from({ length: 52 }, (_, i) => i); return Array.from({ length: n }, () => [0, 0, 0].map(() => d.splice(Math.floor(u() * d.length), 1)[0]!) as unknown as Hand3); };

// ---- What the mountain does
export const TEMPERS = [{ id: 'sulk', name: 'A sulk', note: 'Smoke, and a look', p: 0.4, high: 14 }, { id: 'mutter', name: 'A mutter', note: 'Sparks over the rim', p: 0.3, high: 38 }, { id: 'shout', name: 'A shout', note: 'As high as the hotel', p: 0.2, high: 80 }, { id: 'fit', name: 'A fit', note: 'Ash in the drinks', p: 0.1, high: 150 }] as const;
export const temperPays = (i: number) => Math.floor((0.95 / TEMPERS[i]!.p) * 10 + 1e-6) / 10;
/** The smoke beforehand: thin 0 to thick 3. It is not a liar, and it is not a clock. */
export const smokeOf = (temper: number, u: number) => (u < 0.5 ? temper : Math.floor(((u - 0.5) * 2) * 4));
/** What the mountain will do on its nth go: the same for everybody who is watching. */
export const temperOf = (n: number, h: (a: number, b: number) => number) => pick(TEMPERS.map((t) => t.p), (h(n, 0x7e3) >>> 8) / 16777216);
export interface Round3 { mine: Hand3; theirs: Hand3[]; said: Said[] }
export function round3(f: readonly Face[], u: Luck): Round3 { const [mine, ...theirs] = deal3(f.length + 1, u); return { mine: mine!, theirs, said: theirs.map((h, i) => opens(f[i]!, strength(h), u)) }; }
/** How it ends, in antes. Everybody is in for one; to stay after somebody has pressed costs two more; to raise, three over that, and then they think again. */
export function settle3(f: readonly Face[], r: Round3, act: 'fold' | 'call' | 'raise', u: Luck): { net: number; put: number; won: boolean; left: number[]; best: number } {
  const press = r.said.some((s) => s.act === 'press'), put = r.said.map((s) => (s.act === 'press' ? 1 + ANTE.press : 1)); let inn = r.said.map((s, i) => s.act === 'press' || (s.act === 'stay' && (!press || strength(r.theirs[i]!) >= f[i]!.stay - 0.12)));
  if (press) inn.forEach((q, i) => { if (q) put[i] = 1 + ANTE.press; }); let me = 1; if (act === 'fold') return { net: -1, put: 1, won: false, left: [], best: -1 };
  if (press) me += ANTE.press; if (act === 'raise') { me += ANTE.raise; inn = inn.map((q, i) => q && stays(f[i]!, strength(r.theirs[i]!), u)); inn.forEach((q, i) => { if (q) put[i]! += ANTE.raise; }); }
  const left = inn.flatMap((q, i) => (q ? [i] : [])); let best = -1, top = rate(r.mine); for (const i of left) { const v = rate(r.theirs[i]!); if (v > top) { top = v; best = i; } } const won = best < 0, gain = sum(put); return { net: won ? gain * (1 - ANTE.rake) : -me, put: me, won, left, best };
}
