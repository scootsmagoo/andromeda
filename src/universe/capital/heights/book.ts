import type { Rng } from '../../../core/rng';

/** What the Heights remembers of the player, and the rules of its games. Plain data and no drawing. */
export interface Book {
  /** Things heard, done and promised, each a word. */ k: string[];
  /** Best results: seconds of the roof run, marks for a dive, metres off the mark in a glider. */ best: Partial<Record<'run' | 'dive' | 'glide' | 'car' | 'concert', number>>;
  /** Until when, by the player's clock, the suite is paid for; and the card at the club. */ suite: number; card: number;
  /** The evening one was last let in to, as a day of this world. */ night: number; /** Until when the servants are out. */ out: number; /** Friends in the houses one lives in. */ pals: Record<string, number>;
}
export const freshBook = (): Book => ({ k: [], best: {}, suite: 0, card: 0, night: -1, out: 0, pals: {} });
export function mendBook(b: Book): Book {
  const n = (v: unknown, or = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : or), o = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  b.k = Array.isArray(b.k) ? [...new Set(b.k.filter((x): x is string => typeof x === 'string'))].slice(-120) : []; const best = o(b.best); b.best = {}; for (const q of ['run', 'dive', 'glide', 'car', 'concert'] as const) if (n(best[q], -1) >= 0) b.best[q] = n(best[q]);
  b.suite = n(b.suite); b.card = n(b.card); b.night = n(b.night, -1); b.out = n(b.out); const p = o(b.pals); b.pals = {}; for (const q of Object.keys(p).slice(0, 12)) b.pals[q] = n(p[q]); return b;
}

/** The four whom the strike needs besides the man in the lift, each asked in their own way. */
export const STAFF = ['cook', 'maid', 'pool', 'porter'] as const;
export type Hand = (typeof STAFF)[number];
export const willing = (b: Book) => STAFF.filter((s) => b.k.includes(`out:${s}`));
/** Where somebody heard something of the gardener. Any three will do. */
export const CLUES = ['lift', 'maid', 'dame', 'porter', 'tram'] as const;
export const clues = (b: Book) => CLUES.filter((s) => b.k.includes(`tell:${s}`));

// ---- A Full Metre: what they play at the club. Lengths are laid end to end; nearest to a metre without going over it wins.
export const METRE = 100;
export const length = (r: Rng) => r.int(1, 9) * 5;
export const sum = (l: readonly number[]) => l.reduce((a, b) => a + b, 0);
/** What the house does: it is bound to go on below 75, and to stop there. */
export function house(r: Rng, first: readonly number[] = []): number[] { const l = [...first]; while (sum(l) < 75) l.push(length(r)); return l; }
/** What comes back of a stake. A metre exactly pays half as much again; the same length is nobody's. */
export function pays(mine: number, theirs: number, stake: number): number {
  if (mine > METRE) return 0; if (mine === METRE && theirs !== METRE) return Math.round(stake * 2.5); if (theirs > METRE || mine > theirs) return stake * 2; return mine === theirs ? stake : 0;
}

// ---- A duel of manners: somebody is charming at you, and one answers in kind. Each opening has one answer that beats it, one that will do and one that loses.
export interface Thrust { line: string; answers: readonly { say: string; worth: 2 | 1 | 0; back: string }[] }
export const DUEL: readonly Thrust[] = [
  { line: 'What a brave coat. Did they have it in another size, or is this the size they had?', answers: [
    { say: 'They had yours, but it was being used as a tent.', worth: 0, back: 'Ah. Volume.' }, { say: 'It was made for somebody taller. I am growing into the company.', worth: 2, back: 'Oh, that is good. That is really very annoying.' }, { say: 'Thank you. It keeps the rain off.', worth: 1, back: 'How practical.' } ] },
  { line: 'I knew your family, I think. Were they in the trade?', answers: [
    { say: 'Which trade?', worth: 1, back: 'Any of them, I suppose.' }, { say: 'They were in yours, until they could afford not to be.', worth: 2, back: 'I shall be using that. I shall say I thought of it.' }, { say: 'I have no family. I was assembled.', worth: 0, back: 'One does see the joins.' } ] },
  { line: 'Do have one of these. They are quite wasted on most people.', answers: [
    { say: 'Then I will have two, to be fair to them.', worth: 2, back: 'Somebody write that down. Not me. I am going to pretend I did not hear it.' }, { say: 'What is in them?', worth: 1, back: 'If you need to ask. Well. I do not know either.' }, { say: 'I am most people.', worth: 0, back: 'So I had feared.' } ] },
  { line: 'You must come to us some time. We hardly know anybody.', answers: [
    { say: 'When?', worth: 1, back: 'Nobody has ever said that. I have no idea what happens next.' }, { say: 'I should love to. I hear nobody hardly knows you, too.', worth: 2, back: 'Touché. Oh, that stings. How lovely.' }, { say: 'No.', worth: 0, back: 'It was not a question. But now it is an answer.' } ] },
  { line: 'I always say that one can tell everything about a person from how they stand.', answers: [
    { say: 'I always wait until they have finished saying it.', worth: 2, back: 'I walked into that upright.' }, { say: 'You are leaning a little.', worth: 1, back: 'Where? Which way? Do not tell anybody.' }, { say: 'I always sit.', worth: 0, back: 'I see. And when one is standing?' } ] },
];
/** Enough to win over three exchanges. */ export const TOUCHES = 5;

/** A dive from `drop` metres: so many turns, and how far from straight on the way in, radians. Out of ten, to a half. */
export function marks(turns: number, off: number): number { const clean = Math.max(0, 1 - Math.abs(off) / 1.1); return Math.round(Math.min(10, (3 + Math.min(6, turns) * 1.1) * clean + clean * 1.2) * 2) / 2; }
