import type { Rng } from '../core/rng';

/** The five games people play across a table, each small enough to learn while losing at it. Pure: what it looks like is the inn's business. `you` moves first. */
export interface Game<S> { how: string; fresh(r: Rng): S; /** What the table looks like. */ show(s: S): string; /** What the player may do now. */ moves(s: S): { id: number; label: string; note?: string }[]; /** Plays that, and the answer to it. Says what happened. */ play(s: S, id: number, r: Rng): string; /** Over: 1 the player won, -1 lost, 0 a draw. */ over(s: S): number | null }

// Stones round a ring of six holes, three on each side. Last stone in an empty hole of your own takes what is opposite.
export interface Nine { h: number[]; you: number; me: number }
const sow = (s: Nine, i: number, mine: boolean): string => { let n = s.h[i]!; s.h[i] = 0; let j = i; while (n-- > 0) { j = (j + 1) % 6; s.h[j]!++; } const own = mine ? j < 3 : j >= 3, opp = 5 - j; if (own && s.h[j] === 1 && s.h[opp]!) { const t = s.h[opp]! + 1; s.h[j] = s.h[opp] = 0; if (mine) s.you += t; else s.me += t; return `${mine ? 'You take' : 'They take'} ${t}.`; } return ''; };
const nineDone = (s: Nine) => s.you >= 9 || s.me >= 9 || !s.h.slice(0, 3).some(Boolean) || !s.h.slice(3).some(Boolean) || s.you + s.me > 15;
const nine: Game<Nine> = {
  how: 'Three holes are yours and three are theirs. Pick up a hole and drop its stones one by one, round to the left. If your last stone lands in an empty hole of yours, you take it and all those opposite. First to nine, or most when a side runs dry.',
  fresh: () => ({ h: [3, 3, 3, 3, 3, 3], you: 0, me: 0 }), show: (s) => `Their side: ${s.h.slice(3).reverse().join('  ')}. Your side: ${s.h.slice(0, 3).join('  ')}. You hold ${s.you}, they hold ${s.me}.`,
  moves: (s) => [0, 1, 2].filter((i) => s.h[i]).map((i) => ({ id: i, label: `Play the ${['left', 'middle', 'right'][i]} hole`, note: `${s.h[i]} ${s.h[i] === 1 ? 'stone' : 'stones'}` })),
  play(s, id, r) { const a = sow(s, id, true); if (nineDone(s)) return a; let best = -1, k = -99; for (const i of [3, 4, 5]) if (s.h[i]) { const t: Nine = { h: [...s.h], you: 0, me: 0 }; sow(t, i, false); const v = t.me + r.range(0, 1.5); if (v > k) { k = v; best = i; } } const n = s.h[best]!, b = sow(s, best, false); return `${a} They pick up ${n}. ${b}`.trim(); },
  over: (s) => (nineDone(s) ? Math.sign(s.you + s.h.slice(0, 3).reduce((a, b) => a + b, 0) - s.me - s.h.slice(3).reduce((a, b) => a + b, 0)) : null),
};
// Rails of a fence; whoever has to take the last one is left with the gate open.
export interface Fence { n: number; last: number }
const fence: Game<Fence> = {
  how: 'A row of rails. Each of you takes one, two or three in turn. Whoever is left with the last rail loses.', fresh: (r) => ({ n: r.pick([14, 15, 16, 18, 19, 20]), last: 0 }), show: (s) => `${s.n} ${s.n === 1 ? 'rail' : 'rails'} left: ${'| '.repeat(Math.max(0, s.n)).trim() || 'none'}`,
  moves: (s) => [1, 2, 3].filter((i) => i <= s.n).map((i) => ({ id: i, label: `Take ${i}` })), play(s, id, r) { s.n -= id; s.last = 1; if (s.n <= 0) return 'You took the last rail.'; const want = (s.n - 1) % 4, t = want && !r.chance(0.18) ? want : r.int(1, Math.min(3, s.n)); s.n -= t; s.last = -1; return `They take ${t}.`; }, over: (s) => (s.n > 0 ? null : s.last > 0 ? -1 : 1),
};
// Dice, with rent: a one and the landlord has the lot of that turn.
export interface Rent { you: number; me: number; pot: number; n: number }
const rent: Game<Rent> = {
  how: 'Throw the die as often as you dare and add it up. Stop, and the sum is yours. Throw a one, and the landlord has all of it. First to thirty.', fresh: () => ({ you: 0, me: 0, pot: 0, n: 0 }), show: (s) => `You have ${s.you}, they have ${s.me}. On the table: ${s.pot}.`, moves: (s) => [{ id: 1, label: 'Throw' }, ...(s.pot ? [{ id: 0, label: 'Stop', note: `Keep ${s.pot}` }] : [])],
  play(s, id, r) { let out = ''; if (id) { const d = r.int(1, 6); if (d > 1) { s.pot += d; return `A ${d}.`; } s.pot = 0; out = 'A one. Rent is due.'; } else { s.you += s.pot; out = `You keep ${s.pot}.`; s.pot = 0; if (s.you >= 30) return out; } let p = 0; while (p < 13 && s.me + p < 30) { const d = r.int(1, 6); if (d === 1) { p = 0; break; } p += d; } s.me += p; return `${out} ${p ? `They throw, and stop at ${p}.` : 'They throw a one and get nothing.'}`; }, over: (s) => (s.you >= 30 ? 1 : s.me >= 30 ? -1 : null),
};
// Nine squares of beach, three stones each at most: the fourth you put down, the sea has your first.
export interface Shore { b: number[]; you: number[]; me: number[]; t: number }
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]], line = (b: number[], w: number) => LINES.some((l) => l.every((i) => b[i] === w)), drop = (s: Shore, i: number, w: number) => { const q = w > 0 ? s.you : s.me; s.b[i] = w; q.push(i); let out = ''; if (q.length > 3) { s.b[q.shift()!] = 0; out = w > 0 ? 'The tide takes your oldest stone.' : 'The tide takes their oldest.'; } return out; };
const SPOT = ['top left', 'top', 'top right', 'left', 'the middle', 'right', 'bottom left', 'bottom', 'bottom right'];
const shore: Game<Shore> = {
  how: 'Nine squares. Three of yours in a line wins. But the tide comes in: put down a fourth stone and your oldest is washed away.', fresh: () => ({ b: Array(9).fill(0) as number[], you: [], me: [], t: 0 }), show: (s) => [0, 3, 6].map((r) => s.b.slice(r, r + 3).map((v) => (v > 0 ? '●' : v < 0 ? '○' : '·')).join(' ')).join('   /   ') + '. Yours are ●.',
  moves: (s) => s.b.flatMap((v, i) => (v || (!s.t && i > 1 && i !== 4) ? [] : [{ id: i, label: SPOT[i]![0]!.toUpperCase() + SPOT[i]!.slice(1) }])),
  play(s, id, r) { const a = drop(s, id, 1); s.t++; if (line(s.b, 1)) return a; const free = s.b.flatMap((v, i) => (v ? [] : [i])), test = (i: number, w: number) => { const t: Shore = { b: [...s.b], you: [...s.you], me: [...s.me], t: 0 }; drop(t, i, w); return line(t.b, w); }, win = free.find((i) => test(i, -1)), stop = r.chance(0.8) ? free.find((i) => test(i, 1)) : undefined, m = win ?? stop ?? (free.includes(4) && r.chance(0.6) ? 4 : r.pick(free)), b = drop(s, m, -1); return `${a} They take ${SPOT[m]}. ${b}`.replace(/ {2,}/g, ' ').trim(); }, over: (s) => (line(s.b, 1) ? 1 : line(s.b, -1) ? -1 : s.t > 24 ? 0 : null),
};
// Six cards each, one of them the crow. Three tricks out of five; the crow beats the highest and loses to everything else.
export interface Crows { you: number[]; me: number[]; a: number; b: number }
const NAME = (n: number) => (n ? `${n}` : 'the crow'), beats = (a: number, b: number) => (a === b ? 0 : a === 0 ? (b === 5 ? 1 : -1) : b === 0 ? (a === 5 ? -1 : 1) : a > b ? 1 : -1);
const crows: Game<Crows> = {
  how: 'You each hold one to five and a crow. Both play a card face down, then turn them. High wins. The crow loses to everything except a five. First to three.', fresh: () => ({ you: [0, 1, 2, 3, 4, 5], me: [0, 1, 2, 3, 4, 5], a: 0, b: 0 }), show: (s) => `You have won ${s.a}, they have won ${s.b}. They hold ${s.me.length} cards${s.me.includes(0) ? ', and will not say if one is a crow' : ', none of them a crow'}.`,
  moves: (s) => s.you.map((n) => ({ id: n, label: n ? `Play the ${n}` : 'Play the crow' })), play(s, id, r) { const m = s.me.splice(r.int(0, s.me.length - 1), 1)[0]!; s.you.splice(s.you.indexOf(id), 1); const k = beats(id, m); if (k > 0) s.a++; else if (k < 0) s.b++; return `You turn ${NAME(id)}. They turn ${NAME(m)}. ${k > 0 ? 'Yours.' : k < 0 ? 'Theirs.' : 'Nobody’s.'}`; }, over: (s) => (s.a >= 3 ? 1 : s.b >= 3 ? -1 : s.you.length ? null : Math.sign(s.a - s.b)),
};
export const GAMES: Record<string, Game<never>> = { 'Nine Stones': nine, 'Widow’s Fence': fence, Landlord: rent, Tides: shore, 'Six Crows': crows } as never;
