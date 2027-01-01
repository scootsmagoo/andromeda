import { Rng, hash32 } from '../core/rng';

/** Who has been at the cargo: four people about whom the same three things can be seen, and only one of whom fits all three. Pure. */
export interface Suspect { key: string; /** Nailed boots (or rope soles); ties left-handed (or right); whistles (or hums). */ marks: readonly [boolean, boolean, boolean] }
export interface Theft { thief: string; want: readonly [boolean, boolean, boolean]; suspects: readonly Suspect[] }
const ABOUT = ['docker2', 'docker3', 'craneman', 'caulker', 'wright', 'netwife', 'porter'] as const;
export function theftAt(seed: number): Theft {
  const r = new Rng(hash32(seed, 0x7e1f)), left = [...ABOUT] as string[], names = Array.from({ length: 4 }, () => left.splice(r.int(0, left.length - 1), 1)[0]!), want = [r.chance(0.5), r.chance(0.5), r.chance(0.5)] as const, thief = r.int(0, 3); let miss = 0;
  // Everybody else is wrong about exactly one thing, so that it takes all three to be sure.
  const suspects = names.map((key, i): Suspect => ({ key, marks: i === thief ? want : (((m) => want.map((w, j) => (j === m ? !w : w)))(miss++) as unknown as [boolean, boolean, boolean]) })); return { thief: names[thief]!, want, suspects };
}
export const MARKS = [['nailed boots', 'rope-soled shoes'], ['ties left-handed', 'ties right-handed'], ['whistles at work', 'hums at work']] as const;
export const markOf = (i: number, on: boolean) => MARKS[i]![on ? 0 : 1];

/** The night the light was out: who did not come in. */
export interface Lost { ship: string; master: string; years: number; hands: number }
const SHIPS = ['Constance', 'Long Patience', 'Evening Star', 'Two Brothers', 'Margery Daw', 'Halcyon', 'Good Intent', 'Silver Thaw'], LAST = ['Quill', 'Harrow', 'Penhale', 'Marsh', 'Tolliver', 'Wend', 'Ashby', 'Crane'];
export function lostAt(seed: number): Lost { const r = new Rng(hash32(seed, 0x1057)); return { ship: r.pick(SHIPS), master: r.pick(LAST), years: r.int(41, 96), hands: r.int(7, 19) }; }
/** Whether the lamp gives out on a given local day's night: about one in three. */
export const badNight = (seed: number, day: number) => hash32(seed, 0xbad, day) % 3 === 0;
