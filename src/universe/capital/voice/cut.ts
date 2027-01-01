/** The evening news, as film: six reels of six shots each, and a programme that lasts sixteen. What a reel says depends on where it is cut. */
export interface Shot { /** What is seen, in the cutter’s own words. */ t: string; /** 1 he would like it, -1 he would not, 0 nobody minds. */ k: 1 | 0 | -1 }
export interface Reel { id: string; name: string; shots: readonly Shot[]; /** What the newsreader says over it, if what is left of it is his, and if it is not. */ his: string; ours: string }
const s = (t: string, k: Shot['k']): Shot => ({ t, k });
export const REELS: readonly Reel[] = [
  { id: 'hat', name: 'On the balcony', shots: [s('He steps out', 1), s('He waves', 1), s('A gust', 0), s('The hat goes', -1), s('He hides behind a guard', -1), s('The guard waves', -1)], his: 'The Paramount greeted the people.', ours: 'The Paramount was frightened by his hat.' },
  { id: 'queue', name: 'Outside the bakery', shots: [s('A neat row', 1), s('The woman in front smiles', 1), s('The row goes round the corner', -1), s('And the next corner', -1), s('The shutter comes down', -1), s('Somebody shares a loaf', 0)], his: 'People are queueing to look at the bread.', ours: 'The bread ran out at the ninth person. There were four hundred.' },
  { id: 'tower', name: 'The new tower', shots: [s('A ribbon', 1), s('He cuts it', 1), s('A sign lights up: Applause', -1), s('The tower settles', -1), s('Everybody leans their heads', -1), s('The ribbon is used to hold it', -1)], his: 'Another straight tower.', ours: 'It leans. There are families on every floor.' },
  { id: 'fleet', name: 'Room for everybody', shots: [s('Ships in a row', 1), s('Settlers wave', 1), s('A world with its lights on', 0), s('The fleet arrives', 0), s('The same world, no lights', -1), s('A kettle, still warm', -1)], his: 'Our settlers have been given a world.', ours: 'Somebody was living there.' },
  { id: 'roots', name: 'In his garden', shots: [s('A straight carrot', 1), s('He measures it', 1), s('A bent one', 0), s('It is taken round the back', -1), s('A hammer', -1), s('A gardener hides one in his coat', -1)], his: 'The Paramount’s carrots are a model to us all.', ours: 'They come up bent. They are seen to.' },
  { id: 'rain', name: 'The weather', shots: [s('Twenty-one degrees', 1), s('A very round sun', 1), s('A drip', 0), s('An umbrella, in the studio', -1), s('It is raining on everything', -1), s('People dance in it', 0)], his: 'It was twenty-one degrees.', ours: 'It rained. It was lovely.' },
];
/** A piece of a reel, from one shot to another, both of them in. */
export interface Clip { r: number; a: number; b: number }
export const LONG = 16, MOST = 4;
/** The man who checks it watches this many shots, falls asleep, and wakes for the last one. */
export const AWAKE = 4;
export const shotsOf = (cut: readonly Clip[]): { r: number; i: number; k: number }[] => cut.flatMap((c) => Array.from({ length: c.b - c.a + 1 }, (_, n) => ({ r: c.r, i: c.a + n, k: REELS[c.r]!.shots[c.a + n]!.k })));
export const lengthOf = (cut: readonly Clip[]) => cut.reduce((n, c) => n + c.b - c.a + 1, 0);
export const slantOf = (c: Clip): number => { let n = 0; for (let i = c.a; i <= c.b; i++) n += REELS[c.r]!.shots[i]!.k; return n; };
export const wordsOver = (c: Clip) => (slantOf(c) >= 1 ? REELS[c.r]!.his : REELS[c.r]!.ours);
/** What is wrong with it as a piece of film, or null. */
export function fault(cut: readonly Clip[]): string | null { const n = lengthOf(cut); return cut.length < 2 ? 'Use at least two reels' : n > LONG ? `It is ${n - LONG} shot${n - LONG === 1 ? '' : 's'} too long` : n < LONG - 4 ? `It is ${LONG - 4 - n} shot${LONG - 4 - n === 1 ? '' : 's'} too short` : null; }
export type Verdict = { pass: false; at: number; why: string } | { pass: true; kind: 'true' | 'his' | 'mild'; truth: number };
export function check(cut: readonly Clip[], sleepy = true): Verdict {
  const all = shotsOf(cut), bad = all.filter((q) => q.k < 0).length, good = all.filter((q) => q.k > 0).length;
  const seen = (i: number) => !sleepy || i < AWAKE || i === all.length - 1, at = all.findIndex((q, i) => q.k < 0 && seen(i));
  if (at >= 0) return { pass: false, at, why: at < AWAKE ? `He was still awake. He saw this: ${REELS[all[at]!.r]!.shots[all[at]!.i]!.t}` : `He woke up for the end, and saw this: ${REELS[all[at]!.r]!.shots[all[at]!.i]!.t}` };
  return { pass: true, kind: bad >= 5 ? 'true' : bad === 0 && good >= 5 ? 'his' : 'mild', truth: bad };
}
/** Packed for the save: one number a clip. */
export const pack = (cut: readonly Clip[]) => cut.map((c) => c.r * 36 + c.a * 6 + c.b);
export const unpack = (x: unknown): Clip[] => (Array.isArray(x) ? x : []).filter((n): n is number => Number.isInteger(n) && n >= 0 && n < REELS.length * 36).slice(0, MOST).map((n) => ({ r: Math.floor(n / 36), a: Math.floor(n / 6) % 6, b: n % 6 })).filter((c) => c.a <= c.b);
/** On the front page: three lines of type. `k` as for shots. */
export const SLUGS: readonly Shot[] = [s('ALL IS WELL', 1), s('ROOM WAS FOUND FOR NINE THOUSAND: WHOSE?', -1), s('HE SMILED AT A DOG', 1), s('THE LIFTS ARE BROKEN. IT IS THE LIFTS', -1), s('CHINS: A GUIDE', 1), s('FOUR HUNDRED WALKS AND NOBODY HOME YET', -1), s('CARROT, 1.2 METRES', 0), s('EVERYONE AGREES, SAYS EVERYONE', 1)];
