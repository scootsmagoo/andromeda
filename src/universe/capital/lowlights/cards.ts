import type { Rng } from '../../../core/rng';

/**
 * Crooked Straight, as it is played in the cellar on Threepenny Row. One to nine in four suits. Three cards each, one change, one round of money.
 * Three of a kind beats a pair beats the highest card; and three in a row, which is good everywhere else, is worth nothing at all.
 * It is called after the people who lose by it.
 */
export const SUITS = ['hats', 'boots', 'bells', 'keys'] as const;
/** 0 to 35: nine to a suit. */
export type Card = number;
export const pip = (c: Card) => (c % 9) + 1, suit = (c: Card) => SUITS[Math.floor(c / 9) % 4]!, cardName = (c: Card) => `${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][pip(c)]} of ${suit(c)}`;
export type Kind = 'straight' | 'high' | 'pair' | 'three';
/** What a hand is worth. Higher is better, and a straight is nothing. */
export function worth(h: readonly Card[]): { kind: Kind; n: number } {
  const p = h.map(pip).sort((a, b) => b - a) as [number, number, number], low = p[0] * 81 + p[1] * 9 + p[2];
  if (p[0] === p[1] && p[1] === p[2]) return { kind: 'three', n: 20000 + p[0] }; if (p[0] === p[1] + 1 && p[1] === p[2] + 1) return { kind: 'straight', n: 0 };
  if (p[0] === p[1] || p[1] === p[2]) { const q = p[1], odd = p[0] === p[1] ? p[2] : p[0]; return { kind: 'pair', n: 10000 + q * 10 + odd }; } return { kind: 'high', n: low };
}
const WORD = ['', 'ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines'], ONE = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export function handName(h: readonly Card[]): string { const w = worth(h), p = h.map(pip).sort((a, b) => b - a); return w.kind === 'three' ? `three ${WORD[p[0]!]}` : w.kind === 'pair' ? `a pair of ${WORD[p[1]!]}` : w.kind === 'straight' ? 'a crooked straight, worth nothing' : `${ONE[p[0]!]} high`; }
export function shuffled(r: Rng): Card[] { const d = Array.from({ length: 36 }, (_, i) => i); for (let i = 35; i > 0; i--) { const j = r.int(0, i); [d[i], d[j]] = [d[j]!, d[i]!]; } return d; }
/** Which cards somebody sensible would put back. `dull` is how often they would not think about it. */
export function change(h: readonly Card[], r: Rng, dull = 0): number[] {
  const w = worth(h); if (w.kind === 'three') return []; if (w.kind === 'pair') { const p = h.map(pip), i = p.findIndex((v) => p.filter((q) => q === v).length === 1); return r.chance(dull) ? [] : [i]; }
  const order = h.map((c, i) => [pip(c), i] as const).sort((a, b) => a[0] - b[0]).map((q) => q[1]); return r.chance(dull) ? [order[0]!] : pip(h[order[2]!]!) >= 7 || w.kind === 'straight' ? [order[0]!, order[1]!] : [0, 1, 2];
}
/** How they bet on a hand: 0 out, 1 stay in, 2 put more in. `nerve` 0 to 1 is how much they make up. */
export function bet(h: readonly Card[], r: Rng, nerve: number): 0 | 1 | 2 { const w = worth(h), k = w.kind === 'three' ? 1 : w.kind === 'pair' ? 0.62 + 0.02 * (w.n % 100) / 10 : w.kind === 'high' ? 0.18 + 0.03 * Math.max(...h.map(pip)) : 0.02, q = k + r.range(-0.12, 0.12) + (r.chance(nerve * 0.4) ? 0.45 : 0); return q > 0.78 ? 2 : q > 0.38 ? 1 : 0; }
/** The best card somebody could have had up a sleeve for this hand, and which of theirs it replaces; or null if it would not help. */
export function palm(h: readonly Card[], out: readonly Card[]): { at: number; card: Card } | null {
  let best: { at: number; card: Card } | null = null, top = worth(h).n; const free = Array.from({ length: 36 }, (_, i) => i).filter((c) => !out.includes(c) && !h.includes(c));
  for (let at = 0; at < 3; at++) for (const card of free) { const q = h.slice(); q[at] = card; const n = worth(q).n; if (n > top) { top = n; best = { at, card }; } } return best;
}
/** Who has it, by seat; seats that are out are null. Level hands share. */
export function winners(hands: readonly (readonly Card[] | null)[]): number[] { let top = -1; const n = hands.map((h) => (h ? worth(h).n : -1)); for (const v of n) top = Math.max(top, v); return n.flatMap((v, i) => (v === top && v >= 0 ? [i] : [])); }
