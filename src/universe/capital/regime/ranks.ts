import type { WardId } from '../kit';

/**
 * Getting on in the service of Paramount Cassius Strutt. Seven titles, each with something one really gets and something one notices is no
 * longer there. Merit comes from the deeds of the wards and moons, from the five large jobs of the Bureau of Room, and from worlds.
 */
export interface Step {
  name: string; /** Merit it takes, and the large job that has to have been done. */ at: number; job: Job | null; /** Worlds that have to have been settled. */ worlds: number;
  gives: string; /** What the officer says when he pins it on. */ pin: string; /** What is different in the street afterwards. Nobody says so. */ takes: string;
}
export const JOBS = ['notices', 'escort', 'parade', 'spy', 'dinner'] as const;
export type Job = (typeof JOBS)[number];
export const STEPS: readonly Step[] = [
  { name: 'Civilian', at: 0, job: null, worlds: 0, gives: '', pin: '', takes: '' },
  { name: 'Under-Assistant Spirit Level', at: 0, job: null, worlds: 0, gives: 'The coat, and the lift at the palace', pin: 'You carry it in front of you, and you look at the bubble. If the bubble moves, you look at whoever moved it.', takes: 'The woman with the noodle cart has stopped asking how you are.' },
  { name: 'Deputy Plumb Line', at: 20, job: null, worlds: 0, gives: 'A flat at the top of the Bureau, with a window', pin: 'You hang, and things are compared with you. There is a flat with it. There was a family in it, but it is very clean.', takes: 'Your old neighbour has drawn the curtain on your side.' },
  { name: 'Set Square, Second Class', at: 45, job: 'notices', worlds: 0, gives: 'A car with a driver', pin: 'There is no First Class. We do not want anybody getting ideas about ninety-one degrees.', takes: 'People let you go first. All of them. They wait until you have gone.' },
  { name: 'Ruler of a Yard', at: 80, job: 'escort', worlds: 0, gives: 'Two guards who go where you go', pin: 'It is an ordinary yard. Thirty-six inches of it. But everybody in it is yours.', takes: 'The music stops when you come in, and starts again when you have gone.' },
  { name: 'Ruler of a Mile', at: 120, job: 'parade', worlds: 0, gives: 'The lights of the city salute you after dark', pin: 'The Mile, in fact. On Tuesdays. The lights will know you: do not run, they find it confusing.', takes: 'Nobody has told you a joke for some time.' },
  { name: 'Grand Perpendicular', at: 170, job: 'spy', worlds: 1, gives: 'A death star to send where you like', pin: 'You stand up, and the galaxy lies down. He thought of that himself, in the bath. Here is the key. It is quite a small key.', takes: 'Children are taken in off the street before you get there. Somebody must go ahead and tell them.' },
  { name: 'The Paramount’s Right Angle', at: 230, job: 'dinner', worlds: 3, gives: 'A ward of the city named after you', pin: 'There is only one. The last one is in the foundations. I mean that his NAME is. On a plaque.', takes: 'You cannot think who you would tell.' },
];
export const TOP = STEPS.length - 1;
export interface Tally { merit: number; jobs: readonly string[]; worlds: number }
/** The highest step one is good for, going up one at a time: nobody skips. */
export function stepFor(t: Tally): number { let n = 1; for (let i = 2; i < STEPS.length; i++) { const s = STEPS[i]!; if (t.merit < s.at || t.worlds < s.worlds || (s.job && !t.jobs.includes(s.job))) break; n = i; } return n; }
export const JOB_NAME: Record<Job, string> = { notices: 'Hand out three notices', escort: 'Escort a settler fleet', parade: 'March at the head of a parade', spy: 'Find the spy in the Bureau', dinner: 'Dine with the Paramount' };
/** What stands between somebody and the next step, in plain words, or null at the top. */
export function wants(n: number, t: Tally): string | null {
  const s = STEPS[n + 1]; if (!s) return null; const l: string[] = []; if (t.merit < s.at) l.push(`${s.at - t.merit} more merit`); if (s.job && !t.jobs.includes(s.job)) l.push(JOB_NAME[s.job].toLowerCase().replace('paramount', 'Paramount').replace('bureau', 'Bureau')); if (t.worlds < s.worlds) l.push(s.worlds - t.worlds === 1 ? 'one more world settled' : `${s.worlds - t.worlds} more worlds settled`);
  return l.length ? l.join(', ') : null;
}
/** What a deed of the city is worth to the Bureau, the `n`th time it is done. */
export const meritOf = (sway: number, n: number) => Math.max(1, Math.round((8 + Math.max(0, sway) * 0.5) / (n <= 1 ? 1 : n * 2)));
export const JOB_MERIT = 30, WORLD_MERIT = 20;
/** Wards a grateful Dominion will name after somebody, and what it says on the new signs. */
export const NAMEABLE: readonly WardId[] = ['oldtown', 'stacks', 'heights'];
export const WARD_CALLED = 'Right Angle Reach';
