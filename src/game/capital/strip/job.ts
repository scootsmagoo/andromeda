import type { Ctx } from '../kit';
import { reignOf } from '../reign';
import { bagOf, type Prep } from '../../../universe/capital/strip/book';
import { bookOf } from './house';

/** The job, as far as everybody who is in it knows: what is ready, what each of them says about it, and what it came to. Both sides of it. */
export const CREW = { tobit: 'Tobit Lull', ottoline: 'Ottoline Vane', wick: 'Wick Farraday', adelard: 'Adelard Stoop' } as const;
export const PREP: Record<Prep, { name: string; where: string; does: string }> = {
  plans: { name: 'The plans', where: 'Umber Skew, at The Wrong Way Up, drew the place. Stop the Lean at twice your money or better, or pay.', does: 'The number of the vault, and the way out through the pumps.' },
  suit: { name: 'A uniform', where: 'In the hamper by the service door. Take it while Adelard is watching the big jets.', does: 'The guards see the jacket first.' },
  wheel: { name: 'A switched wheel', where: 'The Lucky Right Angle has an old one that likes the number 22. Win three hands off Hod Mallory there, or pay.', does: 'Wick hangs it, the Ring starts to lose, and half the guards are called upstairs.' },
  power: { name: 'The power', where: 'The Even Temper shares a cable with the Golden Mean. Pull the breaker by the bar there while the mountain is going off.', does: 'Dark corridors, and a vault with nothing to lock it. The fountain stops too.' },
};
export const ready = (c: Ctx, p: Prep) => bookOf(c).ready.includes(p);
export function got(c: Ctx, p: Prep) { const b = bookOf(c); if (b.ready.includes(p)) return; b.ready.push(p); c.keep(); c.audio.confirm(); c.announce(PREP[p].name, `Ready. ${PREP[p].does}`, 4); }
const sheet = (c: Ctx) => (Object.keys(PREP) as Prep[]).map((p) => `${ready(c, p) ? 'Ready' : 'Not yet'}: ${PREP[p].name}. ${ready(c, p) ? PREP[p].does : PREP[p].where}`).join('\n\n');
/** Whether the crew has been caught, and is lying low this shift. */
export const scattered = (c: Ctx) => bookOf(c).seen.includes(`gone${bookOf(c).s}`);

/** The man with the oar. `row` has him row. */
export function tobit(c: Ctx, row: (() => void) | null) {
  const b = bookOf(c), R = reignOf(c), open = (line: string, options: { label: string; note?: string; off?: string; pick(): void }[], bye = 'I should go') => c.talk.open({ name: CREW.tobit, title: b.job ? 'Rows. Used to lean' : 'Rows', css: '#7fe0d2', line, options: [...options, { label: bye, pick: () => c.talk.close() }] }), back = () => tobit(c, row);
  const ride = row ? [{ label: 'Row me round', note: '20 cr', off: c.deals.p.credits < 20 ? 'You need 20 cr' : undefined, pick: () => { c.deals.earn(-20); c.audio.coin(); c.talk.close(); row(); } }] : [];
  if (scattered(c)) return open('You again. They had me for an afternoon. They asked who was in charge, and I said the water.', ride);
  if (!b.job) return open(b.slant >= 2 ? 'You have been under the floor. It shows. People who have seen the jacks walk carefully afterwards.' : 'Twenty credits round the island. Under the bridges you may make a wish. I make mine at the jacks, but you will not have heard about those.', [...ride,
    { label: 'What did you do before this?', pick: () => open('Hydraulics. Thirty-one years under the Golden Mean. There are eight jacks as tall as a house, and the house stands on them. When somebody wins too much, it is leaned. I did that. My hands still do it, in my sleep.', [{ label: 'So that is why it never loses', pick: () => { if (b.slant < 1) { b.slant = 1; c.keep(); } open('By about a hand’s breadth. And behind the jacks is a vault, with the Paramount’s own money in it. Not the house’s. His. It pays for the gentlemen who come for people at night.', [{ label: 'Go on', pick: () => open('There are four of us. Ottoline sings upstairs. Wick runs the wheel. Adelard is on the door. I know the jacks. What we have not got is somebody they have never seen.', [{ label: 'You have now', pick: () => { b.job = 1; c.keep(); c.audio.confirm(); c.announce('You are in', 'Four things would make the night easier. Ask Tobit about them', 4); brief(); } }, { label: 'I shall think about it', pick: back }]) }]); } }]) }]);
  function brief() {
    c.talk.open({ name: CREW.tobit, title: 'Rows. Used to lean', css: '#7fe0d2', line: b.job === 3 ? 'He has filled it up again. Not as full as it was: he has started counting. Same again?' : `There are four things that would make it easier, and we can go without any of them. ${b.ready.length ? `We have ${b.ready.length}.` : 'We have none of them yet.'} Say the word and it is tonight.`, options: [
      { label: 'What do we need?', note: `${b.ready.length} of 4 ready`, pick: () => { c.talk.close(); c.read('The night, as planned', sheet(c)); } },
      { label: 'Tonight', note: 'Goes ahead with what is ready', pick: () => { b.job = 2; b.way = ''; c.keep(); c.audio.confirm(); open('Then it is tonight. Service door, west side of the Golden Mean. Ottoline holds a long note, and while she holds it nobody looks at anything else. I shall be in the lake with the boat.', [{ label: 'In the lake?', pick: () => open('It is the one place nobody will look for a boat. Go on. I have to row there, and there is no river.', []) }], 'I am going'); } }, ...ride, { label: 'Not now', pick: () => c.talk.close() }] });
  }
  if (b.job === 2) return open(`It is tonight. Service door, west side. ${b.ready.includes('power') ? 'The power is off, so the fountain is too. Adelard will have the car round the front.' : 'I shall be in the lake.'}`, [{ label: 'Call it off for now', pick: () => { b.job = 1; c.keep(); brief(); } }, ...ride]);
  void R; brief();
}
/** They are out, with what they have. */
export function away(c: Ctx, how: 'jet' | 'car' | 'stairs') {
  const b = bookOf(c), R = reignOf(c), clock = c.deals.p.clock, each = bagOf(b, clock), n = b.took, pay = n * each, first = !b.at; b.took = 0; b.job = 3; b.at = clock; b.way = how; b.ready = []; c.keep();
  if (!n) { b.job = 1; c.keep(); c.say('You got out', 'With nothing. Tobit says nobody has to know', true); return; }
  c.deals.earn(pay); c.audio.coin(); c.audio.discover(); const times = R.do('strip.heist'); R.sway('strip', first ? -20 : times < 4 ? -6 : -2, 'The Golden Mean has lost. Everybody on the Strip knows it, and nobody is allowed to say it.'); c.announce('The Golden Mean has lost', `${n} bags of the Paramount’s own money. Your share is ${pay} cr`, 6);
  c.talk.open({ name: CREW.tobit, title: how === 'jet' ? 'Wet through' : how === 'car' ? 'In the back of the car' : 'Round by the bins', css: '#7fe0d2', line: `${how === 'jet' ? 'In thirty-one years I never once saw it from above. ' : how === 'car' ? 'He stopped at every crossing. We have robbed the Paramount, and he stopped at every crossing. ' : 'You walked out. Nobody walks out. '}${pay.toLocaleString('en-GB')} cr is yours. The rest goes to the families of the people that money used to pay for taking away.`, options: [{ label: R.his ? 'What will he do?' : 'He is gone, you know', pick: () => c.talk.open({ name: CREW.tobit, title: 'Rows', css: '#7fe0d2', line: R.his ? 'Count it again. Then he will have the man who counted it taken away, so we have already moved the man who counts it. Ottoline thought of that. She thinks of everything.' : 'He is. The people he paid are not, and they were still being paid on Thursdays. Not this Thursday.', options: [{ label: 'Good night, Tobit', pick: () => c.talk.close() }] }) }, { label: 'Good night', pick: () => c.talk.close() }] });
}
/** Put out by the bins. It costs the bags. */
export function caught(c: Ctx, why: string) { const b = bookOf(c); b.took = 0; c.keep(); c.audio.deny(); c.leave(); c.say('Put out by the bins', why, true); }

/** The other side of it: three people each know a bit of who it is. */
export const CLUE: Record<string, string> = {
  umber: 'Somebody asked me for the plans. Very polite. Wet to the knees, and it has not rained on this planet in four hundred years, it is not allowed to.',
  wick: 'The wheel? No. Well. Somebody did ask how long a wheel takes to change, and she hummed it. You will have to ask her yourself, and I hope that you do not.',
  ignace: 'A big man in a doorman’s coat had a long look at my breaker. Then he held the door for it.',
};
export function clue(c: Ctx, who: keyof typeof CLUE & string) {
  const b = bookOf(c); if (!b.clues.includes(who)) b.clues.push(who); if (b.clues.length >= 3 && b.watch === 1) { b.watch = 2; c.announce('A rower, a singer and a doorman', 'They mean to come tonight. Wait for them below, by the service door', 5); } else c.say(`${b.clues.length} of 3 people asked`, 'Each of them knows a bit of it'); c.keep(); return CLUE[who]!;
}
export const asks = (c: Ctx, who: string) => bookOf(c).watch === 1 && !bookOf(c).clues.includes(who);
