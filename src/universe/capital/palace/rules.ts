import type { Side } from '../../../game/capital/reign';

/** What the palace remembers and how it makes up its mind: no drawing in here, and nothing that needs a browser. */

/** What became of him, if he is out. `pendulum` he went out on the weight, `blinds` he walked out and opened a shop, `guide` he shows people round his own house. */
export const FATES = ['pendulum', 'blinds', 'guide'] as const;
export type Fate = (typeof FATES)[number];
export interface PalaceSave {
  /** Times he has received the player, and what he thinks of them, -5 to 5. */ met: number; like: number;
  /** Stamped permit, the guard's coat, an invitation in his own hand, the key of the kitchen stairs. */ papers: boolean; coat: boolean; asked: boolean; key: boolean;
  /** What has been found out on the tour. */ seen: string[]; /** The wedge is out. */ wedge: boolean; /** The line the stand-in has been given, and whether he has said it: 0 none, 1 to 3 waiting, 11 to 13 said. */ line: number;
  fate: Fate | null; /** How the coup got past the guard. */ way: '' | 'word' | 'weight' | 'arms';
}
export const freshPalace = (): PalaceSave => ({ met: 0, like: 0, papers: false, coat: false, asked: false, key: false, seen: [], wedge: false, line: 0, fate: null, way: '' });
export function mendPalace(x: PalaceSave): PalaceSave {
  const n = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : Math.max(lo, 0)), b = (v: unknown) => v === true, s: unknown = x.seen;
  x.met = n(x.met, 0, 9999); x.like = n(x.like, -5, 5); for (const k of ['papers', 'coat', 'asked', 'key', 'wedge'] as const) x[k] = b(x[k]); x.seen = Array.isArray(s) ? s.filter((q): q is string => typeof q === 'string').slice(0, 20) : []; x.line = n(x.line, 0, 13);
  x.fate = FATES.includes(x.fate as Fate) ? x.fate : null; x.way = x.way === 'word' || x.way === 'weight' || x.way === 'arms' ? x.way : ''; return x;
}

/** Guards on the steps who will stand when it comes to it, of `all`, going by how many wards have slipped (0 to 16) and how many moons are out of it (0 to 3). Never none: somebody always believes it. */
export function steadfast(all: number, loose: number, moons: number): number { const k = 1 - 0.055 * Math.min(16, Math.max(0, loose)) - 0.11 * Math.min(3, Math.max(0, moons)); return Math.max(3, Math.round(all * Math.max(0, k))); }
/** How many people turn up. */
export const turnout = (loose: number, moons: number) => Math.round(240 + Math.min(16, Math.max(0, loose)) * 55 + Math.min(3, Math.max(0, moons)) * 90);

/** Why somebody may go up, best reason first, or null. */
export function passage(s: PalaceSave, side: Side, rank: number): 'rank' | 'asked' | 'papers' | 'coat' | null { return side === 'regime' && rank > 0 ? 'rank' : s.asked ? 'asked' : s.papers ? 'papers' : s.coat ? 'coat' : null; }

/** What time it is for the guard and the balcony, by seconds of the game: both go round, and neither waits. */
export const WATCH = 240, SPEECH = { at: 96, last: 62 } as const;
export const watchAt = (t: number) => { const q = ((t % WATCH) + WATCH) % WATCH; return { /** Seconds into the changing of the guard, or -1. */ change: q < 44 ? q : -1, /** And into a speech. */ speech: q >= SPEECH.at && q < SPEECH.at + SPEECH.last ? q - SPEECH.at : -1, wait: Math.ceil(WATCH - q), until: Math.ceil((SPEECH.at - q + WATCH) % WATCH) }; };

/** The changing of the guard, as the player does it: a word of command, and the key for it, so many seconds apart. */
export const ORDERS = [['By the left. Left!', 'KeyA'], ['Right!', 'KeyD'], ['Forward!', 'KeyW'], ['Halt!', 'KeyS']] as const;
export function drill(seed: number, n = 14): number[] { const out: number[] = []; let x = seed >>> 0; for (let i = 0; i < n; i++) { x = (Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; let k = x % 4; if (k === out[i - 1]) k = (k + 1 + (x >>> 8) % 3) % 4; out.push(k); } return out; }

/** Window 4. Each of them wants something that is not quite straight. `rule` is what the book says. */
export interface Case { who: string; trade: string; ask: string; book: string; yes: string; no: string; /** A third way, and what it gets said. */ bend: string; bent: string }
export const CASES: readonly Case[] = [
  { who: 'Ottoline Birdsall', trade: 'baker', ask: 'It is my sign. It says Birdsall, and the B has two curves in it. They told me it was the B or the shop. I have brought the B.', book: 'Curved letters: not more than one to a street.', yes: 'With both bumps? Oh, you lovely person. I shall put your name on a bun. It will have to be a square bun.', no: 'Irdsall. Well. My husband was called Irving. People will think it is for him.', bend: 'Write down that it is an 8', bent: 'Eight irdsall. I see. I do see. That is the address, if anybody asks. You have done this before.' },
  { who: 'Corporal Dunmore Haske', trade: 'watchman', ask: 'I have been sent to hand in my knee. It does not go all the way straight any more. I got it on his steps.', book: 'Joints: ninety degrees or a hundred and eighty. Nothing between, except in transit.', yes: 'It can stay on? Good. I am quite used to it. It tells me about rain.', no: 'I thought not. I shall need a chair for the form, then. There are no chairs. I thought that too.', bend: 'Put the knee down as in transit', bent: 'In transit. Ha. It is. We both are. Chins up, if you can find yours.' },
  { who: 'Wilhelmina Tarn', trade: 'nobody in particular', ask: 'My boy went on a walk eleven months ago. I would like a permit for him to come back. He may have turned a corner. I am told that is the trouble.', book: 'Walks: a walk ends where it is pointed. There is no form for the other direction.', yes: 'You have stamped it. There is no such form, and you have stamped it. Thank you. I will put it on the door, where he can see it.', no: 'No form. No. I only ask once a week. I shall see you next week. Not you. Whoever is there.', bend: 'Write the form yourself', bent: 'Is that how it is done? Somebody just writes one? Then I am going to need some more paper.' },
  { who: 'Undersecretary Pell', trade: 'of this ministry', ask: 'I have had an idea. I am here to report it.', book: 'Ideas: to be handed in at once. The finder may not look at them.', yes: 'I may keep it? It is only a small one. It is a door in the middle of a wall, and not at the end. I have to sit down.', no: 'Quite right. Here it is. I feel much lighter. I feel nothing at all, in fact.', bend: 'Ask what it is', bent: 'Nobody has asked me that. It is a round window. I have said it. Round. The ceiling has not come down.' },
];
