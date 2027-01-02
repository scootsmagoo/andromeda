import { DEEDS, WARDS, WARD_IDS, type WardId } from '../../../universe/capital';
import { JOBS, JOB_MERIT, NAMEABLE, STEPS, WORLD_MERIT, meritOf, WARD_CALLED, stepFor, wants, type Job, type Tally } from '../../../universe/capital/regime/ranks';
import { freshRegime, mendRegime, type RegimeSave } from '../../../universe/capital/regime/save';
import { advance, handOn, release, surplus, took, type Told } from '../../../universe/capital/regime/straighten';
import { DOMINION, FACTIONS } from '../../../universe/civ';
import { atWar, shove, tellNews, warClock } from '../../../universe/war';
import type { Ctx } from '../../field';
import { theirs } from '../../war';
import { disguiseOf, putOn } from '../disguise';
import { reignOf } from '../reign';

/**
 * The Bureau of Room, as far as it is paper: what one has done, what one is, and what becomes of the worlds. Everybody who tells a piece of
 * this story goes through here, and so may anybody else:
 *   regimeOf(c).inside   0 loyal (or nothing), 1 somebody has heard the player's doubts, 2 a double agent: for the Rising, who may ask for
 *                        things and should look at `slips`. `turn(c, 2)` makes one of anybody in his service; `slip(c, 10)` nearly gives one away.
 *   note(c, 'word')      remembers a word for good, `knows(c, 'word')` asks
 */
const mended = new WeakSet<object>();
export function regimeOf(c: Pick<Ctx, 'bag'>): RegimeSave { const b = c.bag<RegimeSave>('prime-regime', freshRegime); if (!mended.has(b)) { mendRegime(b); mended.add(b); } return b; }
export const knows = (c: Pick<Ctx, 'bag'>, w: string) => regimeOf(c).notes.includes(w);
export function note(c: Pick<Ctx, 'bag' | 'keep'>, w: string) { const s = regimeOf(c); if (!s.notes.includes(w)) { s.notes.push(w); c.keep(); } }
export function turn(c: Pick<Ctx, 'bag' | 'keep'>, to: 0 | 1 | 2) { const s = regimeOf(c); if (s.inside === to) return; s.inside = to; if (!to) s.slips = 0; c.keep(); }

export const jobsDone = (c: Ctx): Job[] => { const R = reignOf(c); return JOBS.filter((j) => R.did(`palace.${j}`) > 0); };
export const tally = (c: Ctx): Tally => ({ merit: regimeOf(c).merit, jobs: jobsDone(c), worlds: regimeOf(c).straight.made });
/** What is still wanted for the next step, as a sentence. */
export const nextStep = (c: Ctx): string => { const n = reignOf(c).rank(), w = wants(n, tally(c)), s = STEPS[n + 1]; return !s ? 'There is no higher rank. He is waiting for you at the palace.' : w ? `${s.name}: ${w}.` : `${s.name}: report to the Bureau of Room.`; };
/** Whether somebody has earned a step that has not been pinned on yet. */
export const due = (c: Ctx) => { const R = reignOf(c); return R.side === 'regime' && !R.end && regimeOf(c).oath > 0 && stepFor(tally(c)) > R.rank(); };
export const enlisted = (c: Ctx) => { const R = reignOf(c); return R.side === 'regime' && regimeOf(c).oath > 0; };

/** One of the five large jobs is done: merit, the deed, the palace ward, and `pay` as it stands (see `payFor`). */
export function finish(c: Ctx, j: Job, pay: number, o: { spoilt?: boolean; say?: string } = {}) {
  const R = reignOf(c), s = regimeOf(c), n = R.do(`palace.${j}`), k = n > 1 ? 0.35 : 1; s.seen[`palace.${j}`] = n; if (R.side === 'regime') s.merit += Math.round(JOB_MERIT * (n > 1 ? 0.3 : 1)); const cash = Math.round(pay / 10) * 10; if (cash) { c.deals.earn(cash); c.audio.coin(); }
  R.sway('palace', o.spoilt ? -8 * k : 8 * k, o.spoilt ? 'Something at the Bureau of Room did not go as it was written down.' : 'The Bureau of Room is pleased with somebody.'); if (o.spoilt) slip(c, 9); c.keep(); c.say(o.say ?? `${cash} credits from the Bureau of Room`, enlisted(c) ? (due(c) ? 'You have earned a promotion. Report to the Bureau' : nextStep(c)) : 'There is more work if you take the oath'); return cash;
}
/** Somebody has looked twice. At a hundred they know. */
export function slip(c: Ctx, n: number) {
  const s = regimeOf(c); if (!s.inside) return; s.slips = Math.max(0, Math.min(100, s.slips + n)); c.keep(); if (s.slips < 100) { if (n > 0 && s.slips >= 60) c.say('They are beginning to wonder about you', 'Do something loyal before you do anything else'); return; }
  const R = reignOf(c); s.slips = 0; s.inside = 0; R.join('rising'); for (const w of WARD_IDS) R.sway(w, -2); c.keep(); c.announce('They have found you out', 'You are not in his service any more. The Rising has heard, and is delighted', 7); c.law.report('vehicle', c.near, 2);
}
/** Out of his service, by the front door. */
export function resign(c: Ctx, side: 'rising' | 'none') { reignOf(c).join(side); over(c); }
/** Whoever is no longer in his service, however they came to leave it, has given back the coat, the post and the key to the small moon. */
function over(c: Ctx) {
  const R = reignOf(c), s = regimeOf(c); if (!s.notes.includes('sworn')) return; s.notes = s.notes.filter((w) => w !== 'sworn' && !w.startsWith('owed')); turn(c, 0);
  if (c.war.w.side === DOMINION) c.war.enlist(null); if (disguiseOf(c)?.id === 'regime') putOn(c, null); if (s.notes.includes('lent') && R.moon(0) === 3 && !R.end) R.moon(0, 0); s.notes = s.notes.filter((w) => w !== 'lent'); c.keep();
}
/** In, as of now. What was done for him before counts once, however often somebody comes and goes. */
export function swear(c: Ctx, how: 1 | 2 | 3) { const R = reignOf(c), s = regimeOf(c); s.oath = how; R.join('regime'); for (const d of DEEDS) if (d.side === 'regime') { const n = R.did(d.key); if (n > (s.seen[d.key] ?? 0)) { if (!s.seen[d.key]) s.merit += meritOf(d.sway, 1); s.seen[d.key] = n; } } R.rank(1); c.war.enlist(DOMINION); note(c, 'sworn'); c.keep(); }

const hand = (_c?: Ctx) => { const w = atWar(); return w ? handOn(w, warClock, (a, b, n) => shove(a, b, n)) : { give: () => {}, shove: () => {}, holder: () => null }; };
export { hand as warHand };
const names = new Map<WardId, string>();
/** Signs are changed by people on ladders, at night. */
export function rename(c: Ctx) { const s = regimeOf(c), R = reignOf(c), want = s.ward && R.end !== 'free' && R.side === 'regime' ? s.ward : null; for (const w of NAMEABLE) { const d = WARDS[w] as { name: string }; if (!names.has(w)) names.set(w, d.name); d.name = w === want ? WARD_CALLED : names.get(w)!; } }
export const ownName = (w: WardId) => names.get(w) ?? WARDS[w].name;

const TELL: Record<Told['k'], (t: Told) => [string, string, boolean?] | null> = {
  row: () => null, full: (t) => [`${t.w!.name} is straight`, `${t.w!.city} is full. Its money comes to the Bureau now`], press: (t) => [`${t.w!.name} is under attack`, `${cap(theirs(t.who!))} ${t.who === 4 ? 'want' : 'wants'} it back. The map at the Bureau of Room can take you there`, true], held: (t) => [`${t.w!.name} has held`, 'They will come again'],
  lost: (t) => [`${t.w!.name} is lost`, `${cap(theirs(t.who!))} ${t.who === 4 ? 'have' : 'has'} it. The settlers were put on a ship home, with sandwiches`, true], ally: (t) => [`${cap(theirs(t.who!))} ${t.who === 4 ? 'have' : 'has'} joined the alliance against the Dominion`, 'Too much of the galaxy has been straightened too quickly', true], won: (t) => [`${t.w!.name} has been taken`, 'The Marshal has reported. Settlers can be sent from the Bureau'], beaten: (t) => [`${t.aim!.name} was not taken`, 'The Marshal blames the map', true],
};
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** Brings everything up to date. Cheap to call often: it does nothing until a minute has gone by. */
export function mind(c: Ctx) {
  const s = regimeOf(c), R = reignOf(c), S = s.straight, now = c.deals.p.clock; if (!atWar()) return;
  // One cannot serve two masters: whoever has left the Dominion's service in the war, or joined somebody else's, is out of this one too. And the other way round.
  if (s.notes.includes('sworn')) { if (R.side !== 'regime') over(c); else if (!R.end && c.war.w.side !== DOMINION) { resign(c, 'none'); c.say('You are not in the Paramount’s service any more', 'You left the Dominion’s army. The Bureau of Room will take you back if you ask', true); } }
  if ((R.end === 'free') && (S.worlds.length || S.aim)) { const n = release(S, hand(c)); if (n) { c.say(n === 1 ? 'A world has been given back' : `${n} worlds have been given back`, 'The Bureau of Room is closed. The people who were moved are going home'); tellNews('Venar Prime is free, and has given back every world that was settled', DOMINION); } const w = atWar()!; w.fell ??= now; c.keep(); }
  if (S.now > now + 5 || (!S.worlds.length && !S.aim)) S.now = now; if (R.end !== 'straight' && R.end !== null) S.now = now; if (S.aim && hand(c).holder(S.aim.seed) === DOMINION) { const w = took(S, S.aim, hand(c)); c.keep(); if (R.side === 'regime') c.say(`${w.name} is his`, 'Settlers can be sent from the Bureau of Room'); }
  const told = advance(S, now, hand(c)); let big = 0;
  for (const t of told) { if (t.k === 'lost' || t.k === 'won' || t.k === 'full') tellNews(t.k === 'lost' ? `${cap(theirs(t.who!))} ${t.who === 4 ? 'have' : 'has'} taken ${t.w!.name} back from the Dominion` : t.k === 'won' ? `The Dominion has taken ${t.w!.name}` : `${t.w!.name} has been settled from Venar Prime`, t.k === 'lost' ? t.who! : DOMINION); const l = TELL[t.k](t); if (l && big++ < 3 && R.side === 'regime') c.say(...l); }
  // Deeds of the city, as they are done, whoever set them.
  if (enlisted(c) && !R.end) { let got = 0; for (const d of DEEDS) { if (d.side !== 'regime') continue; const n = R.did(d.key), was = s.seen[d.key] ?? 0; if (n > was) { for (let i = was + 1; i <= Math.min(n, was + 5); i++) got += meritOf(d.sway, i); s.seen[d.key] = n; if (s.inside) s.slips = Math.max(0, s.slips - 12); } } if (got) { s.merit += got; c.keep(); c.say(`${got} merit in the Paramount’s service`, due(c) ? 'You have earned a promotion. Report to the Bureau of Room' : nextStep(c)); } }
  if (told.length) c.keep(); rename(c);
}
/** A world is on the books: merit for the one who saw to it. */
export const credit = (c: Ctx) => { const s = regimeOf(c); if (enlisted(c)) s.merit += WORLD_MERIT; c.keep(); };
export const city = (c: Ctx) => surplus(regimeOf(c).straight);
export const powerName = (id: number) => FACTIONS[id]!.name;
